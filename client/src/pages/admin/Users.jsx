import { useEffect, useMemo, useState } from 'react';
import { useT } from '../../i18n/index.jsx';
import { useAuth } from '../../lib/auth.jsx';
import { api } from '../../lib/api.js';
import { Card, Loading, ErrorState } from '../../components/ui.jsx';
import MultiSelect from '../../components/MultiSelect.jsx';
import Icon from '../../components/Icon.jsx';
import { HBars, C } from '../../components/charts.jsx';
import { int, money, pct, titleCase } from '../../lib/format.js';
import { useAdminData } from './useAdmin.js';

const SCOPE_KEYS = ['markets', 'regions', 'countries', 'departments', 'categories', 'segments', 'shipModes', 'years'];
const blank = { name: '', email: '', title: '', role: 'viewer', password: '', active: true, canExport: false, pages: ['overview'], scope: {} };

function Preview({ scope, role, t }) {
  const [p, setP] = useState(null);
  const key = JSON.stringify(scope);
  useEffect(() => {
    if (role === 'admin') return undefined;
    setP(null); const h = setTimeout(() => api('/admin/preview-scope', { method: 'POST', body: { scope } }).then(setP).catch(() => {}), 250);
    return () => clearTimeout(h);
  }, [key, role]); // eslint-disable-line react-hooks/exhaustive-deps
  if (role === 'admin') return <aside className="ad-pv"><h4>{t('ad.pv.title')}</h4><div className="big">100%</div><p className="hint">{t('ad.rls.adminFull')}</p></aside>;
  return (
    <aside className="ad-pv" aria-live="polite"><h4>{t('ad.pv.title')}</h4>
      {!p ? <div className="spinner" style={{ margin: '16px auto' }} /> : (<>
        <div className="big">{pct(p.pct, 1)}</div><div className="hint">{int(p.rows)} {t('ad.pv.rows')} · {t('ad.pv.pct')}</div>
        <div className="ad-pbar" style={{ margin: '10px 0' }}><i style={{ width: `${p.pct * 100}%` }} /></div>
        {p.rows === 0 ? <div className="err">{t('ad.pv.empty')}</div> : (<>
          <dl><dt>{t('ad.pv.sales')}</dt><dd>{money(p.sales)}</dd><dt>{t('ad.pv.profit')}</dt><dd>{money(p.profit)}</dd><dt>{t('ad.pv.orders')}</dt><dd>{int(p.orders)}</dd><dt>{t('ad.pv.customers')}</dt><dd>{int(p.customers)}</dd></dl>
          <h4 style={{ margin: '14px 0 4px' }}>{t('ad.pv.byMarket')}</h4>
          <HBars data={p.byMarket} rowH={22} series={[{ key: 'sales', label: t('ad.pv.sales'), color: C[0], fmt: (v) => money(v, 1) }]} />
        </>)}
      </>)}
    </aside>
  );
}

function Editor({ initial, dims, pages, roles, selfId, onClose, onSaved }) {
  const { t } = useT();
  const [f, setF] = useState(initial); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const isNew = !initial.id; const isAdminRole = f.role === 'admin'; const isSelf = initial.id === selfId;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const togglePage = (p) => set('pages', f.pages.includes(p) ? f.pages.filter((x) => x !== p) : [...f.pages, p]);
  const save = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const body = { name: f.name, email: f.email, title: f.title, role: f.role, active: f.active, canExport: f.canExport, pages: f.pages, scope: isAdminRole ? {} : f.scope };
      if (f.password) body.password = f.password;
      await api(isNew ? '/admin/users' : `/admin/users/${f.id}`, { method: isNew ? 'POST' : 'PUT', body });
      onSaved();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal ad-modal" onSubmit={save} role="dialog" aria-modal="true">
        <header><h3 style={{ margin: 0 }}>{isNew ? t('ad.u.new') : t('ad.u.edit')}</h3><button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>×</button></header>
        <div className="ad-cols">
          <div>
            <h4>{t('ad.u.user')}</h4>
            <div className="field"><label>{t('ad.u.name')}</label><input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} required /></div>
            <div className="field"><label>{t('ad.u.email')}</label><input className="input" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} required /></div>
            <div className="field"><label>{t('ad.u.title')}</label><input className="input" value={f.title} onChange={(e) => set('title', e.target.value)} /></div>
            <div className="field"><label>{t('ad.u.role')}</label><select className="select" value={f.role} disabled={isSelf} onChange={(e) => set('role', e.target.value)}>{roles.map((r) => <option key={r} value={r}>{t('ad.role.' + r)}</option>)}</select></div>
            <div className="field"><label>{isNew ? t('ad.u.passwordNew') : t('ad.u.passwordReset')}</label><input className="input" type="password" autoComplete="new-password" minLength={8} required={isNew} value={f.password} onChange={(e) => set('password', e.target.value)} /></div>
            <label className="ad-sw"><span>{t('ad.u.active')}</span><input type="checkbox" className="check" style={{ accentColor: 'var(--accent)' }} checked={f.active} disabled={isSelf} onChange={(e) => set('active', e.target.checked)} /></label>
            <label className="ad-sw"><span>{t('ad.u.canExport')}</span><input type="checkbox" style={{ accentColor: 'var(--accent)' }} checked={isAdminRole || f.canExport} disabled={isAdminRole} onChange={(e) => set('canExport', e.target.checked)} /></label>
            <h4 style={{ marginTop: 16 }}>{t('ad.u.pagesAllowed')}</h4>
            <div className="ad-pages">{pages.map((p) => <label key={p} className="check"><input type="checkbox" checked={isAdminRole || f.pages.includes(p)} disabled={isAdminRole} onChange={() => togglePage(p)} />{t('nav.' + p)}</label>)}</div>
          </div>
          <div>
            <h4>{t('ad.rls.title')}</h4>
            <div className="ad-rls">{isAdminRole ? t('ad.rls.adminFull') : t('ad.rls.text')}</div>
            {!isAdminRole && <div className="ad-grid-sc">{SCOPE_KEYS.map((k) => (
              <MultiSelect key={k} label={t('ad.sc.' + k)} options={(dims[k] || []).map((v) => ({ value: v }))} value={f.scope[k] || []} format={(v) => (k === 'years' ? String(v) : titleCase(v))}
                onChange={(v) => set('scope', { ...f.scope, [k]: v })} />))}</div>}
          </div>
          <Preview scope={f.scope} role={f.role} t={t} />
        </div>
        {err && <div className="err" style={{ padding: '0 22px' }} role="alert">{err}</div>}
        <footer><button type="button" className="btn" onClick={onClose}>{t('common.cancel')}</button><button className="btn primary" disabled={busy}>{t('common.save')}</button></footer>
      </form>
    </div>
  );
}

