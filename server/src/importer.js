// CSV -> order_items importer. Accepts the original Kaggle DataCo file or the cleaned one (headers are matched loosely,
// text is trimmed + upper-cased exactly like the cleaned dataset), validates every row and upserts by order_item_id.
import { parse } from 'csv-parse';
import { Readable } from 'node:stream';
import fs from 'node:fs';
import * as db from './db.js';
import { store } from './store/index.js';

const norm = (h) => String(h || '').replace(/^﻿/, '').toLowerCase().replace(/[^a-z0-9]/g, '');
// column -> accepted header spellings (normalised)
const ALIASES = {
  order_item_id: ['orderitemid'], order_id: ['orderid'], customer_id: ['customerid'],
  order_date: ['orderdatedateorders', 'orderdate'], shipping_date: ['shippingdatedateorders', 'shippingdate'],
  payment_type: ['type', 'paymenttype'], delivery_status: ['deliverystatus'], order_status: ['orderstatus'], shipping_mode: ['shippingmode'],
  market: ['market'], order_region: ['orderregion'], order_country: ['ordercountry'], order_state: ['orderstate'], order_city: ['ordercity'],
  customer_segment: ['customersegment'], customer_state: ['customerstate'], customer_country: ['customercountry'],
  department_name: ['departmentname'], category_name: ['categoryname'], product_name: ['productname'], product_price: ['productprice'],
  days_shipping_real: ['daysforshippingreal', 'daysshippingreal'], days_shipping_scheduled: ['daysforshipmentscheduled', 'daysshippingscheduled'],
  late_delivery_risk: ['latedeliveryrisk'], quantity: ['orderitemquantity', 'quantity'], sales: ['sales'], order_item_total: ['orderitemtotal'],
  benefit_per_order: ['benefitperorder', 'orderprofitperorder'], discount_rate: ['orderitemdiscountrate', 'discountrate'], profit_ratio: ['orderitemprofitratio', 'profitratio'],
  category_id: ['categoryid'], department_id: ['departmentid'],
  pred_late: ['predlate', 'predictedlate'], pred_days: ['preddays', 'predicteddays'], pred_benefit: ['predbenefit', 'predictedbenefit'],
};
const TEXT_REQ = ['payment_type', 'delivery_status', 'order_status', 'shipping_mode', 'market', 'order_region', 'order_country', 'customer_segment', 'department_name', 'category_name', 'product_name'];
const TEXT_OPT = ['order_state', 'order_city', 'customer_state', 'customer_country'];
const INT_REQ = ['order_item_id', 'order_id', 'customer_id', 'days_shipping_real', 'days_shipping_scheduled', 'late_delivery_risk', 'quantity'];
const NUM_REQ = ['sales', 'order_item_total', 'benefit_per_order'];
export const REQUIRED = ['order_item_id', 'order_id', 'customer_id', 'order_date', ...TEXT_REQ, ...INT_REQ.slice(3), ...NUM_REQ];
export const COLUMNS = Object.keys(ALIASES);

const decode = (buf) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('latin1').decode(buf); } };

/** Map the file's headers to table columns. */
export function mapHeaders(headers) {
  const byNorm = new Map(headers.map((h, i) => [norm(h), i]));
  const map = {}; const missing = [];
  for (const col of COLUMNS) {
    const hit = ALIASES[col].find((a) => byNorm.has(a));
    if (hit !== undefined) map[col] = byNorm.get(hit);
  }
  for (const c of REQUIRED) if (!(c in map)) missing.push(c);
  const unused = headers.filter((h, i) => !Object.values(map).includes(i));
  return { map, missing, unused };
}

/** "M/D/YYYY", "M/D/YYYY H:MM" or ISO -> "YYYY-MM-DD" (null when invalid). */
export function parseDate(v) {
  const s = String(v ?? '').trim(); if (!s) return null;
  let y, m, d, x;
  if ((x = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s))) { m = +x[1]; d = +x[2]; y = +x[3]; }
  else if ((x = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) { y = +x[1]; m = +x[2]; d = +x[3]; }
  else return null;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const num = (v) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/,/g, '')); return Number.isFinite(n) ? n : null; };
