/**
 * Query engine + Row-Level Security.
 *
 * Every analytic request goes through select(scope, filters):
 *   - `scope`   = the RLS rules stored on the user (ALWAYS read server-side from the store, never from the client)
 *   - `filters` = the slicers the user picked in the UI
 * A row is visible only if it satisfies the scope AND the filters. Within one dimension values are OR-ed,
 * across dimensions they are AND-ed. An empty scope dimension means "no restriction".
 */
import { D } from './dataset.js';

// scope key -> dimension
export const SCOPE_DIMS = {
  markets: 'market', regions: 'region', countries: 'country', departments: 'department',
  categories: 'category', segments: 'segment', shipModes: 'shipMode', years: 'year',
};
// every dimension the UI can filter on (filter key == dimension name)
export const FILTER_DIMS = ['year', 'quarter', 'month', 'market', 'region', 'country', 'department', 'category', 'product',
  'segment', 'shipMode', 'delStatus', 'ordStatus', 'payType'];

const quarterOfMonth = (m) => Math.floor((m - 1) / 3) + 1;

function codesFor(dim, values) {
  const out = [];
  for (const v of values || []) {
    const i = D.dicts[dim].findIndex((x) => String(x) === String(v));
    if (i >= 0) out.push(i);
  }
  return out;
}

/** Build allowed-lookup tables. `skip` leaves one dimension unfiltered (used for faceted counts). */
function buildChecks(scope = {}, filters = {}, skip = null) {
  const scopeByDim = {};
  for (const [k, dim] of Object.entries(SCOPE_DIMS)) if (scope[k]?.length) scopeByDim[dim] = scope[k];
  const checks = [];
  const dictDims = ['year', 'market', 'region', 'country', 'department', 'category', 'product', 'segment', 'shipMode', 'delStatus', 'ordStatus', 'payType'];
  for (const dim of dictDims) {
    const sv = scopeByDim[dim];
    const fv = dim === skip ? null : filters[dim];
    const hasF = Array.isArray(fv) && fv.length > 0;
    if (!sv && !hasF) continue;
    const size = D.dicts[dim].length;
    const t = new Uint8Array(size);
    if (sv) for (const i of codesFor(dim, sv)) t[i] = 1; else t.fill(1);
    if (hasF) {
      const f = new Uint8Array(size);
      for (const i of codesFor(dim, fv)) f[i] = 1;
      for (let i = 0; i < size; i++) t[i] &= f[i];
    }
    checks.push({ col: D.c[dim], t, dim });
  }
  // month / quarter (raw month column, 1..12)
  const mf = skip === 'month' ? [] : (filters.month || []).map(Number);
  const qf = skip === 'quarter' ? [] : (filters.quarter || []).map(Number);
  if (mf.length || qf.length) {
    const t = new Uint8Array(13);
    for (let m = 1; m <= 12; m++) t[m] = (!mf.length || mf.includes(m)) && (!qf.length || qf.includes(quarterOfMonth(m))) ? 1 : 0;
    checks.push({ col: D.c.month, t, dim: 'month' });
  }
  return checks;
}

export function select(scope, filters, extra) {
  const checks = buildChecks(scope, filters);
  const n = D.n;
  const out = new Int32Array(n);
  let k = 0;
  const cl = checks.length;
  outer: for (let i = 0; i < n; i++) {
    for (let j = 0; j < cl; j++) if (!checks[j].t[checks[j].col[i]]) continue outer;
    if (extra && !extra(i)) continue;
    out[k++] = i;
  }
  return out.subarray(0, k);
}

/** Faceted option lists (value + row count) for every filter dimension, limited to the user's scope. */
export function facets(scope, filters) {
  const result = {};
  const n = D.n;
  for (const dim of FILTER_DIMS) {
    const checks = buildChecks(scope, filters, dim);
    const isMonthQ = dim === 'month' || dim === 'quarter';
    // for month/quarter facets, ignore both month & quarter filters on each other lightly: skip only own filter
    let cks = checks;
    if (dim === 'month' || dim === 'quarter') cks = buildChecks(scope, { ...filters, month: dim === 'month' ? [] : filters.month, quarter: dim === 'quarter' ? [] : filters.quarter });
    const counts = new Int32Array(isMonthQ ? 13 : D.dicts[dim].length);
    const col = D.c[dim === 'quarter' ? 'month' : dim];
    const cl = cks.length;
    outer: for (let i = 0; i < n; i++) {
      for (let j = 0; j < cl; j++) if (!cks[j].t[cks[j].col[i]]) continue outer;
      if (dim === 'quarter') counts[quarterOfMonth(col[i])]++; else counts[col[i]]++;
    }
    const list = [];
    if (dim === 'month') for (let m = 1; m <= 12; m++) { if (counts[m]) list.push({ value: m, count: counts[m] }); }
    else if (dim === 'quarter') for (let q = 1; q <= 4; q++) { if (counts[q]) list.push({ value: q, count: counts[q] }); }
    else D.dicts[dim].forEach((v, i) => { if (counts[i]) list.push({ value: v, count: counts[i] }); });
    result[dim] = list;
  }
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
    const clean = arr.filter((v) => D.dicts[dim].some((x) => String(x) === String(v)));
    out[k] = dim === 'year' ? clean.map(Number) : clean.map(String);
  }
  return out;
}

export function scopeIsEmpty(scope) { return !Object.values(scope || {}).some((a) => a?.length); }
