import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { store } from './store/index.js';

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);
const attempts = new Map(); // simple login rate limiter
export function rateLimited(key) {
  const now = Date.now(); const a = attempts.get(key);
  if (!a || a.reset < now) return false;
  return a.count >= 8;
}
export function noteFailure(key) {
  const now = Date.now(); const a = attempts.get(key);
  if (attempts.size > 5000) for (const [k, v] of attempts) if (v.reset < now) attempts.delete(k);
  if (!a || a.reset < now) attempts.set(key, { count: 1, reset: now + 15 * 60 * 1000 }); else a.count++;
}
export const clearFailures = (key) => attempts.delete(key);

export const publicUser = (u) => u && ({
  id: u.id, name: u.name, email: u.email, role: u.role, title: u.title || '', active: u.active,
  pages: u.role === 'admin' ? ['overview', 'sales', 'shipping', 'customers', 'predictive', 'records'] : u.pages,
  canExport: u.role === 'admin' ? true : !!u.canExport, scope: u.scope, createdAt: u.createdAt, lastLogin: u.lastLogin,
});

export function issueToken(res, user) {
  const token = jwt.sign({ sub: user.id, tv: user.tokenVersion || 0 }, config.jwtSecret, { expiresIn: config.tokenTtl });
  res.cookie(config.cookieName, token, { httpOnly: true, sameSite: 'strict', secure: config.cookieSecure, maxAge: 8 * 3600 * 1000, path: '/' });
}

function readToken(req) {
  const h = req.headers.cookie || '';
  const m = h.split(';').map((s) => s.trim()).find((s) => s.startsWith(config.cookieName + '='));
  return m ? decodeURIComponent(m.slice(config.cookieName.length + 1)) : null;
}

/** Loads the *current* user record on every request, so admin changes (RLS scope, permissions, deactivation) apply instantly. */
export async function requireAuth(req, res, next) {
  const t = readToken(req);
  if (!t) return res.status(401).json({ error: 'Not signed in' });
  let payload;
  try { payload = jwt.verify(t, config.jwtSecret); } catch { return res.status(401).json({ error: 'Session expired' }); }
  try {
    const u = await store.getUser(payload.sub);
    if (!u || !u.active) return res.status(401).json({ error: 'Account disabled or removed' });
    // tokenVersion is bumped on password reset/change, deactivation and role change: older sessions stop working
    if ((payload.tv || 0) !== (u.tokenVersion || 0)) return res.status(401).json({ error: 'Session expired, please sign in again' });
    req.user = u; next();
  } catch (e) { next(e); }
}
export async function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') { await store.audit('access_denied', req.user, { path: req.path }, req.ip); return res.status(403).json({ error: 'Admin only' }); }
  next();
}
export const requirePage = (page) => async (req, res, next) => {
  const p = publicUser(req.user);
  if (!p.pages.includes(page)) { await store.audit('access_denied', req.user, { page }, req.ip); return res.status(403).json({ error: `You do not have access to "${page}"` }); }
  next();
};
export const requireExport = async (req, res, next) => {
  if (!publicUser(req.user).canExport) { await store.audit('access_denied', req.user, { action: 'export' }, req.ip); return res.status(403).json({ error: 'Export is not allowed for your account' }); }
  next();
};

export async function login(email, password, ip) {
  const key = `${ip}|${String(email).toLowerCase()}`;
  if (rateLimited(key)) return { error: 'Too many attempts. Try again in 15 minutes.', status: 429 };
  const u = await store.getUserByEmail(email || '');
  // always run a hash comparison so response time does not reveal whether the email exists
  const ok = await bcrypt.compare(String(password || ''), u?.passwordHash || DUMMY_HASH) && u && u.active;
  if (!ok) { noteFailure(key); await store.audit('login_failed', null, { email: String(email || '').slice(0, 120) }, ip); return { error: 'Invalid email or password', status: 401 }; }
  clearFailures(key); u.lastLogin = Date.now(); await store.updateUser(u.id, { lastLogin: u.lastLogin }); await store.audit('login', u, {}, ip);
  return { user: u };
}
