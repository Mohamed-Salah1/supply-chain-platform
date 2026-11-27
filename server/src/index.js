import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { config, assertProductionSafe } from './config.js';
import * as db from './db.js';
import { initStore, store } from './store/index.js';
import { loadDataset, D } from './dataset.js';
import { seed } from './seed.js';
import { rebuildSnowflake } from './importer.js';
import { api } from './routes/api.js';

assertProductionSafe();
if (config.databaseUrl) {
  try { await db.connect(); await db.migrate(); console.log(`[db] connected (${db.driver()})`); }
  catch (e) { console.error('[db] cannot connect to the database:', e.message); console.error('     Check DATABASE_URL (use the Supabase "Session pooler" string, password URL-encoded).'); process.exit(1); }
}
await initStore();
if (db.enabled()) { // staging has rows but the snowflake is empty (first run after upgrading): build it once
  const [{ s, f }] = (await db.query('select (select count(*) from order_items)::int s, (select count(*) from fact_order_items)::int f')).rows;
  if (s > 0 && f === 0) { console.log('[db] building the snowflake schema from staging...'); await rebuildSnowflake(); }
}
await loadDataset();
await seed();
console.log(`[store] users + audit in ${store.kind}`);

// tiny per-IP rate limiter for the whole API (login has its own stricter one)
const hits = new Map();
const limiter = (max, windowMs) => (req, res, next) => {
  const now = Date.now(); const k = req.ip; let h = hits.get(k);
  if (!h || h.reset < now) { h = { n: 0, reset: now + windowMs }; hits.set(k, h); }
  if (++h.n > max) return res.status(429).json({ error: 'Too many requests, slow down' });
  next();
};
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (h.reset < now) hits.delete(k); }, 60000).unref();

const app = express();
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
app.use('/api', limiter(Number(process.env.API_RATE_LIMIT || 600), 60000), (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); }, api);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

if (fs.existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist, { maxAge: '1h', index: false }));
  app.get('*', (req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
} else {
  app.get('/', (req, res) => res.type('text').send('API is running. Start the client with "npm run dev" (http://localhost:5173) or build it with "npm run build".'));
}

// central error handler: never leak internals, keep the status of expected errors
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (res.headersSent) return res.end();
  const status = err.status || err.statusCode || (err.type === 'entity.too.large' ? 413 : 500);
  if (status >= 500) console.error(`[error] ${req.method} ${req.originalUrl}:`, err);
  res.status(status).json({ error: status >= 500 ? 'Server error' : err.message });
});

const server = app.listen(config.port, () => console.log(`[api] http://localhost:${config.port}  (${D.n.toLocaleString()} rows from ${D.source})`));
let closing = false;
async function shutdown() {
  if (closing) return; closing = true;
  server.close();
  try { await store.flush(); await db.close(); } catch {}
  process.exit(0);
}
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, shutdown);
process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));