const txt = (v) => String(v ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

/** Validate + convert one CSV row; returns {row} or {error}. */
export function convertRow(rec, map) {
  const g = (c) => (c in map ? rec[map[c]] : undefined);
  const r = {};
  for (const c of INT_REQ) { const n = num(g(c)); if (n === null || !Number.isInteger(n)) return { error: `${c}: "${g(c)}" is not a whole number` }; r[c] = n; }
  for (const c of NUM_REQ) { const n = num(g(c)); if (n === null) return { error: `${c}: "${g(c)}" is not a number` }; r[c] = n; }
  for (const c of TEXT_REQ) { const t = txt(g(c)); if (!t) return { error: `${c} is empty` }; r[c] = t; }
  for (const c of TEXT_OPT) r[c] = c in map ? txt(g(c)) || null : null;
  r.order_date = parseDate(g('order_date')); if (!r.order_date) return { error: `order_date: "${g('order_date')}" is not a valid date` };
  r.shipping_date = 'shipping_date' in map ? parseDate(g('shipping_date')) : null;
  if (r.late_delivery_risk !== 0 && r.late_delivery_risk !== 1) return { error: 'late_delivery_risk must be 0 or 1' };
  if (r.quantity < 0 || r.days_shipping_real < 0 || r.days_shipping_scheduled < 0) return { error: 'negative quantity / days' };
  let dr = num(g('discount_rate')); if (dr === null) dr = 0;
  if (dr > 1) dr = dr / 100; // tolerate percentages (4 -> 0.04)
  r.discount_rate = dr;
  r.product_price = num(g('product_price')); r.profit_ratio = num(g('profit_ratio'));
  for (const c of ['category_id', 'department_id']) { const n = num(g(c)); r[c] = Number.isInteger(n) ? n : null; }
  r.pred_late = num(g('pred_late')); r.pred_days = num(g('pred_days')); r.pred_benefit = num(g('pred_benefit'));
  if (r.pred_late !== null && r.pred_late !== 0 && r.pred_late !== 1) r.pred_late = null;
  return { row: r };
}

const BATCH = 1000;
const NUMERIC_TYPES = { order_item_id: 'bigint', order_id: 'bigint', customer_id: 'bigint', order_date: 'date', shipping_date: 'date', days_shipping_real: 'int', days_shipping_scheduled: 'int', late_delivery_risk: 'smallint', quantity: 'int', sales: 'float8', order_item_total: 'float8', benefit_per_order: 'float8', discount_rate: 'float8', profit_ratio: 'float8', product_price: 'float8', category_id: 'int', department_id: 'int', pred_late: 'smallint', pred_days: 'real', pred_benefit: 'real' };
const ALL_COLS = ['order_item_id', 'order_id', 'customer_id', 'order_date', 'shipping_date', ...TEXT_REQ, ...TEXT_OPT, 'product_price', 'days_shipping_real', 'days_shipping_scheduled', 'late_delivery_risk', 'quantity', 'sales', 'order_item_total', 'benefit_per_order', 'discount_rate', 'profit_ratio', 'category_id', 'department_id', 'pred_late', 'pred_days', 'pred_benefit'];
const typeOf = (c) => NUMERIC_TYPES[c] || 'text';

/** Upsert a batch with unnest(): one round trip per batch, safe for every Postgres pooler. */
async function upsertBatch(tx, rows, importId, present) {
  const cols = ALL_COLS;
  const params = cols.map((c) => rows.map((r) => r[c] ?? null));
  const sel = cols.map((c, i) => `$${i + 1}::${typeOf(c)}[]`).join(', ');
  // only overwrite columns the file really contains, so a file without e.g. predictions never wipes them
  const updatable = cols.filter((c) => c !== 'order_item_id' && (!present || present.has(c)));
  const sql = `insert into order_items (${cols.join(',')}, import_id)
    select u.*, ${Number(importId) || 0} from unnest(${sel}) as u(${cols.join(',')})
    on conflict (order_item_id) do update set ${updatable.map((c) => `${c} = excluded.${c}`).join(', ')}, import_id = excluded.import_id, imported_at = now()
    returning (xmax = 0) as inserted`;
  const { rows: out } = await tx.query(sql, params);
  let ins = 0; for (const o of out) if (o.inserted) ins++;
  return { inserted: ins, updated: out.length - ins };
}

/**
 * Import a CSV (Buffer or file path).
 * mode: 'upsert' (add new + update changed rows) | 'replace' (wipe the table first, all-or-nothing).
 * dryRun: validate only, write nothing.
 */
let running = false;
export const busy = () => running;
export async function importCsv({ buffer, filePath, mode = 'upsert', filename, userEmail, dryRun = false }) {
  if (!db.enabled()) throw Object.assign(new Error('No database configured. Set DATABASE_URL (Supabase) to import data.'), { status: 400 });
  if (!['upsert', 'replace'].includes(mode)) throw Object.assign(new Error('mode must be upsert or replace'), { status: 400 });
  buffer = buffer || fs.readFileSync(filePath);
  const text = decode(buffer);
  const records = [];
  const parser = parse(text, { bom: true, skip_empty_lines: true, relax_column_count: true, relax_quotes: true });
  let headers = null;
  for await (const rec of Readable.from(parser)) { if (!headers) { headers = rec; continue; } records.push(rec); }
  if (!headers) throw Object.assign(new Error('The file is empty'), { status: 400 });
  const { map, missing } = mapHeaders(headers);
  if (missing.length) throw Object.assign(new Error('Missing required columns: ' + missing.join(', ')), { status: 400, missing });

  const errors = []; const seen = new Map(); let skipped = 0;
  for (let i = 0; i < records.length; i++) {
    const { row, error } = convertRow(records[i], map);
    if (error) { skipped++; if (errors.length < 20) errors.push({ line: i + 2, error }); continue; }
    if (seen.has(row.order_item_id)) skipped++; // duplicate id inside the file: the last occurrence wins
    seen.set(row.order_item_id, row);
  }
  const valid = [...seen.values()];
  const report = { rowsRead: records.length, valid: valid.length, skipped, inserted: 0, updated: 0, errors, mode, dryRun, filename: filename || null, hasPredictions: 'pred_late' in map || 'pred_days' in map || 'pred_benefit' in map };
  if (dryRun) return report;
  if (!valid.length) throw Object.assign(new Error('No valid rows found in the file'), { status: 400, report });
  if (mode === 'replace' && valid.length < 1000 && !process.env.ALLOW_SMALL_REPLACE) throw Object.assign(new Error('Replace mode needs at least 1,000 valid rows (safety check). Use upsert for small files.'), { status: 400, report });

  if (running) throw Object.assign(new Error('Another import is running'), { status: 409 });
  running = true;
  try {
  const importId = await store.recordImport({ userEmail, kind: 'csv', mode, filename, rowsRead: report.rowsRead, skipped, status: 'running', errors });
  try {
    await db.tx(async (tx) => {
      if (mode === 'replace') await tx.query('delete from order_items');
      for (let i = 0; i < valid.length; i += BATCH) {
        const r = await upsertBatch(tx, valid.slice(i, i + BATCH), importId ?? 0, new Set(Object.keys(map)));
        report.inserted += r.inserted; report.updated += r.updated;
      }
    });
  } catch (e) {
    await store.finishImport?.(importId, { status: 'failed', errors: [{ error: e.message }] });
    throw e;
  }
  try { report.factRows = await rebuildSnowflake(); }
  catch (e) { await store.finishImport?.(importId, { inserted: report.inserted, updated: report.updated, status: 'failed', errors: [{ error: 'snowflake rebuild: ' + e.message }] }); throw e; }
  await store.finishImport?.(importId, { inserted: report.inserted, updated: report.updated, status: 'ok' });
  report.importId = importId;
  return report;
  } finally { running = false; }
}

/** Rebuild the snowflake (dimensions + fact) from the staging table. Runs after every import. */
export async function rebuildSnowflake() {
  const r = await db.tx((tx) => tx.query('select rebuild_snowflake() as n'));
  return r.rows[0].n;
}

/** Fill an empty database with the bundled snapshot (so a fresh Supabase project shows data immediately). */
export async function seedFromBundled(bundledRaw, dayToISO) {
  const raw = bundledRaw();
  if (!raw.rows) throw Object.assign(new Error('There is no bundled snapshot in this install. Import a CSV instead.'), { status: 400 });
  const d = raw.dicts, c = raw.cols;
  const rows = [];
  for (let i = 0; i < raw.rows; i++) {
    const y = d.year[c.year[i]], m = c.month[i];
    rows.push({
      order_item_id: c.itemId[i], order_id: c.orderId[i], customer_id: c.customerId[i], order_date: dayToISO(c.day[i]),
      payment_type: d.payType[c.payType[i]], delivery_status: d.delStatus[c.delStatus[i]], order_status: d.ordStatus[c.ordStatus[i]], shipping_mode: d.shipMode[c.shipMode[i]],
      market: d.market[c.market[i]], order_region: d.region[c.region[i]], order_country: d.country[c.country[i]], customer_segment: d.segment[c.segment[i]],
      customer_state: d.custState[c.custState[i]], department_name: d.department[c.department[i]], category_name: d.category[c.category[i]], product_name: d.product[c.product[i]],
      days_shipping_real: c.daysReal[i], days_shipping_scheduled: c.daysSched[i], late_delivery_risk: c.late[i], quantity: c.qty[i],
      sales: c.sales[i], order_item_total: c.net[i], benefit_per_order: c.profit[i], discount_rate: c.discount[i],
      pred_late: c.pLate[i] < 0 ? null : c.pLate[i], pred_days: c.pDays[i] < 0 ? null : c.pDays[i], pred_benefit: c.pDays[i] < 0 ? null : c.pBen[i],
    });
  }
  if (running) throw Object.assign(new Error('Another import is running'), { status: 409 });
  running = true;
  const id = await store.recordImport({ userEmail: 'system', kind: 'seed', mode: 'replace', filename: 'bundled snapshot', rowsRead: rows.length, status: 'running' });
  let inserted = 0;
  try {
    await db.tx(async (tx) => {
      for (let i = 0; i < rows.length; i += BATCH) {
        inserted += (await upsertBatch(tx, rows.slice(i, i + BATCH), id ?? 0, null)).inserted;
        if ((i / BATCH) % 10 === 0) console.log(`[seed] ${Math.min(i + BATCH, rows.length)} / ${rows.length}`);
      }
    });
    console.log('[seed] building the snowflake schema...');
    await rebuildSnowflake();
    await store.finishImport?.(id, { inserted, status: 'ok' });
  } catch (e) {
    console.error('[seed] failed:', e.message);
    await store.finishImport?.(id, { status: 'failed', errors: [{ error: e.message }] });
    throw e;
  } finally { running = false; }
  return { inserted };
}

export async function history() { return store.listImports(15); }
export async function stats() {
  if (!db.enabled()) return { database: false };
  const r = (await db.query(`select count(*)::int rows, count(distinct order_id)::int orders, min(order_date)::text first_date, max(order_date)::text last_date, max(imported_at) last_import, count(pred_late)::int with_predictions from order_items`)).rows[0];
  const fact = (await db.query('select count(*)::int c from fact_order_items')).rows[0].c;
  return { database: true, ...r, fact_rows: fact };
}
