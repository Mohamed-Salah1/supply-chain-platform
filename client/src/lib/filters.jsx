import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { api } from './api.js';
import { useAuth } from './auth.jsx';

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
  useEffect(() => { if (!user) setFilters({}); }, [user]);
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
  const [s, setS] = useState({ loading: true });
  const key = JSON.stringify(filters);
  useEffect(() => {
    const ac = new AbortController();
    setS((p) => ({ ...p, loading: true, error: null }));
    api(`/analytics/${page}`, { method: 'POST', body: { filters }, signal: ac.signal })
      .then((r) => setS({ loading: false, data: r.data, rows: r.rows }))
      .catch((e) => { if (e.name !== 'AbortError') setS((p) => ({ ...p, loading: false, error: e.message })); });
    return () => ac.abort();
  }, [page, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return s;
}