export default function Users() {
  const { t, lang } = useT(); const { user } = useAuth();
  const list = useAdminData('/admin/users'); const cov = useAdminData('/admin/overview'); const dims = useAdminData('/admin/dimensions');
  const [edit, setEdit] = useState(null); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const pctOf = useMemo(() => Object.fromEntries((cov.data?.matrix || []).map((m) => [m.id, m.pct])), [cov.data]);
  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 2500); };
  if (list.error) return <ErrorState message={list.error} />;
  if (!list.data || !dims.data) return <Loading />;
  const del = async (u) => {
    if (!window.confirm(t('ad.u.confirmDelete', { name: u.name }))) return;
    try { await api(`/admin/users/${u.id}`, { method: 'DELETE' }); flash(t('ad.u.deleted')); list.reload(); cov.reload(); } catch (x) { setErr(x.message); }
  };
  const toggleActive = async (u) => { try { await api(`/admin/users/${u.id}`, { method: 'PUT', body: { active: !u.active } }); list.reload(); } catch (x) { setErr(x.message); } };
  const rel = (ts) => (ts ? new Date(ts).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium' }) : t('ad.u.never'));
  return (
    <Card actions={<button className="btn gold" onClick={() => setEdit({ ...blank })}>+ {t('ad.u.new')}</button>} title={t('ad.tab.users')} note={t('ad.rls.text')}>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th>{t('ad.u.user')}</th><th>{t('ad.u.role')}</th><th>{t('ad.u.scope')}</th><th>{t('ad.u.visible')}</th><th>{t('ad.u.pages')}</th><th>{t('ad.u.export')}</th><th>{t('ad.u.status')}</th><th>{t('ad.u.last')}</th><th>{t('ad.u.actions')}</th></tr></thead>
        <tbody>{list.data.users.map((u) => (
          <tr key={u.id}>
            <td><div className="ad-user"><span className="avatar">{u.name[0]}</span><span><b>{u.name}</b> {u.id === user.id && <span className="hint">{t('ad.u.you')}</span>}<small>{u.email}</small></span></div></td>
            <td><span className={`tag ${u.role === 'admin' ? 'gold' : ''}`}>{t('ad.role.' + u.role)}</span></td>
            <td className="ad-scope">{u.scopeSummary === 'All data' ? t('ad.full') : u.scopeSummary.split(' · ').map(titleCase).join(' · ')}</td>
            <td><div className="bar-cell"><div className="ad-pbar"><i style={{ width: `${(u.role === 'admin' ? 1 : pctOf[u.id] ?? 0) * 100}%` }} /></div><span className="num">{pct(u.role === 'admin' ? 1 : pctOf[u.id] ?? 0, 0)}</span></div></td>
            <td className="num">{u.pages.length}/6</td>
            <td>{u.canExport ? '✓' : '—'}</td>
            <td><button className={`tag ${u.active ? 'good' : 'muted'}`} style={{ border: 0, cursor: 'pointer' }} onClick={() => toggleActive(u)} disabled={u.id === user.id}>{u.active ? t('ad.on') : t('ad.off')}</button></td>
            <td>{rel(u.lastLogin)}</td>
            <td style={{ display: 'flex', gap: 6 }}><button className="btn sm" onClick={() => setEdit({ ...u, password: '' })}>{t('common.edit')}</button><button className="btn sm danger" disabled={u.id === user.id} onClick={() => del(u)}>{t('common.delete')}</button></td>
          </tr>))}</tbody></table></div>
      {edit && <Editor initial={edit} dims={dims.data} pages={list.data.pages} roles={list.data.roles} selfId={user.id} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); flash(t('ad.u.saved')); list.reload(); cov.reload(); }} />}
      {msg && <div className="toast" role="status">{msg}</div>}
    </Card>
  );
}
