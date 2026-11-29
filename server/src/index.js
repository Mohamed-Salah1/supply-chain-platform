// Long-running server (local dev, Render, Railway, a VPS...). For Vercel see /api/index.js.
import { config } from './config.js';
import * as db from './db.js';
import { store } from './store/index.js';
import { D } from './dataset.js';
import { app, ready } from './app.js';

try { await ready(); }
catch (e) { console.error('[startup]', e.message); process.exit(1); }
console.log(`[store] users + audit in ${store.kind}`);

const server = app.listen(config.port, () => console.log(`[api] http://localhost:${config.port}  (${D.n.toLocaleString()} rows, database: ${db.driver()})`));
let closing = false;
async function shutdown() {
  if (closing) return; closing = true;
  server.close();
  try { await store.flush(); await db.close(); } catch {}
  process.exit(0);
}
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, shutdown);
process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));
