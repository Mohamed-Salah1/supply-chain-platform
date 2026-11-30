import express from 'express';
import bcrypt from 'bcryptjs';
import { config, PAGES, ROLES } from '../config.js';
import { D, reloadDataset, bundledRaw, dayToISO, ensureDataset } from '../dataset.js';
import { select, facets, countRows, sanitizeFilters, sanitizeScope, scopeIsEmpty } from '../query.js';
import { cached } from '../cache.js';
import { login, issueToken, requireAuth, requireAdmin, requirePage, requireExport, publicUser } from '../auth.js';
import { store } from '../store/index.js';
import * as importer from '../importer.js';
import * as dbm from '../db.js';
import { overview } from '../analytics/overview.js';
import { sales } from '../analytics/sales.js';
import { shipping } from '../analytics/shipping.js';
import { customers } from '../analytics/customers.js';
import { predictive, estimate } from '../analytics/predictive.js';
import { records, csvLines } from '../analytics/records.js';
import { adminOverview, coverage, scopeSummary } from '../analytics/admin.js';

export const api = express.Router();
const scopeOf = (u) => (u.role === 'admin' ? {} : u.scope || {});
// async-safe wrapper: any thrown error / rejected promise reaches the central error handler
const wrap = (fn) => (req, res, next) => { Promise.resolve().then(() => fn(req, res, next)).catch(next); };
const audit = (type, user, detail, ip) => store.audit(type, user, detail, ip);

