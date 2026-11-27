// Command line tools:  npm run db:migrate | db:seed | data:import -- file.csv [--replace] [--dry-run] | data:stats
import * as db from './db.js';
import { config } from './config.js';
import { initStore } from './store/index.js';
import { bundledRaw, dayToISO } from './dataset.js';
import * as importer from './importer.js';

const [cmd, ...args] = process.argv.slice(2);
const flag = (f) => args.includes(f);
const file = args.find((a) => !a.startsWith('--'));
try {
  if (!config.databaseUrl) throw new Error('DATABASE_URL is empty. Put your Supabase connection string in .env first.');
  await db.connect(); await db.migrate(); await initStore();
  if (cmd === 'migrate') console.log('Schema is up to date.');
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
