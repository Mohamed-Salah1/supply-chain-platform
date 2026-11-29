import * as db from '../db.js';
import { TABLE, where } from '../query.js';

// output column -> SQL expression (also the sort whitelist: nothing from the client is ever put in SQL text)
const COLS = {
  date: "to_char(order_date, 'YYYY-MM-DD')", orderId: 'order_id::float8', itemId: 'order_item_id::float8', customerId: 'customer_id::float8',
  product: 'product_name', category: 'category_name', department: 'department_name', market: 'market', region: 'order_region', country: 'order_country',
  segment: 'customer_segment', shipMode: 'shipping_mode', delStatus: 'delivery_status', ordStatus: 'order_status', payType: 'payment_type',
  daysSched: 'days_shipping_scheduled', daysReal: 'days_shipping_real', delay: '(days_shipping_real - days_shipping_scheduled)', qty: 'quantity',
  sales: 'sales', net: 'order_item_total', profit: 'benefit_per_order', discount: 'discount_rate', predLate: 'pred_late',
};
const SORT = { ...COLS, date: 'order_date' };
export const RECORD_COLUMNS = Object.keys(COLS);
const SELECT = RECORD_COLUMNS.map((k) => `${COLS[k]} as "${k}"`).join(', ');

function searchSql(q, params) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return '';
  params.push(`%${s.replace(/[\\%_]/g, '\\$&')}%`);
  const p = `$${params.length}`;
  return ` and (order_id::text like ${p} or customer_id::text like ${p} or lower(product_name) like ${p} or lower(category_name) like ${p} or lower(order_country) like ${p})`;
}

export async function records(sel, { page = 1, size = 25, sort = 'date', dir = 'desc', q = '' }) {
  const params = [];
  const w = where(sel, params) + searchSql(q, params);
  const key = SORT[sort] ? sort : 'date';
  const order = `${SORT[key]} ${dir === 'asc' ? 'asc' : 'desc'}, order_item_id ${dir === 'asc' ? 'asc' : 'desc'}`;
  const sz = Math.min(100, Math.max(5, Number(size) || 25));
  const pg = Math.max(1, Number(page) || 1);
  const [{ rows }, { rows: [t] }] = await Promise.all([
    db.query(`select ${SELECT} from ${TABLE} where ${w} order by ${order} limit ${sz} offset ${(pg - 1) * sz}`, params),
    db.query(`select count(*)::int c from ${TABLE} where ${w}`, params),
  ]);
  return { total: t.c, page: pg, size: sz, rows };
}

const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** Streams the selection as CSV in keyset-paginated chunks (flat memory, no cursor needed). */
export async function* csvLines(sel, q) {
  yield RECORD_COLUMNS.join(',') + '\n';
  let last = -1;
  for (;;) {
    const params = [];
    const w = where(sel, params) + searchSql(q, params);
    params.push(last);
    const { rows } = await db.query(`select ${SELECT}, order_item_id::float8 as _id from ${TABLE} where ${w} and order_item_id > $${params.length} order by order_item_id limit 5000`, params);
    if (!rows.length) return;
    for (const r of rows) yield RECORD_COLUMNS.map((k) => esc(r[k])).join(',') + '\n';
    last = rows[rows.length - 1]._id;
    if (rows.length < 5000) return;
  }
}
