import { useEffect, useState } from 'react';
export function useTheme() {
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('sc_theme') || 'auto'; } catch { return 'auto'; } });
  useEffect(() => {
    const r = document.documentElement;
    if (theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', theme);
    try { localStorage.setItem('sc_theme', theme); } catch { /* ignore */ }
  }, [theme]);
  const cycle = () => setTheme((t) => (t === 'auto' ? 'light' : t === 'light' ? 'dark' : 'auto'));
  return { theme, cycle };
}
