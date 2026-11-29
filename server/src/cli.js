// Command line tools:  npm run db:migrate | db:seed | data:import -- file.csv [--replace] [--dry-run] | data:stats
import * as db from './db.js';
import { config } from './config.js';
import { initStore } from './store/index.js';
import { bundledRaw, dayToISO, loadDataset } from './dataset.js';
import { seed } from './seed.js';
import * as importer from './importer.js';

const [cmd, ...args] = process.argv.slice(2);
const flag = (f) => args.includes(f);
const file = args.find((a) => !a.startsWith('--'));
try {
  if (!config.databaseUrl) throw new Error('DATABASE_URL is empty. Put your Supabase connection string in server/.env first.');
  await db.connect(); await db.migrate(); await initStore();
  if (cmd === 'migrate') {
    // one-time setup for a new database (also safe to re-run): schema, analytics table, first admin + demo users
    const st = await importer.stats();
    if (st.rows > 0 && st.fact_rows === 0) { console.log('Building the snowflake schema...'); await importer.rebuildSnowflake(); }
    await db.query('refresh materialized view mv_order_items');
    await loadDataset(); await seed();
    console.log('Schema is up to date.', st.rows ? `${st.rows} order items.` : 'No data yet: run "npm run db:seed" or import a CSV.');
  } else if (cmd === 'rebuild') console.log('Rebuilt', await importer.rebuildSnowflake(), 'fact rows (analytics table refreshed).');
  else if (cmd === 'seed') {
    if ((await importer.stats()).rows > 0) console.log('order_items already has data - nothing to do.');
    else console.log('Seeded', await importer.seedFromBundled(bundledRaw, dayToISO));
  } else if (cmd === 'import') {
    if (!file) throw new Error('Usage: npm run data:import -- path/to/file.csv [--replace] [--dry-run]');
    const r = await importer.importCsv({ filePath: file, filename: file.split(/[\\/]/).pop(), mode: flag('--replace') ? 'replace' : 'upsert', dryRun: flag('--dry-run'), userEmail: 'cli' });
    console.log(JSON.stringify(r, null, 2));
  } else if (cmd === 'stats') console.log(await importer.stats());
  else console.log('Commands: migrate | rebuild | seed | import <file.csv> [--replace] [--dry-run] | stats');
} catch (e) { console.error('Error:', e.message); process.exitCode = 1; }
await db.close();
