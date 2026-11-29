import * as db from '../db.js';
import { TABLE, COL, where } from '../query.js';

export const round = (x, d = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : 0);
const div = (a, b) => (b ? a / b : 0);
const num = (x) => Number(x) || 0;

// Every measure the dashboards need, computed in one pass per GROUP BY.
const MEASURES = `count(*)::int items, sum(sales)::float8 sales, sum(order_item_total)::float8 net, sum(benefit_per_order)::float8 profit, sum(quantity)::float8 qty,
  (count(*) filter (where delivery_status <> 'SHIPPING CANCELED'))::int late_base,
  (sum(late_delivery_risk) filter (where delivery_status <> 'SHIPPING CANCELED'))::float8 late,
  (count(*) filter (where order_status = 'CANCELED'))::int cancel, (count(*) filter (where order_status = 'SUSPECTED_FRAUD'))::int fraud,
  sum(days_shipping_real)::float8 real, sum(days_shipping_scheduled)::float8 sched, sum(discount_rate)::float8 disc,
  (count(*) filter (where benefit_per_order < 0))::int loss, (sum(benefit_per_order) filter (where benefit_per_order < 0))::float8 loss_amt`;

/**
 * GROUP BY `keys` (SQL expressions) over the selection. Returns raw rows: k0, k1, ... plus the measures.
 * opts.orders / opts.customers => also count DISTINCT order ids / customer ids per group.
 * opts.extra => extra select expressions (e.g. "min(category_name) as category").
 */
export async function groupAgg(sel, keys, opts = {}) {
  const params = [];
  const w = where(sel, params);
  const cols = [
    ...keys.map((k, i) => `${k} as k${i}`), MEASURES,
    ...(opts.orders ? ['count(distinct order_id)::int orders'] : []),
    ...(opts.customers ? ['count(distinct customer_id)::int customers'] : []),
    ...(opts.extra || []),
  ];
  const sql = `select ${cols.join(', ')} from ${TABLE} where ${w}${keys.length ? ` group by ${keys.map((_, i) => i + 1).join(', ')}` : ''}`;
  return (await db.query(sql, params)).rows;
}

/** Turn one aggregated row into a metric object (same shape the client already consumes). */
export function metrics(r) {
  const items = num(r.items), net = num(r.net), profit = num(r.profit);
  const m = {
    items,
    sales: round(num(r.sales)), net: round(net), profit: round(profit), cost: round(net - profit),
    margin: round(div(profit, net), 4), qty: num(r.qty),
    lateRate: round(div(num(r.late), num(r.late_base)), 4), cancelRate: round(div(num(r.cancel), items), 4), fraudRate: round(div(num(r.fraud), items), 4),
    avgReal: round(div(num(r.real), items)), avgSched: round(div(num(r.sched), items)), avgDelay: round(div(num(r.real) - num(r.sched), items)),
    avgDiscount: round(div(num(r.disc), items), 4), lossItems: num(r.loss), lossAmt: round(num(r.loss_amt)), lossShare: round(div(num(r.loss), items), 4),
  };
  if (r.orders !== undefined) { m.orders = r.orders; m.aov = round(div(net, r.orders)); }
  if (r.customers !== undefined) { m.customers = r.customers; m.salesPerCustomer = round(div(net, r.customers)); }
  return m;
}

const byLabel = (a, b) => String(a.k0).localeCompare(String(b.k0));
/** All groups of a dimension that have rows, as labelled metric objects (alphabetical, like the old dictionary order). */
export async function byDict(sel, dim, opts = {}) {
  const rows = await groupAgg(sel, [COL[dim]], opts);
  rows.sort(dim === 'year' ? (a, b) => a.k0 - b.k0 : byLabel);
  return rows.map((r) => ({ name: String(r.k0), ...metrics(r), ...(opts.extra ? Object.fromEntries(opts.extra.map((e) => [e.split(' as ')[1], r[e.split(' as ')[1]]])) : {}) }));
}
export const total = async (sel, opts = { orders: true, customers: true }) => metrics((await groupAgg(sel, [], opts))[0]);
export const sortBy = (arr, key, dir = -1) => arr.sort((a, b) => dir * (a[key] - b[key]));
export const monthLabel = (ym) => `${Math.floor(ym / 12)}-${String((ym % 12) + 1).padStart(2, '0')}`;
export const timeline = async (sel, opts = {}) => {
  const rows = await groupAgg(sel, ['ym'], opts);
  const by = new Map(rows.map((r) => [Number(r.k0), r]));
  if (!rows.length) return [];
  const keys = [...by.keys()];
  const first = Math.min(...keys), last = Math.max(...keys);
  const out = [];
  // continuous axis: months without orders are kept (zero volume, null rates) so charts show real gaps instead of joining across them
  for (let k = first; k <= last; k++) {
    if (by.has(k)) out.push({ ym: monthLabel(k), ...metrics(by.get(k)) });
    else out.push({ ym: monthLabel(k), items: 0, sales: 0, net: 0, profit: 0, cost: 0, orders: 0, qty: 0, margin: null, lateRate: null, cancelRate: null, fraudRate: null, avgReal: null, avgSched: null, avgDelay: null });
  }
  return out;
};
