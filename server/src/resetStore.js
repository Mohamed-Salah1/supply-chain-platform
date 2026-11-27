import fs from 'node:fs'; import path from 'node:path'; import { config } from './config.js';
const f = path.join(config.dataDir, 'store.json');
if (fs.existsSync(f)) fs.unlinkSync(f);
console.log('store.json removed - users will be re-seeded on next start.');
