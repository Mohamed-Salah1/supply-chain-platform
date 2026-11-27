import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { useT } from '../i18n/index.jsx';
import { useTheme } from '../lib/theme.js';
import { api } from '../lib/api.js';
import FilterBar from './FilterBar.jsx';
import Icon from './Icon.jsx';
import { RowsContext } from '../lib/rows.js';

const NAV = ['overview', 'sales', 'shipping', 'customers', 'predictive', 'records'];

function PasswordModal({ onClose }) {
  const { t } = useT();
  const [f, setF] = useState({ current: '', next: '' }); const [err, setErr] = useState(''); const [ok, setOk] = useState(false);
  const submit = async (e) => { e.preventDefault(); setErr(''); try { await api('/auth/password', { method: 'POST', body: f }); setOk(true); setTimeout(onClose, 1200); } catch (x) { setErr(x.message); } };
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit} role="dialog" aria-modal="true" aria-label={t('common.password')}>
        <h3>{t('common.password')}</h3>
        <div className="field"><label>{t('common.current')}</label><input className="input" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required /></div>
        <div className="field"><label>{t('common.new')}</label><input className="input" type="password" autoComplete="new-password" minLength={8} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required /></div>
        {err && <div className="err">{err}</div>}{ok && <div className="tag good">{t('common.pwChanged')}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}><button type="button" className="btn" onClick={onClose}>{t('common.cancel')}</button><button className="btn primary">{t('common.save')}</button></div>
      </form>
    </div>
  );
}

export default function Layout() {
  const { user, coverage, logout, isAdmin } = useAuth();
  const { t, toggle, lang } = useT();
  const { theme, cycle } = useTheme();
  const loc = useLocation(); const nav = useNavigate();
  const [open, setOpen] = useState(false); const [menu, setMenu] = useState(false); const [pw, setPw] = useState(false);
  const [matching, setMatching] = useState(null);
  const menuRef = useRef();
  const seg = loc.pathname.split('/')[2] || 'overview';
  const isAdminPage = seg === 'admin';
  useEffect(() => { setOpen(false); setMatching(null); api('/audit/view', { method: 'POST', body: { page: seg } }).catch(() => {}); }, [seg]);
  useEffect(() => { const h = (e) => { if (!menuRef.current?.contains(e.target)) setMenu(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  const pages = NAV.filter((p) => user.pages.includes(p));
  const pct = coverage ? Math.round(coverage.pct * 1000) / 10 : 100;
  return (
    <div className="shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <Link to="/" className="brand"><span className="brand-mark"><Icon name="truck" size={20} /></span><span><b>Supply Chain<br />Analytics</b></span></Link>
        <nav className="nav" aria-label="Main">
          <div className="sep">{t('nav.analytics')}</div>
          {pages.map((p) => <NavLink key={p} to={`/app/${p}`}><Icon name={p} />{t('nav.' + p)}</NavLink>)}
          {isAdmin && <><div className="sep">{t('nav.system')}</div><NavLink to="/app/admin"><Icon name="admin" />{t('nav.admin')}</NavLink></>}
        </nav>
        <div className="side-foot">DataCo 2015–2018<br />DEPI Team 5</div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button className="icon-btn burger" onClick={() => setOpen(!open)} aria-label="Menu"><Icon name="menu" /></button>
          <h1>{t('nav.' + seg)}</h1>
          <div className="scope-chip" title={coverage?.summary}><Icon name="lock" size={14} /><span>{t('scope.label')}: {coverage?.summary === 'All data' ? t('scope.all') : coverage?.summary}</span>{coverage && coverage.pct < 1 && <b>{t('scope.rows', { pct })}</b>}</div>
          <button className="icon-btn" onClick={toggle} title={t('common.lang')} aria-label={t('common.lang')} style={{ width: 'auto', padding: '0 10px', fontWeight: 600 }}>{t('common.lang')}</button>
          <button className="icon-btn" onClick={cycle} title={`${t('common.theme')}: ${theme}`} aria-label={t('common.theme')}><Icon name={theme === 'dark' ? 'moon' : theme === 'light' ? 'sun' : 'globe'} /></button>
          <div style={{ position: 'relative' }} ref={menuRef}>
            <button className="user-btn" onClick={() => setMenu(!menu)} aria-expanded={menu}><span className="avatar">{user.name[0]}</span><span>{user.name.split(' ')[0]}</span></button>
            {menu && <div className="menu"><div className="menu-info"><b>{user.name}</b><br />{user.email}<br /><span className="tag" style={{ marginTop: 6 }}>{user.role}</span></div>
              <button onClick={() => { setMenu(false); setPw(true); }}>{t('common.password')}</button>
              <button onClick={async () => { await logout(); nav('/login'); }}>{t('common.signout')}</button></div>}
          </div>
        </header>
        {!isAdminPage && <FilterBar matching={matching} />}
        <main className="content" key={lang}><RowsContext.Provider value={setMatching}><Outlet /></RowsContext.Provider></main>
      </div>
      {pw && <PasswordModal onClose={() => setPw(false)} />}
    </div>
  );
}
