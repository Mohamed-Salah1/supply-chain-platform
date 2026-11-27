import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { useT } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import Icon from '../components/Icon.jsx';
import '../styles/login.css';

export default function Login() {
  const { login } = useAuth(); const { t, toggle } = useT(); const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '' }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(null);
  useEffect(() => { api('/auth/demo').then(setDemo).catch(() => {}); }, []);
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await login(f.email, f.password); nav('/app', { replace: true }); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const fill = (a) => setF({ email: a.email, password: a.role === 'admin' ? (demo.adminPassword || '') : demo.password });
  return (
    <div className="lg">
      <section className="lg-hero">
        <Link to="/" className="brand"><span className="brand-mark"><Icon name="truck" size={20} /></span><span><b>Supply Chain Analytics</b></span></Link>
        <div>
          <h1>{t('login.heroTitle')}</h1>
          <p>{t('login.heroText')}</p>
          <svg viewBox="0 0 360 120" className="lg-art" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={10 + i * 70} y={20 + (i % 2) * 18} width="56" height="70" rx="8" fill="none" stroke="#e3b341" strokeOpacity={i < 2 ? 1 : 0.28} strokeWidth="2" strokeDasharray={i < 2 ? '0' : '5 5'} />)}
            <path d="M20 100h330" stroke="#5cc3c2" strokeOpacity=".5" strokeWidth="2" />
          </svg>
        </div>
        <small>DataCo Smart Supply Chain · 2015–2018</small>
      </section>
      <section className="lg-form">
        <div className="lg-top"><Link to="/" className="btn sm ghost">← {t('login.back')}</Link><button className="btn sm ghost" onClick={toggle}>{t('common.lang')}</button></div>
        <form onSubmit={submit} className="lg-card">
          <h2>{t('login.title')}</h2><p className="hint" style={{ marginBottom: 18 }}>{t('login.sub')}</p>
          <div className="field"><label htmlFor="em">{t('login.email')}</label><input id="em" className="input" type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
          <div className="field"><label htmlFor="pw">{t('login.password')}</label><input id="pw" className="input" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></div>
          {err && <div className="err" role="alert">{err}</div>}
          <button className="btn primary" style={{ width: '100%', padding: 11 }} disabled={busy}>{busy ? t('login.working') : t('login.submit')}</button>
        </form>
        {demo?.demo && (
          <div className="lg-demo">
            <h3>{t('login.demo')}</h3><p className="hint">{t('login.demoHint')}</p>
            <div className="lg-accounts">
              {demo.accounts.map((a) => (
                <button key={a.email} type="button" onClick={() => fill(a)} className={f.email === a.email ? 'sel' : ''}>
                  <span className="avatar">{a.name[0]}</span>
                  <span><b>{a.name}</b> <em className="tag muted">{a.role}</em><small>{a.summary}</small></span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
