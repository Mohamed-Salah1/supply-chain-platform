import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { api } from './api.js';
import { useAuth } from './auth.jsx';

// Results are kept for a few minutes per user + page + filters, so moving between pages (or back to one you just left) is instant.
const cache = new Map();
const TTL = 5 * 60 * 1000;
const cacheKey = (uid, page, filters) => `${uid}|${page}|${JSON.stringify(filters)}`;
const fresh = (k) => { const h = cache.get(k); return h && h.exp > Date.now() ? h.val : null; };
function loadPage(uid, page, filters, signal) {
  const k = cacheKey(uid, page, filters);
  const hit = fresh(k);
  if (hit) return Promise.resolve(hit);
  return api(`/analytics/${page}`, { method: 'POST', body: { filters }, signal }).then((r) => { cache.set(k, { exp: Date.now() + TTL, val: r }); return r; });
}
export const clearAnalyticsCache = () => cache.clear();

export const FILTER_ORDER = ['year', 'market', 'category', 'shipMode', 'quarter', 'month', 'region', 'country', 'department', 'product', 'segment', 'delStatus', 'ordStatus', 'payType'];
export const PRIMARY = ['year', 'market', 'category', 'shipMode'];
const Ctx = createContext(null);

export function FiltersProvider({ children }) {
  const { user } = useAuth();
  const [filters, setFilters] = useState({});
  const [options, setOptions] = useState({});
  const timer = useRef();
  const key = JSON.stringify(filters);
  useEffect(() => {
    if (!user) return undefined;
    clearTimeout(timer.current);
    const ac = new AbortController();
    timer.current = setTimeout(() => {
      api('/meta/options', { method: 'POST', body: { filters }, signal: ac.signal }).then((r) => setOptions(r.options)).catch(() => {});
    }, 120);
    return () => { clearTimeout(timer.current); ac.abort(); };
  }, [key, user]);
  useEffect(() => { if (!user) { setFilters({}); cache.clear(); } }, [user]);
  // after sign-in, warm the other dashboards in the background (one at a time) so the first click on each is instant
  useEffect(() => {
    if (!user) return undefined;
    const ac = new AbortController();
    (async () => {
      await new Promise((r) => setTimeout(r, 1500));
      for (const p of (user.pages || []).filter((x) => x !== 'records')) {
        if (ac.signal.aborted) return;
        try { await loadPage(user.id, p, {}, ac.signal); } catch { /* ignore: the page will load it when opened */ }
      }
    })();
    return () => ac.abort();
  }, [user]);
  const set = useCallback((dim, values) => setFilters((f) => { const n = { ...f }; if (values.length) n[dim] = values; else delete n[dim]; return n; }), []);
  const toggle = useCallback((dim, value) => setFilters((f) => {
    const cur = f[dim] || []; const has = cur.some((x) => String(x) === String(value));
    const next = has ? cur.filter((x) => String(x) !== String(value)) : [...cur, value];
    const n = { ...f }; if (next.length) n[dim] = next; else delete n[dim]; return n;
  }), []);
  const reset = useCallback(() => setFilters({}), []);
  const value = useMemo(() => ({ filters, options, set, toggle, reset, active: Object.values(filters).reduce((s, v) => s + v.length, 0) }), [filters, options, set, toggle, reset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useFilters = () => useContext(Ctx);

/** Fetch one analytics page for the current filters (RLS is applied by the server). Keeps the previous data while refreshing. */
export function useAnalytics(page) {
  const { filters } = useFilters();
  const { user } = useAuth();
  const uid = user?.id;
  const key = JSON.stringify(filters);
  const [s, setS] = useState(() => { const h = fresh(cacheKey(uid, page, filters)); return h ? { loading: false, data: h.data, rows: h.rows } : { loading: true }; });
  useEffect(() => {
    const hit = fresh(cacheKey(uid, page, filters));
    if (hit) { setS({ loading: false, data: hit.data, rows: hit.rows }); return undefined; }
    const ac = new AbortController();
    setS((p) => ({ ...p, loading: true, error: null }));
    loadPage(uid, page, filters, ac.signal)
      .then((r) => setS({ loading: false, data: r.data, rows: r.rows }))
      .catch((e) => { if (e.name !== 'AbortError') setS((p) => ({ ...p, loading: false, error: e.message })); });
    return () => ac.abort();
  }, [uid, page, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return s;
}
