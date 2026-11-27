// In-memory columnar dataset. Loaded from Postgres/Supabase (table order_items) when a database is configured and
// has rows, otherwise from the bundled snapshot. reloadDataset() rebuilds everything in place after an import.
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
const DB_DIM = { market: 'market', region: 'order_region', country: 'order_country', department: 'department_name', category: 'category_name', product: 'product_name', segment: 'customer_segment', shipMode: 'shipping_mode', delStatus: 'delivery_status', ordStatus: 'order_status', payType: 'payment_type', custState: 'customer_state' };

const EPOCH = Date.UTC(2000, 0, 1);
const BUNDLED_EPOCH = Date.UTC(2015, 0, 1);
export const dayToISO = (d) => new Date(EPOCH + d * 86400000).toISOString().slice(0, 10);
const isoToDay = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - EPOCH) / 86400000);

// D and CODE are exported once and mutated in place, so every module that imported them sees reloads.
export const D = { n: 0, dicts: {}, c: {}, productCategory: new Uint16Array(0), dateRange: { from: null, to: null }, baseYear: 2015, years: 1, source: 'none', loadedAt: 0 };
export const CODE = { delCanceled: -1, delLate: -1, ordCanceled: -1, ordFraud: -1 };

function finalize(raw, source) {
  const cols = {};
  for (const [k, t] of Object.entries(SPEC)) cols[k] = raw.cols[k] instanceof T[t] ? raw.cols[k] : T[t].from(raw.cols[k]);
  const n = raw.rows;
  for (const k of Object.keys(D.c)) delete D.c[k];
  Object.assign(D.c, cols);
  D.n = n;
  D.dicts = raw.dicts; // replaced wholesale; consumers always read D.dicts.x at call time
  D.c.zero = new Uint8Array(n);
  D.dicts.quarter = [1, 2, 3, 4];
  D.dicts.month = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  const yrs = D.dicts.year.map(Number);
  D.baseYear = yrs.length ? Math.min(...yrs) : 2015;
  D.years = yrs.length ? Math.max(...yrs) - D.baseYear + 1 : 1;
  // precomputed time keys: month index and quarter index counted from the first year in the data
  D.c.ym = new Uint16Array(n); D.c.qk = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    const y = yrs[D.c.year[i]] - D.baseYear, m = D.c.month[i];
    D.c.ym[i] = y * 12 + m - 1; D.c.qk[i] = y * 4 + Math.floor((m - 1) / 3);
  }
  const code = (dim, label) => D.dicts[dim].indexOf(label);
  CODE.delCanceled = code('delStatus', 'SHIPPING CANCELED');
  CODE.delLate = code('delStatus', 'LATE DELIVERY');
  CODE.ordCanceled = code('ordStatus', 'CANCELED');
  CODE.ordFraud = code('ordStatus', 'SUSPECTED_FRAUD');

  D.productCategory = new Uint16Array(D.dicts.product.length);
  let mn = 1e9, mx = -1e9;
  for (let i = 0; i < n; i++) { D.productCategory[D.c.product[i]] = D.c.category[i]; const d = D.c.day[i]; if (d < mn) mn = d; if (d > mx) mx = d; }
  D.dateRange = n ? { from: dayToISO(mn), to: dayToISO(mx) } : { from: null, to: null };
  D.source = source;
  D.loadedAt = Date.now();
}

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

export async function dbRowCount() { return (await db.query('select count(*)::int c from order_items')).rows[0].c; }