// ---------- auth ----------
api.get('/auth/demo', wrap(async (req, res) => {
  if (!config.demoMode) return res.json({ demo: false, accounts: [] });
  const users = await store.listUsers();
  res.json({ demo: true, password: 'Demo@123', adminPassword: config.adminPassword === 'Admin@123' ? 'Admin@123' : null,
    accounts: users.filter((u) => u.active).map((u) => ({ email: u.email, name: u.name, role: u.role, title: u.title, summary: u.role === 'admin' ? 'All data · all permissions' : scopeSummary(u.scope) })) });
}));
api.post('/auth/login', wrap(async (req, res) => {
  const r = await login(req.body?.email, req.body?.password, req.ip);
  if (r.error) return res.status(r.status).json({ error: r.error });
  issueToken(res, r.user);
  res.json({ user: publicUser(r.user) });
}));
api.post('/auth/logout', requireAuth, wrap(async (req, res) => { await audit('logout', req.user, {}, req.ip); res.clearCookie(config.cookieName, { path: '/' }); res.json({ ok: true }); }));
api.get('/auth/me', requireAuth, wrap(async (req, res) => {
  const cov = await coverage(scopeOf(req.user));
  res.json({ user: publicUser(req.user), coverage: { rows: cov.rows, totalRows: cov.totalRows, pct: cov.pct, summary: cov.summary }, dataset: { ...D.dateRange } });
}));
api.post('/auth/password', requireAuth, wrap(async (req, res) => {
  const { current, next } = req.body || {};
  if (!(await bcrypt.compare(String(current || ''), req.user.passwordHash))) return res.status(400).json({ error: 'Current password is incorrect' });
  if (String(next || '').length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  // bumping tokenVersion signs out every other session; the current one gets a fresh cookie
  const u = await store.updateUser(req.user.id, { passwordHash: await bcrypt.hash(next, 10), tokenVersion: (req.user.tokenVersion || 0) + 1 });
  issueToken(res, u);
  await audit('password_change', req.user, {}, req.ip);
  res.json({ ok: true });
}));
api.post('/audit/view', requireAuth, wrap(async (req, res) => { await audit('view', req.user, { page: String(req.body?.page || '').slice(0, 30) }, req.ip); res.json({ ok: true }); }));
api.get('/health', wrap(async (req, res) => res.json({ ok: true, store: store.kind, rows: D.n, source: D.source })));

// ---------- meta / facets ----------
api.post('/meta/options', requireAuth, wrap(async (req, res) => res.json({ options: await facets(scopeOf(req.user), sanitizeFilters(req.body?.filters)) })));

// ---------- analytics ----------
const PAGE_FN = { overview, sales, shipping, customers, predictive };
api.post('/analytics/:page', requireAuth, (req, res, next) => {
  if (!PAGE_FN[req.params.page]) return res.status(404).json({ error: 'Unknown page' });
  requirePage(req.params.page)(req, res, next);
}, wrap(async (req, res) => {
  const scope = scopeOf(req.user), filters = sanitizeFilters(req.body?.filters);
  const sel = select(scope, filters);
  // same scope + filters + page => same answer; keep it for 5 minutes (cleared by every data import)
  const out = await cached(`${req.params.page}|${D.version}|${JSON.stringify([scope, filters])}`, 300000, async () => {
    const [rows, data] = await Promise.all([countRows(sel), PAGE_FN[req.params.page](sel)]);
    return { rows, data };
  });
  res.json(out);
}));
api.post('/predictive/estimate', requireAuth, requirePage('predictive'), wrap(async (req, res) => {
  res.json(await estimate(select(scopeOf(req.user), {}), req.body || {}));
}));

// ---------- records ----------
api.post('/records', requireAuth, requirePage('records'), wrap(async (req, res) => {
  res.json(await records(select(scopeOf(req.user), sanitizeFilters(req.body?.filters)), req.body || {}));
}));
api.post('/records/export', requireAuth, requirePage('records'), requireExport, wrap(async (req, res) => {
  const sel = select(scopeOf(req.user), sanitizeFilters(req.body?.filters));
  await audit('export', req.user, { rows: await countRows(sel) }, req.ip);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="supply-chain-orders.csv"');
  res.write('﻿');
  for await (const line of csvLines(sel, req.body?.q)) res.write(line);
  res.end();
}));

// ---------- admin ----------
const admin = express.Router();
admin.use(requireAuth, requireAdmin);
const adminView = (u) => ({ ...publicUser(u), scopeSummary: u.role === 'admin' ? 'All data' : scopeSummary(u.scope) });

function readUserBody(b, existing) {
  const errors = [];
  const name = String(b.name ?? existing?.name ?? '').trim();
  const email = String(b.email ?? existing?.email ?? '').trim().toLowerCase();
  const role = b.role ?? existing?.role ?? 'viewer';
  if (!name) errors.push('Name is required');
  if (!/^\S+@\S+\.\S+$/.test(email)) errors.push('A valid email is required');
  if (!ROLES.includes(role)) errors.push('Invalid role');
  const pages = (b.pages ?? existing?.pages ?? []).filter((p) => PAGES.includes(p));
  return { errors, value: { name, email, role, title: String(b.title ?? existing?.title ?? '').slice(0, 80), pages, canExport: !!(b.canExport ?? existing?.canExport), active: b.active ?? existing?.active ?? true, scope: sanitizeScope(b.scope ?? existing?.scope ?? {}) } };
}
async function readUserBodyChecked(b, existing) {
  const r = readUserBody(b, existing);
  const other = r.value.email && (await store.getUserByEmail(r.value.email));
  if (other && other.id !== existing?.id) r.errors.push('Email is already used');
  return r;
}
const activeAdmins = (list) => list.filter((x) => x.role === 'admin' && x.active).length;

admin.get('/users', wrap(async (req, res) => res.json({ users: (await store.listUsers()).map(adminView), pages: PAGES, roles: ROLES })));
admin.post('/users', wrap(async (req, res) => {
  const { errors, value } = await readUserBodyChecked(req.body || {});
  const pw = String(req.body?.password || '');
  if (pw.length < 8) errors.push('Password must be at least 8 characters');
  if (errors.length) return res.status(400).json({ error: errors.join('. ') });
  const u = await store.createUser({ ...value, passwordHash: await bcrypt.hash(pw, 10) });
  await audit('user_create', req.user, { target: u.email, role: u.role, scope: u.scope }, req.ip);
  res.json({ user: adminView(u) });
}));
admin.put('/users/:id', wrap(async (req, res) => {
  const u = await store.getUser(req.params.id); if (!u) return res.status(404).json({ error: 'User not found' });
  const { errors, value } = await readUserBodyChecked(req.body || {}, u);
  if (u.id === req.user.id && (value.role !== 'admin' || !value.active)) errors.push('You cannot remove your own admin access or deactivate yourself');
  if (u.role === 'admin' && (value.role !== 'admin' || !value.active) && activeAdmins(await store.listUsers()) < 2) errors.push('At least one active admin is required');
  const pw = req.body?.password ? String(req.body.password) : '';
  if (pw && pw.length < 8) errors.push('Password must be at least 8 characters');
  if (errors.length) return res.status(400).json({ error: errors.join('. ') });
  const before = { role: u.role, scope: u.scope, pages: u.pages, active: u.active };
  const patch = { ...value };
  // role change / deactivation / password reset invalidate the user's existing sessions
  if (value.role !== u.role || (!value.active && u.active) || pw) patch.tokenVersion = (u.tokenVersion || 0) + 1;
  if (pw) patch.passwordHash = await bcrypt.hash(pw, 10);
  const nu = await store.updateUser(u.id, patch);
  if (pw) await audit('password_reset', req.user, { target: nu.email }, req.ip);
  await audit('user_update', req.user, { target: nu.email, before, after: { role: nu.role, scope: nu.scope, pages: nu.pages, active: nu.active } }, req.ip);
  res.json({ user: adminView(nu) });
}));
admin.delete('/users/:id', wrap(async (req, res) => {
  const u = await store.getUser(req.params.id); if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.id === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account' });
  if (u.role === 'admin' && activeAdmins(await store.listUsers()) < 2 && u.active) return res.status(400).json({ error: 'At least one admin is required' });
  await store.deleteUser(u.id); await audit('user_delete', req.user, { target: u.email }, req.ip);
  res.json({ ok: true });
}));
admin.get('/users/:id/preview', wrap(async (req, res) => {
  const u = await store.getUser(req.params.id); if (!u) return res.status(404).json({ error: 'User not found' });
  res.json(await coverage(scopeOf(u)));
}));
admin.post('/preview-scope', wrap(async (req, res) => res.json(await coverage(sanitizeScope(req.body?.scope)))));
admin.get('/overview', wrap(async (req, res) => res.json(await adminOverview())));
admin.get('/audit', wrap(async (req, res) => {
  res.json(await store.auditQuery({ type: req.query.type, q: String(req.query.q || ''), limit: Math.min(500, Number(req.query.limit) || 100) }));
}));
admin.get('/dimensions', wrap((req, res) => {
  const d = D.dicts;
  res.json({ markets: d.market, regions: d.region, countries: d.country, departments: d.department, categories: d.category, segments: d.segment, shipModes: d.shipMode, years: d.year });
}));

// ---------- admin: data management (import new data, refresh the in-memory dataset) ----------
const csvBody = express.raw({ type: () => true, limit: process.env.MAX_UPLOAD || '150mb' });
const dataInfo = async () => ({
  dataset: { rows: D.n, source: D.source, from: D.dateRange.from, to: D.dateRange.to, loadedAt: D.loadedAt, years: D.dicts.year },
  database: { enabled: dbm.enabled(), driver: dbm.driver(), ...(await importer.stats()) },
  imports: await importer.history(),
  columns: { required: importer.REQUIRED, optional: importer.COLUMNS.filter((c) => !importer.REQUIRED.includes(c)) },
});
const fileName = (req) => String(req.headers['x-filename'] || 'upload.csv').slice(0, 120);
const needBody = (req) => (Buffer.isBuffer(req.body) && req.body.length ? null : 'Send the CSV file as the request body');
admin.get('/data', wrap(async (req, res) => res.json(await dataInfo())));
admin.get('/data/template', wrap((req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="order-items-template.csv"');
  res.send([...importer.REQUIRED, ...importer.COLUMNS.filter((c) => !importer.REQUIRED.includes(c))].join(',') + '\n');
}));
admin.post('/data/preview', csvBody, wrap(async (req, res) => {
  const bad = needBody(req); if (bad) return res.status(400).json({ error: bad });
  res.json(await importer.importCsv({ buffer: req.body, filename: fileName(req), dryRun: true, mode: 'upsert', userEmail: req.user.email }));
}));
admin.post('/data/import', csvBody, wrap(async (req, res) => {
  const bad = needBody(req); if (bad) return res.status(400).json({ error: bad });
  const mode = req.query.mode === 'replace' ? 'replace' : 'upsert';
  if (importer.busy()) return res.status(409).json({ error: 'Another import is running' });
  const report = await importer.importCsv({ buffer: req.body, filename: fileName(req), mode, userEmail: req.user.email });
  await reloadDataset();
  await audit('data_import', req.user, { file: report.filename, mode, inserted: report.inserted, updated: report.updated, skipped: report.skipped }, req.ip);
  res.json({ report, ...(await dataInfo()) });
}));
admin.post('/data/reload', wrap(async (req, res) => {
  await reloadDataset(); await audit('data_reload', req.user, { rows: D.n, source: D.source }, req.ip);
  res.json(await dataInfo());
}));
admin.post('/data/seed', wrap(async (req, res) => {
  if (!dbm.enabled()) return res.status(400).json({ error: 'No database configured' });
  if ((await importer.stats()).rows > 0) return res.status(400).json({ error: 'The database already has data. Use an import instead.' });
  const r = await importer.seedFromBundled(bundledRaw, dayToISO);
  await reloadDataset(); await audit('data_seed', req.user, r, req.ip);
  res.json(await dataInfo());
}));
api.use('/admin', admin);
