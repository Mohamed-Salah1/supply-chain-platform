import { D, CODE } from '../dataset.js';

export const round = (x, d = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : 0);
const div = (a, b) => (b ? a / b : 0);

/**
 * Group the selected rows by a key (typed-array column or function) and accumulate every measure we need.
 * opts.orders / opts.customers => also count DISTINCT order ids / customer ids per group.
 */
export function groupAgg(idx, key, size, opts = {}) {
  const c = D.c;
  const z = () => new Float64Array(size);
  const A = { items: z(), sales: z(), net: z(), profit: z(), qty: z(), late: z(), lateBase: z(), cancel: z(), fraud: z(), real: z(), sched: z(), disc: z(), loss: z(), lossAmt: z() };
  const O = opts.orders ? Array.from({ length: size }, () => new Set()) : null;
  const C = opts.customers ? Array.from({ length: size }, () => new Set()) : null;
  const isFn = typeof key === 'function';
  for (let j = 0; j < idx.length; j++) {
    const i = idx[j];
    const k = isFn ? key(i) : key[i];
    if (k < 0 || k >= size) continue;
    A.items[k]++; A.sales[k] += c.sales[i]; A.net[k] += c.net[i]; A.qty[k] += c.qty[i];
    const p = c.profit[i]; A.profit[k] += p; if (p < 0) { A.loss[k]++; A.lossAmt[k] += p; }
    if (c.delStatus[i] !== CODE.delCanceled) { A.lateBase[k]++; A.late[k] += c.late[i]; }
    if (c.ordStatus[i] === CODE.ordCanceled) A.cancel[k]++;
    if (c.ordStatus[i] === CODE.ordFraud) A.fraud[k]++;
    A.real[k] += c.daysReal[i]; A.sched[k] += c.daysSched[i]; A.disc[k] += c.discount[i];
    if (O) O[k].add(c.orderId[i]);
    if (C) C[k].add(c.customerId[i]);
  }
  return { A, O, C, size };
}

/** Turn accumulator slot k into a metric object. */
export function metrics(g, k) {
  const { A, O, C } = g;
  const items = A.items[k];
  const orders = O ? O[k].size : undefined;
  const customers = C ? C[k].size : undefined;
  const m = {
    items,
    sales: round(A.sales[k]), net: round(A.net[k]), profit: round(A.profit[k]), cost: round(A.net[k] - A.profit[k]),
    margin: round(div(A.profit[k], A.net[k]), 4), qty: A.qty[k],
    lateRate: round(div(A.late[k], A.lateBase[k]), 4), cancelRate: round(div(A.cancel[k], items), 4), fraudRate: round(div(A.fraud[k], items), 4),
    avgReal: round(div(A.real[k], items)), avgSched: round(div(A.sched[k], items)), avgDelay: round(div(A.real[k] - A.sched[k], items)),
    avgDiscount: round(div(A.disc[k], items), 4), lossItems: A.loss[k], lossAmt: round(A.lossAmt[k]), lossShare: round(div(A.loss[k], items), 4),
  };
  if (orders !== undefined) { m.orders = orders; m.aov = round(div(A.net[k], orders)); }
  if (customers !== undefined) { m.customers = customers; m.salesPerCustomer = round(div(A.net[k], customers)); }
  return m;
}

/** All groups of a dictionary dimension that have rows, as labelled metric objects. */
export function byDict(idx, dim, opts = {}) {
  const size = D.dicts[dim].length;
  const g = groupAgg(idx, D.c[dim], size, opts);
  const out = [];
  for (let k = 0; k < size; k++) if (g.A.items[k]) out.push({ name: String(D.dicts[dim][k]), ...metrics(g, k) });
  return out;
}
export const total = (idx, opts = { orders: true, customers: true }) => {
  const g = groupAgg(idx, D.c.zero, 1, opts);
  return metrics(g, 0);
};
export const sortBy = (arr, key, dir = -1) => arr.sort((a, b) => dir * (a[key] - b[key]));
export const monthLabel = (ym) => `${D.baseYear + Math.floor(ym / 12)}-${String((ym % 12) + 1).padStart(2, '0')}`;
export const timeline = (idx, opts = {}) => {
  const SZ = D.years * 12;
  const g = groupAgg(idx, D.c.ym, SZ, opts);
  let first = -1, last = -1;
  for (let k = 0; k < SZ; k++) if (g.A.items[k]) { if (first < 0) first = k; last = k; }
  const out = [];
  // continuous axis: months without orders are kept (zero volume, null rates) so charts show real gaps instead of joining across them
  for (let k = first; k >= 0 && k <= last; k++) {
    if (g.A.items[k]) out.push({ ym: monthLabel(k), ...metrics(g, k) });
    else out.push({ ym: monthLabel(k), items: 0, sales: 0, net: 0, profit: 0, cost: 0, orders: 0, qty: 0, margin: null, lateRate: null, cancelRate: null, fraudRate: null, avgReal: null, avgSched: null, avgDelay: null });
  }
  return out;
};
