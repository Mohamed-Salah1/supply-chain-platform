/**
 * Database access. Works with:
 *   - a real PostgreSQL / Supabase connection string  (DATABASE_URL=postgresql://...)
 *   - an embedded Postgres for local dev and tests      (DATABASE_URL=pglite://./server/data/pgdata  or pglite://memory)
 *   - nothing (DATABASE_URL empty, local dev only): config.js points it at an embedded Postgres in server/data/pgdata
 */
import fs from 'node:fs';
import pg from 'pg';
import { config } from './config.js';

let kind = null; // 'pg' | 'pglite' | null
let pool = null;
let lite = null;

export const enabled = () => kind !== null;
export const driver = () => kind;

function sslFor(url) {
  const mode = config.databaseSsl;
  if (mode === 'false' || mode === 'off' || /sslmode=disable/.test(url)) return false;
  if (mode === 'true' || mode === 'strict') return { rejectUnauthorized: true };
  const host = new URL(url.replace(/^postgres(ql)?:/, 'http:')).hostname;
  if (['localhost', '127.0.0.1', '::1'].includes(host)) return false;
  return { rejectUnauthorized: false }; // Supabase's pooler/direct certs chain to a private CA
}

export async function connect() {
  const url = config.databaseUrl;
  if (!url) return false;
  if (kind) return true; // warm serverless instance: reuse the pool
  if (url.startsWith('pglite:')) {
    const mod = '@electric-sql/pglite'; // kept out of static analysis so serverless bundles do not ship the WASM engine
    const { PGlite } = await import(mod);
    const target = url.slice('pglite://'.length);
    if (target && target !== 'memory') fs.mkdirSync(target, { recursive: true });
    lite = new PGlite(target && target !== 'memory' ? target : undefined);
    await lite.waitReady; kind = 'pglite';
  } else {
    const clean = url.replace(/([?&])sslmode=[^&]*&?/, '$1').replace(/[?&]$/, '');
    pool = new pg.Pool({ connectionString: clean, ssl: sslFor(url), max: Number(process.env.DB_POOL_MAX || (config.serverless ? 4 : 8)), idleTimeoutMillis: config.serverless ? 10000 : 30000, connectionTimeoutMillis: 15000 });
    pool.on('error', (e) => console.error('[db] idle client error:', e.message));
    await pool.query('select 1'); kind = 'pg';
  }
  return true;
}

export async function query(text, params = []) {
  if (kind === 'pglite') return lite.query(text, params);
  return pool.query(text, params);
}
/** Rows as arrays (cheaper for the 180K-row load). */
export async function queryRows(text, params = []) {
  if (kind === 'pglite') return (await lite.query(text, params, { rowMode: 'array' })).rows;
  return (await pool.query({ text, values: params, rowMode: 'array' })).rows;
}
export async function exec(sql) { if (kind === 'pglite') return lite.exec(sql); return pool.query(sql); }

/** Run fn({query}) inside a transaction. */
export async function tx(fn) {
  if (kind === 'pglite') return lite.transaction(async (t) => { await t.query("set local statement_timeout = '15min'"); return fn({ query: (q, p = []) => t.query(q, p) }); });
  const c = await pool.connect();
  try { await c.query('begin'); await c.query("set local statement_timeout = '15min'"); const r = await fn({ query: (q, p = []) => c.query(q, p) }); await c.query('commit'); return r; }
  catch (e) { await c.query('rollback').catch(() => {}); throw e; }
  finally { c.release(); }
}

export async function migrate() {
  await exec(fs.readFileSync(config.schemaFile, 'utf8'));
  await exec(fs.readFileSync(config.schemaFile.replace(/schema\.sql$/, 'snowflake.sql'), 'utf8'));
}
export async function ping() { try { await query('select 1'); return true; } catch { return false; } }
export async function close() { if (pool) await pool.end(); if (lite) await lite.close(); }
