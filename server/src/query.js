/**
 * Query layer + Row-Level Security (SQL version).
 *
 * Every analytic request builds a selection from (scope, filters):
 *   - `scope`   = the RLS rules stored on the user (ALWAYS read server-side from the store, never from the client)
 *   - `filters` = the slicers the user picked in the UI
 * A row is visible only if it satisfies the scope AND the filters. Within one dimension values are OR-ed (= ANY),
 * across dimensions they are AND-ed. An empty scope dimension means "no restriction".
 * The selection becomes a parameterised WHERE clause over mv_order_items - values are never concatenated into SQL.
 */
import * as db from './db.js';
import { D } from './dataset.js';

export const TABLE = 'mv_order_items';
// scope key -> dimension
export const SCOPE_DIMS = {
  markets: 'market', regions: 'region', countries: 'country', departments: 'department',
  categories: 'category', segments: 'segment', shipModes: 'shipMode', years: 'year',
};
// every dimension the UI can filter on (filter key == dimension name)
export const FILTER_DIMS = ['year', 'quarter', 'month', 'market', 'region', 'country', 'department', 'category', 'product',
  'segment', 'shipMode', 'delStatus', 'ordStatus', 'payType'];
// dimension -> column of mv_order_items
export const COL = {
  year: 'yr', quarter: 'qtr', month: 'mo', market: 'market', region: 'order_region', country: 'order_country', department: 'department_name',
  category: 'category_name', product: 'product_name', segment: 'customer_segment', shipMode: 'shipping_mode', delStatus: 'delivery_status',
  ordStatus: 'order_status', payType: 'payment_type', custState: 'customer_state',
};
const NUMERIC = new Set(['year', 'quarter', 'month']);

/** A selection is just the two rule sets; it is turned into SQL by where(). */
export const select = (scope, filters) => ({ scope: scope || {}, filters: filters || {} });

/** Append the WHERE conditions for `sel` to `params` and return the SQL text. `skip` leaves one filter dimension out (faceted counts). */
export function where(sel, params, skip = null) {
  const scopeByDim = {};
  for (const [k, dim] of Object.entries(SCOPE_DIMS)) if (sel.scope[k]?.length) scopeByDim[dim] = sel.scope[k];
  const conds = [];
  const push = (dim, vals) => {
    const num = NUMERIC.has(dim);
    params.push(num ? vals.map(Number).filter(Number.isFinite) : vals.map(String));
    conds.push(`${COL[dim]} = any($${params.length}::${num ? 'int' : 'text'}[])`);
  };
  for (const dim of Object.keys(COL)) {
    if (scopeByDim[dim]) push(dim, scopeByDim[dim]);
    const fv = dim === skip ? null : sel.filters[dim];
    if (Array.isArray(fv) && fv.length) push(dim, fv);
  }
  return conds.length ? conds.join(' and ') : 'true';
}

const cmp = (dim) => (NUMERIC.has(dim) ? (a, b) => a.value - b.value : (a, b) => String(a.value).localeCompare(String(b.value)));

/** Faceted option lists (value + row count) for every filter dimension, limited to the user's scope. One round trip. */
export async function facets(scope, filters) {
  const sel = select(scope, filters), params = [];
  const parts = FILTER_DIMS.map((dim) => {
    const w = where(sel, params, dim);
    return `select '${dim}' d, ${COL[dim]}::text v, count(*)::int c from ${TABLE} where ${w} group by ${COL[dim]}`;
  });
  const rows = (await db.query(parts.join(' union all '), params)).rows;
  const result = Object.fromEntries(FILTER_DIMS.map((d) => [d, []]));
  for (const r of rows) result[r.d].push({ value: NUMERIC.has(r.d) ? Number(r.v) : r.v, count: r.c });
  for (const d of FILTER_DIMS) result[d].sort(cmp(d));
  return result;
}

export function sanitizeFilters(f) {
  const out = {};
  if (!f || typeof f !== 'object') return out;
  for (const dim of FILTER_DIMS) {
    const v = f[dim];
    if (Array.isArray(v) && v.length) out[dim] = v.slice(0, 300).map((x) => (typeof x === 'number' ? x : String(x).slice(0, 120)));
  }
  return out;
}

export function sanitizeScope(s) {
  const out = {};
  for (const [k, dim] of Object.entries(SCOPE_DIMS)) {
    const arr = Array.isArray(s?.[k]) ? s[k] : [];
    const clean = arr.filter((v) => (D.dicts[dim] || []).some((x) => String(x) === String(v)));
    out[k] = dim === 'year' ? clean.map(Number) : clean.map(String);
  }
  return out;
}

export function scopeIsEmpty(scope) { return !Object.values(scope || {}).some((a) => a?.length); }

export async function countRows(sel) {
  const params = [];
  return (await db.query(`select count(*)::int c from ${TABLE} where ${where(sel, params)}`, params)).rows[0].c;
}
