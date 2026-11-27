import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import core from './core.js';
import landing from './landing.js';
import admin from './admin.js';

const dicts = { en: { ...core.en, ...landing.en, ...admin.en }, ar: { ...core.ar, ...landing.ar, ...admin.ar } };
const Ctx = createContext(null);
const stored = () => { try { return localStorage.getItem('sc_lang'); } catch { return null; } };

export function LangProvider({ children }) {
  const [lang, setLang] = useState(stored() || (navigator.language?.startsWith('ar') ? 'ar' : 'en'));
  useEffect(() => {
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try { localStorage.setItem('sc_lang', lang); } catch { /* storage unavailable */ }
  }, [lang]);
  const t = useCallback((key, vars) => {
    let s = dicts[lang][key] ?? dicts.en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
    return s;
  }, [lang]);
  const value = useMemo(() => ({ lang, t, dir: lang === 'ar' ? 'rtl' : 'ltr', toggle: () => setLang((l) => (l === 'ar' ? 'en' : 'ar')) }), [lang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useT = () => useContext(Ctx);
