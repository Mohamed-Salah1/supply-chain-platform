// PostgreSQL / Supabase persistence for users, audit log and import history.
import { query } from '../db.js';
import { config } from '../config.js';

const toUser = (r) => r && ({
  id: r.id, name: r.name, email: r.email, role: r.role, title: r.title || '', active: r.active, passwordHash: r.password_hash,
  pages: r.pages || [], canExport: r.can_export, scope: r.scope || {}, tokenVersion: r.token_version || 0,
  createdAt: +new Date(r.created_at), lastLogin: r.last_login ? +new Date(r.last_login) : null,
});
const COLS = { name: 'name', email: 'email', role: 'role', title: 'title', active: 'active', passwordHash: 'password_hash', pages: 'pages', canExport: 'can_export', scope: 'scope', tokenVersion: 'token_version', lastLogin: 'last_login' };
const JSONB = new Set(['pages', 'scope']);

export default {
  kind: 'postgres',
  async init({ light } = {}) {
    if (light) return; // serverless cold start: skip housekeeping that belongs to a single long-running process
    await this.purgeAudit();
    // an import cannot survive a server restart: mark leftovers as failed instead of 'running' forever
    try { await query("update data_imports set status = 'failed', errors = '[{\"error\":\"interrupted (server restarted)\"}]'::jsonb where status = 'running'"); } catch {}
  },
  async listUsers() { return (await query('select * from app_users order by id')).rows.map(toUser); },
  async getUser(id) { return toUser((await query('select * from app_users where id = $1', [Number(id)])).rows[0]); },
  async getUserByEmail(e) { return toUser((await query('select * from app_users where email = $1', [String(e).trim().toLowerCase()])).rows[0]); },
  async createUser(u) {
    const r = await query(
      'insert into app_users (name,email,role,title,active,password_hash,pages,can_export,scope) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9::jsonb) returning *',
      [u.name, u.email, u.role, u.title || '', u.active ?? true, u.passwordHash, JSON.stringify(u.pages || []), !!u.canExport, JSON.stringify(u.scope || {})]);
    return toUser(r.rows[0]);
  },
  async updateUser(id, patch) {
    const sets = [], vals = [];
    for (const [k, v] of Object.entries(patch)) {
      if (!COLS[k]) continue;
      vals.push(JSONB.has(k) ? JSON.stringify(v) : k === 'lastLogin' ? new Date(v) : v);
      sets.push(`${COLS[k]} = $${vals.length}${JSONB.has(k) ? '::jsonb' : ''}`);
    }
    if (!sets.length) return this.getUser(id);
    vals.push(Number(id));
    return toUser((await query(`update app_users set ${sets.join(', ')} where id = $${vals.length} returning *`, vals)).rows[0]);
  },
  async deleteUser(id) { await query('delete from app_users where id = $1', [Number(id)]); },
  async audit(type, user, detail = {}, ip = '') {
    try { await query('insert into audit_log (type,user_id,email,ip,detail) values ($1,$2,$3,$4,$5::jsonb)', [type, user?.id ?? null, user?.email ?? detail.email ?? null, ip || '', JSON.stringify(detail || {})]); }
    catch (e) { console.error('[audit] insert failed:', e.message); }
  },
  async auditQuery({ type, q, limit = 100 }) {
    const where = [], p = [];
    if (type && type !== 'all') { p.push(type); where.push(`type = $${p.length}`); }
    if (q) { p.push('%' + q.toLowerCase() + '%'); where.push(`(lower(coalesce(email,'')) like $${p.length} or lower(detail::text) like $${p.length})`); }
    const w = where.length ? 'where ' + where.join(' and ') : '';
    const total = (await query(`select count(*)::int c from audit_log ${w}`, p)).rows[0].c;
    const rows = (await query(`select id::int, t, type, user_id, email, ip, detail from audit_log ${w} order by id desc limit ${Math.min(500, Number(limit) || 100)}`, p)).rows;
    const types = (await query('select distinct type from audit_log order by type')).rows.map((r) => r.type);
    return { total, events: rows.map((r) => ({ id: r.id, t: +new Date(r.t), type: r.type, userId: r.user_id, email: r.email, ip: r.ip, detail: r.detail || {} })), types };
  },
  async auditSince(ms) {
    const rows = (await query('select id::int, t, type, user_id, email, detail from audit_log where t >= $1 order by t desc limit 20000', [new Date(ms)])).rows;
    return rows.map((r) => ({ id: r.id, t: +new Date(r.t), type: r.type, userId: r.user_id, email: r.email, detail: r.detail || {} }));
  },
  async purgeAudit() { try { await query(`delete from audit_log where t < now() - ($1 || ' days')::interval`, [String(config.auditRetentionDays)]); } catch (e) { console.error('[audit] purge failed:', e.message); } },
  async recordImport(r) {
    const x = await query('insert into data_imports (user_email,kind,mode,filename,rows_read,inserted,updated,skipped,status,errors) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb) returning id',
      [r.userEmail || null, r.kind, r.mode, r.filename || null, r.rowsRead || 0, r.inserted || 0, r.updated || 0, r.skipped || 0, r.status || 'ok', JSON.stringify((r.errors || []).slice(0, 20))]);
    return x.rows[0].id;
  },
  async finishImport(id, r) {
    if (!id) return;
    await query('update data_imports set inserted = coalesce($2, inserted), updated = coalesce($3, updated), status = $4, errors = coalesce($5::jsonb, errors) where id = $1',
      [id, r.inserted ?? null, r.updated ?? null, r.status || 'ok', r.errors ? JSON.stringify(r.errors.slice(0, 20)) : null]);
  },
  async listImports(limit = 15) {
    const rows = (await query('select id, created_at, user_email, kind, mode, filename, rows_read, inserted, updated, skipped, status, errors from data_imports order by id desc limit $1', [limit])).rows;
    return rows.map((r) => ({ id: r.id, at: +new Date(r.created_at), userEmail: r.user_email, kind: r.kind, mode: r.mode, filename: r.filename, rowsRead: r.rows_read, inserted: r.inserted, updated: r.updated, skipped: r.skipped, status: r.status, errors: r.errors || [] }));
  },
  async flush() {},
};
