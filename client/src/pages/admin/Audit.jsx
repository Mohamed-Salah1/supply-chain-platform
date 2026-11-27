import { useEffect, useState } from 'react';
import { useT } from '../../i18n/index.jsx';
import { Card, Loading } from '../../components/ui.jsx';
import { api } from '../../lib/api.js';

export function describe(e, t) {
  const d = e.detail || {};
  const v = { email: e.email || d.email || '', page: d.page ? t('nav.' + d.page) : '', rows: d.rows, target: d.target, role: d.role, what: d.page || d.action || d.path || '' };
  return t('ad.ev.' + e.type, v);
}
const tone = { login_failed: 'bad', access_denied: 'bad', export: 'gold', user_delete: 'bad', user_create: 'good', user_update: 'gold', password_reset: 'gold' };

export default function Audit() {
  const { t, lang } = useT();
  const [type, setType] = useState('all'); const [q, setQ] = useState(''); const [dq, setDq] = useState('');
  const [res, setRes] = useState(null);
  useEffect(() => { const h = setTimeout(() => setDq(q), 250); return () => clearTimeout(h); }, [q]);
  useEffect(() => { api(`/admin/audit?type=${type}&q=${encodeURIComponent(dq)}&limit=200`).then(setRes).catch(() => setRes({ events: [], types: [], total: 0 })); }, [type, dq]);
  const fmt = (ts) => new Date(ts).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'medium' });
  return (
    <Card>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <select className="select" style={{ maxWidth: 240 }} value={type} onChange={(e) => setType(e.target.value)} aria-label={t('ad.a.type')}>
          <option value="all">{t('ad.a.all')}</option>{(res?.types || []).map((x) => <option key={x} value={x}>{t('ad.ev.' + x, { email: '…', page: '…', rows: '…', target: '…', role: '…', what: '…' })}</option>)}</select>
        <input className="input" style={{ maxWidth: 360 }} placeholder={t('ad.a.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!res ? <Loading /> : !res.events.length ? <p className="hint">{t('ad.a.none')}</p> : (
        <div className="tbl-wrap" style={{ maxHeight: 640 }}><table className="tbl"><thead><tr><th>{t('ad.a.time')}</th><th>{t('ad.a.who')}</th><th>{t('ad.a.what')}</th><th>{t('ad.a.ip')}</th></tr></thead>
          <tbody>{res.events.map((e) => <tr key={e.id}><td className="num">{fmt(e.t)}</td><td>{e.email || '—'}</td><td><span className={`tag ${tone[e.type] || 'muted'}`}>{describe(e, t)}</span></td><td className="num">{e.ip}</td></tr>)}</tbody></table></div>)}
    </Card>
  );
}
