// JSON-file persistence: used when DATABASE_URL is empty. Same async API as pgStore.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

const FILE = path.join(config.dataDir, 'store.json');
let db = { users: [], audit: [], seq: 1 };
let timer = null;
function persist() {
  clearTimeout(timer);
  timer = setTimeout(() => { const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, FILE); }, 150);
}
const clone = (u) => (u ? { ...u, pages: [...(u.pages || [])], scope: JSON.parse(JSON.stringify(u.scope || {})), tokenVersion: u.tokenVersion || 0 } : null);

export default {
  kind: 'file',
  async init() {
    if (fs.existsSync(FILE)) { try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { console.error('store.json is corrupted - starting empty'); } }
  },
  async listUsers() { return db.users.map(clone); },
  async getUser(id) { return clone(db.users.find((u) => u.id === Number(id))); },
  async getUserByEmail(e) { return clone(db.users.find((u) => u.email === String(e).trim().toLowerCase())); },
  async createUser(u) { const row = { ...u, id: db.seq++, tokenVersion: 0, createdAt: Date.now(), lastLogin: null }; db.users.push(row); persist(); return clone(row); },
  async updateUser(id, patch) { const u = db.users.find((x) => x.id === Number(id)); if (!u) return null; Object.assign(u, patch); persist(); return clone(u); },
  async deleteUser(id) { db.users = db.users.filter((u) => u.id !== Number(id)); persist(); },
  async audit(type, user, detail = {}, ip = '') {
    db.audit.push({ id: db.seq++, t: Date.now(), type, userId: user?.id ?? null, email: user?.email ?? detail.email ?? null, ip, detail });
    if (db.audit.length > 5000) db.audit.splice(0, db.audit.length - 5000);
    persist();
  },
  async auditQuery({ type, q, limit = 100 }) {
    let list = db.audit.slice().reverse();
    const types = [...new Set(db.audit.map((e) => e.type))];
    if (type && type !== 'all') list = list.filter((e) => e.type === type);
    if (q) { const s = q.toLowerCase(); list = list.filter((e) => (e.email || '').toLowerCase().includes(s) || JSON.stringify(e.detail || {}).toLowerCase().includes(s)); }
    return { total: list.length, events: list.slice(0, limit), types };
  },
  async auditSince(ms) { return db.audit.filter((e) => e.t >= ms); },
  async recordImport() { return null; },
  async finishImport() {},
  async listImports() { return []; },
  async purgeAudit() {},
  async flush() { clearTimeout(timer); fs.writeFileSync(FILE, JSON.stringify(db)); },
};
