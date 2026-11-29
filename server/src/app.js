// Express app + one-time start-up. Used both by the long-running server (index.js) and by the serverless entry (api/index.js).
import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { config, assertProductionSafe } from './config.js';
import * as db from './db.js';
import { initStore } from './store/index.js';
import { loadDataset, ensureDataset, bundledRaw, dayToISO } from './dataset.js';
import { seed } from './seed.js';
import * as importer from './importer.js';
import { api } from './routes/api.js';

/** Start-up work. On a normal server this migrates the schema and seeds; serverless instances only connect (run `npm run db:migrate` once). */
async function init() {
  assertProductionSafe();
  if (!config.databaseUrl) throw new Error('DATABASE_URL is not set. Add your Supabase connection string to the environment variables.');
  try { await db.connect(); }
  catch (e) { throw new Error(`cannot connect to the database: ${e.message}. Check DATABASE_URL (Supabase "Session pooler" or "Transaction pooler" string, password URL-encoded).`); }
  if (config.serverless) { await initStore({ light: true }); await loadDataset(); return; }
  await db.migrate();
  console.log(`[db] connected (${db.driver()})`);
  await initStore();
  let { s, f } = (await db.query('select (select count(*) from order_items)::int s, (select count(*) from fact_order_items)::int f')).rows[0];
  if (s === 0 && db.driver() === 'pglite') { // embedded dev database: fill it from the bundled snapshot the first time
    console.log('[db] empty local database - loading the bundled sample (one-time, about a minute)...');
    try { await importer.seedFromBundled(bundledRaw, dayToISO); } catch (e) { console.warn('[db] no sample loaded:', e.message); }
    ({ s, f } = (await db.query('select (select count(*) from order_items)::int s, (select count(*) from fact_order_items)::int f')).rows[0]);
  }
  if (s > 0 && f === 0) { console.log('[db] building the snowflake schema from staging...'); await importer.rebuildSnowflake(); }
  await loadDataset();
  await seed();
}

let starting = null;
export const ready = () => (starting ||= init().catch((e) => { starting = null; throw e; }));

const hits = new Map();
const limiter = (max, windowMs) => (req, res, next) => {
  const now = Date.now(); const k = req.ip; let h = hits.get(k);
  if (!h || h.reset < now) { h = { n: 0, reset: now + windowMs }; hits.set(k, h); }
  if (++h.n > max) return res.status(429).json({ error: 'Too many requests, slow down' });
  next();
};
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (h.reset < now) hits.delete(k); }, 60000).unref();

export const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"],
  } },
}));
app.use(compression());
app.use(express.json({ limit: '200kb' }));
const gate = async (req, res, next) => { try { await ready(); await ensureDataset(); next(); } catch (e) { next(e); } };
app.use('/api', limiter(Number(process.env.API_RATE_LIMIT || 600), 60000), (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); }, gate, api);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

if (!config.serverless) {
  if (fs.existsSync(config.clientDist)) {
    app.use(express.static(config.clientDist, { maxAge: '1h', index: false }));
    app.get('*', (req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
  } else {
    app.get('/', (req, res) => res.type('text').send('API is running. Start the client with "npm run dev" (http://localhost:5173) or build it with "npm run build".'));
  }
}

// central error handler: never leak internals, keep the status of expected errors
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (res.headersSent) return res.end();
  const status = err.status || err.statusCode || (err.type === 'entity.too.large' ? 413 : 500);
  if (status >= 500) console.error(`[error] ${req.method} ${req.originalUrl}:`, err);
  res.status(status).json({ error: status >= 500 ? 'Server error' : err.message });
});