async function fromDatabase() {
  // prefer the snowflake (flat view over dim_* + fact_order_items); fall back to the staging table if it was not built yet
  const fact = (await db.query('select count(*)::int c from fact_order_items')).rows[0].c;
  const src = fact > 0 ? 'vw_order_items_flat' : 'order_items';
  const n = fact > 0 ? fact : await dbRowCount();
  const dicts = {}, cols = {};
  for (const k of DICT_DIMS) { dicts[k] = []; }
  const maps = Object.fromEntries(DICT_DIMS.map((k) => [k, new Map()]));
  for (const [k, t] of Object.entries(SPEC)) cols[k] = new T[t](n);
  const yearSet = new Set();
  const sel = `order_id, order_item_id, customer_id, to_char(order_date,'YYYY-MM-DD') d, extract(year from order_date)::int y, extract(month from order_date)::int m,
    days_shipping_real, days_shipping_scheduled, late_delivery_risk, quantity, sales, order_item_total, benefit_per_order, discount_rate,
    pred_late, pred_days, pred_benefit, ${DICT_DIMS.map((k) => `coalesce(${DB_DIM[k]}, '')`).join(', ')}`;
  // keyset pagination keeps memory flat and works on every pooler
  let last = -1, i = 0;
  const PAGE = 20000;
  for (;;) {
    const rows = await db.queryRows(`select ${sel}, order_item_id from ${src} where order_item_id > $1 order by order_item_id limit ${PAGE}`, [last]);
    if (!rows.length) break;
    for (const r of rows) {
      if (i >= n) break;
      cols.orderId[i] = r[0]; cols.itemId[i] = r[1]; cols.customerId[i] = r[2];
      cols.day[i] = isoToDay(r[3]); yearSet.add(r[4]); cols.year[i] = r[4]; cols.month[i] = r[5];
      cols.daysReal[i] = r[6] ?? 0; cols.daysSched[i] = r[7] ?? 0; cols.late[i] = r[8] ?? 0; cols.qty[i] = r[9] ?? 1;
      cols.sales[i] = +r[10] || 0; cols.net[i] = +r[11] || 0; cols.profit[i] = +r[12] || 0; cols.discount[i] = +r[13] || 0;
      cols.pLate[i] = r[14] == null ? -1 : r[14]; cols.pDays[i] = r[15] == null ? -1 : +r[15]; cols.pBen[i] = r[16] == null ? 0 : +r[16];
      DICT_DIMS.forEach((k, j) => {
        const v = r[17 + j]; const mp = maps[k];
        let id = mp.get(v); if (id === undefined) { id = mp.size; mp.set(v, id); dicts[k].push(v); }
        cols[k][i] = id;
      });
      i++;
    }
    last = rows[rows.length - 1][rows[0].length - 1];
    if (rows.length < PAGE) break;
  }
  // sort dictionaries alphabetically for stable UI order and remap codes
  for (const k of DICT_DIMS) {
    const order = dicts[k].map((v, id) => [v, id]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const remap = new Uint16Array(order.length); order.forEach(([, old], neu) => { remap[old] = neu; });
    dicts[k] = order.map(([v]) => v);
    for (let r = 0; r < i; r++) cols[k][r] = remap[cols[k][r]];
  }
  const years = [...yearSet].sort((a, b) => a - b);
  dicts.year = years;
  const yi = new Map(years.map((y, j) => [y, j]));
  for (let r = 0; r < i; r++) cols.year[r] = yi.get(cols.year[r]);
  return { rows: i, dicts, cols };
}

/** Load (or reload) the in-memory dataset. Prefers the database when it has data. */
export async function loadDataset() {
  let source = 'bundled', raw = null;
  if (db.enabled()) {
    try { if (await dbRowCount() > 0) { raw = await fromDatabase(); source = 'database'; } }
    catch (e) { console.error('[data] could not read order_items, falling back to the bundled snapshot:', e.message); }
  }
  if (!raw) raw = fromBundled();
  finalize(raw, source);
  console.log(`[data] ${D.n.toLocaleString()} order items loaded from ${D.source} (${D.dateRange.from} -> ${D.dateRange.to})`);
  return D;
}
export const reloadDataset = loadDataset;
/** The bundled snapshot as plain column arrays (used to seed an empty database). */
export const bundledRaw = () => fromBundled();
