// Dataset metadata (dictionaries, row count, date range) read from the database and cached briefly.
// The data itself stays in Postgres: every analytic query runs as SQL over mv_order_items (see query.js).
// This file also reads the bundled snapshot (server/data/dataset.json.gz) so an empty database can be seeded.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { config } from './config.js';
import * as db from './db.js';

export const models = JSON.parse(fs.readFileSync(path.join(config.dataDir, 'models.json'), 'utf8'));

const T = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i32: Int32Array, f32: Float32Array, f64: Float64Array };
const SPEC = {
  market: 'u16', region: 'u16', country: 'u16', department: 'u16', category: 'u16', product: 'u16', segment: 'u16',
  shipMode: 'u16', delStatus: 'u16', ordStatus: 'u16', payType: 'u16', custState: 'u16', year: 'u16', month: 'u8',
  day: 'i32', orderId: 'i32', itemId: 'i32', customerId: 'i32', daysReal: 'u8', daysSched: 'u8', late: 'u8', qty: 'u16',
  sales: 'f64', net: 'f64', profit: 'f64', discount: 'f32', pLate: 'i8', pDays: 'f32', pBen: 'f32',
};
const DICT_DIMS = ['market', 'region', 'country', 'department', 'category', 'product', 'segment', 'shipMode', 'delStatus', 'ordStatus', 'payType', 'custState'];
// dictionary dimension -> order_items column

const EPOCH = Date.UTC(2000, 0, 1);
const BUNDLED_EPOCH = Date.UTC(2015, 0, 1);
export const dayToISO = (d) => new Date(EPOCH + d * 86400000).toISOString().slice(0, 10);
const isoToDay = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - EPOCH) / 86400000);

function emptyRaw() {
  const dicts = Object.fromEntries([...DICT_DIMS, 'year'].map((k) => [k, []]));
  return { rows: 0, dicts, cols: Object.fromEntries(Object.keys(SPEC).map((k) => [k, []])) };
}

function fromBundled() {
  const file = path.join(config.dataDir, 'dataset.json.gz');
  if (!fs.existsSync(file)) {
    console.warn('[data] no bundled snapshot (server/data/dataset.json.gz) - starting empty. Import a CSV from Admin > Data.');
    return emptyRaw();
  }
  const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
  const shift = Math.round((BUNDLED_EPOCH - EPOCH) / 86400000);
  raw.cols.day = Int32Array.from(raw.cols.day, (d) => d + shift);
  return raw;
}


// dictionary dimension -> [dimension table, column]; the dims are rebuilt from the data, so they hold exactly the values that exist
const DIM_SRC = {
  market: ['dim_market', 'market_name'], region: ['dim_region', 'region_name'], country: ['dim_order_country', 'country_name'],
  department: ['dim_department', 'department_name'], category: ['dim_category', 'category_name'], product: ['dim_product', 'product_name'],
  segment: ['dim_customer_segment', 'segment_name'], shipMode: ['dim_shipping_mode', 'shipping_mode'], delStatus: ['dim_delivery_status', 'delivery_status'],
  ordStatus: ['dim_order_status', 'order_status'], payType: ['dim_payment_type', 'payment_type'], custState: ['dim_customer_state', 'state_name'],
};
const byValue = (a, b) => String(a).localeCompare(String(b));

/** Metadata shared by all modules. Replaced in place on every (re)load so imports of `D` stay valid. */
export const D = { n: 0, dicts: { year: [] }, dateRange: { from: null, to: null }, source: 'database', loadedAt: 0, version: '' };

export async function dbRowCount() { return (await db.query('select count(*)::int c from order_items')).rows[0].c; }

let loading = null;
/** (Re)read the metadata from the database. */
export async function loadDataset() {
  const sql = Object.entries(DIM_SRC).map(([k, [t, c]]) => `select '${k}' d, ${c}::text v from ${t}`).join(' union ')
    + " union select 'year', yr::text from (select distinct yr from mv_order_items) y";
  const [dimRows, stat] = await Promise.all([
    db.query(sql),
    db.query("select count(*)::int n, min(order_date)::text f, max(order_date)::text t from mv_order_items"),
  ]);
  const dicts = Object.fromEntries([...Object.keys(DIM_SRC), 'year'].map((k) => [k, []]));
  for (const r of dimRows.rows) dicts[r.d].push(r.v);
  for (const k of Object.keys(DIM_SRC)) dicts[k].sort(byValue);
  dicts.year = dicts.year.map(Number).sort((a, b) => a - b);
  dicts.quarter = [1, 2, 3, 4]; dicts.month = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const s = stat.rows[0];
  const version = `${s.n}|${s.f}|${s.t}|${dicts.year.join(',')}`;
  const changed = version !== D.version;
  D.dicts = dicts; D.n = s.n; D.dateRange = { from: s.f, to: s.t }; D.loadedAt = Date.now(); D.version = version;
  if (changed) console.log(`[data] ${D.n.toLocaleString()} order items (${D.dateRange.from} -> ${D.dateRange.to}) available in ${db.driver()}`);
  return D;
}
export const reloadDataset = async () => { const { clearCache } = await import('./cache.js'); clearCache(); return loadDataset(); };

/** Cheap guard used before every API request: refreshes the metadata when it is older than `ttl` ms (other instances may have imported data). */
export async function ensureDataset(ttl = 300000) {
  if (D.loadedAt && Date.now() - D.loadedAt < ttl) return D;
  if (!loading) loading = loadDataset().finally(() => { loading = null; });
  try { await loading; } catch (e) { if (!D.loadedAt) throw e; console.error('[data] refresh failed, using cached metadata:', e.message); D.loadedAt = Date.now(); }
  return D;
}
/** The bundled snapshot as plain column arrays (used to seed an empty database). */
export const bundledRaw = () => fromBundled();
