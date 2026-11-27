import { D, dayToISO } from '../dataset.js';

const COLS = {
  date: (i) => dayToISO(D.c.day[i]), orderId: (i) => D.c.orderId[i], itemId: (i) => D.c.itemId[i], customerId: (i) => D.c.customerId[i],
  product: (i) => D.dicts.product[D.c.product[i]], category: (i) => D.dicts.category[D.c.category[i]], department: (i) => D.dicts.department[D.c.department[i]],
  market: (i) => D.dicts.market[D.c.market[i]], region: (i) => D.dicts.region[D.c.region[i]], country: (i) => D.dicts.country[D.c.country[i]],
  segment: (i) => D.dicts.segment[D.c.segment[i]], shipMode: (i) => D.dicts.shipMode[D.c.shipMode[i]], delStatus: (i) => D.dicts.delStatus[D.c.delStatus[i]],
  ordStatus: (i) => D.dicts.ordStatus[D.c.ordStatus[i]], payType: (i) => D.dicts.payType[D.c.payType[i]],
  daysSched: (i) => D.c.daysSched[i], daysReal: (i) => D.c.daysReal[i], delay: (i) => D.c.daysReal[i] - D.c.daysSched[i], qty: (i) => D.c.qty[i],
  sales: (i) => D.c.sales[i], net: (i) => D.c.net[i], profit: (i) => D.c.profit[i], discount: (i) => D.c.discount[i],
  predLate: (i) => (D.c.pLate[i] < 0 ? null : D.c.pLate[i]),
};
export const RECORD_COLUMNS = Object.keys(COLS);
const row = (i) => { const r = {}; for (const k of RECORD_COLUMNS) r[k] = COLS[k](i); return r; };

function search(idx, q) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return idx;
  const out = [];
  for (let j = 0; j < idx.length; j++) {
    const i = idx[j];
    if (String(D.c.orderId[i]).includes(s) || String(D.c.customerId[i]).includes(s) || String(COLS.product(i)).toLowerCase().includes(s)
      || String(COLS.category(i)).toLowerCase().includes(s) || String(COLS.country(i)).toLowerCase().includes(s)) out.push(i);
  }
  return Int32Array.from(out);
}

export function records(idx, { page = 1, size = 25, sort = 'date', dir = 'desc', q = '' }) {
  const rows = search(idx, q);
  const key = COLS[sort] ? sort : 'date';
  const get = COLS[key]; const mul = dir === 'asc' ? 1 : -1;
  const arr = Array.from(rows);
  if (key === 'date') arr.sort((a, b) => mul * (D.c.day[a] - D.c.day[b] || D.c.itemId[a] - D.c.itemId[b]));
  else arr.sort((a, b) => { const x = get(a), y = get(b); return mul * (x < y ? -1 : x > y ? 1 : 0); });
  const sz = Math.min(100, Math.max(5, Number(size) || 25));
  const pg = Math.max(1, Number(page) || 1);
  return { total: arr.length, page: pg, size: sz, rows: arr.slice((pg - 1) * sz, pg * sz).map(row) };
}

const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function* csvLines(idx, q) {
  yield RECORD_COLUMNS.join(',') + '\n';
  const rows = search(idx, q);
  for (let j = 0; j < rows.length; j++) { const r = row(rows[j]); yield RECORD_COLUMNS.map((k) => esc(r[k])).join(',') + '\n'; }
}
