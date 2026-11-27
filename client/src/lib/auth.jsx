import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, coverage: null, dataset: null });
  const refresh = useCallback(async () => {
    try { const r = await api('/auth/me'); setState({ loading: false, user: r.user, coverage: r.coverage, dataset: r.dataset }); }
    catch { setState({ loading: false, user: null, coverage: null, dataset: null }); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { const h = () => setState((s) => ({ ...s, user: null })); window.addEventListener('sc:unauthorized', h); return () => window.removeEventListener('sc:unauthorized', h); }, []);
  const login = async (email, password) => { await api('/auth/login', { method: 'POST', body: { email, password } }); await refresh(); };
  const logout = async () => { try { await api('/auth/logout', { method: 'POST' }); } catch { /* already signed out */ } setState({ loading: false, user: null, coverage: null, dataset: null }); };
  const can = (page) => !!state.user?.pages?.includes(page);
  return <Ctx.Provider value={{ ...state, login, logout, refresh, can, isAdmin: state.user?.role === 'admin' }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
