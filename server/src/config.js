import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// tiny .env loader (no dependency)
for (const f of [path.join(ROOT, '.env'), path.join(ROOT, '..', '.env')]) {
  if (!fs.existsSync(f)) continue;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const secret = process.env.JWT_SECRET || 'dev-only-secret-change-me';

export const config = {
  port: Number(process.env.PORT || 4000),
  jwtSecret: secret,
  tokenTtl: '8h',
  cookieName: 'sc_token',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@supplychain.com').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@123',
  demoMode: (process.env.DEMO_MODE ?? 'true') !== 'false',
  serverless: !!(process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME),
  // no DATABASE_URL on a normal machine => embedded Postgres (server/data/pgdata), seeded from the bundled snapshot
  databaseUrl: (process.env.DATABASE_URL || '').trim() || ((process.env.VERCEL || process.env.NETLIFY) ? '' : 'pglite://' + path.join(ROOT, 'data', 'pgdata')),
  databaseSsl: (process.env.DATABASE_SSL || 'auto').toLowerCase(),
  auditRetentionDays: Number(process.env.AUDIT_RETENTION_DAYS || 180),
  isProd: process.env.NODE_ENV === 'production',
  dataDir: path.join(ROOT, 'data'),
  schemaFile: path.join(ROOT, '..', 'db', 'schema.sql'),
  clientDist: path.join(ROOT, '..', 'client', 'dist'),
};

export const PAGES = ['overview', 'sales', 'shipping', 'customers', 'predictive', 'records'];
export const ROLES = ['admin', 'manager', 'analyst', 'viewer'];

/** Refuse to start in production with insecure defaults. */
export function assertProductionSafe() {
  if (!config.isProd) return;
  const problems = [];
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 24) problems.push('JWT_SECRET must be set to a random string of 24+ characters');
  if (config.adminPassword === 'Admin@123' && config.demoMode === false) problems.push('ADMIN_PASSWORD must be changed from the default');
  if (!config.cookieSecure) problems.push('COOKIE_SECURE=true is required in production (serve over HTTPS)');
  if (problems.length) { console.error('\n[startup] Refusing to start in production:\n - ' + problems.join('\n - ') + '\n'); process.exit(1); }
}
