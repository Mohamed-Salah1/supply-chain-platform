import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n/index.jsx';
import { useAuth } from '../lib/auth.jsx';
import Icon from '../components/Icon.jsx';
import { useTheme } from '../lib/theme.js';
import '../styles/landing.css';

const REPO = 'https://github.com/Team5-Depi/Supply-Chain-Dataset-Analysis-Final_Project';
// All figures below were computed from DataCoSupplyChain_Cleaned.csv by this platform's API (non-cancelled items for late %).
const LATE_BY_MODE = [['FIRST CLASS', 1.0], ['SECOND CLASS', 0.798], ['SAME DAY', 0.479], ['STANDARD CLASS', 0.398]];
const MARKETS = [{ k: 'LATAM', x: 84, y: 296, s: '10.3M' }, { k: 'USCA', x: 112, y: 104, s: '5.1M' }, { k: 'EUROPE', x: 322, y: 74, s: '10.9M' }, { k: 'AFRICA', x: 330, y: 330, s: '2.3M' }, { k: 'PACIFIC ASIA', x: 504, y: 196, s: '8.3M' }];
const HUB = { x: 290, y: 200 };
const SHOTS = [['overview', 'Overview.jpg'], ['sales', 'Sales_and_Profit.jpg'], ['shipping', 'Shipping_and_Cancel_Rate.jpg'], ['predictive', 'Predictive.jpg']];
const TEAM = [['Mohamed Salah', 1], ['Donia Ragab', 2], ['Dalia Hamdy', 3], ['Omar El-Zayat', 4], ['Menna Emad', 5]];

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** True once the element has scrolled into view (immediately when motion is reduced). */
function useInView(threshold = 0.25) {
  const ref = useRef(null); const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    if (reduced() || !('IntersectionObserver' in window)) { setOn(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold });
    io.observe(el); return () => io.disconnect();
  }, [threshold]);
  return [ref, on];
}

/** Counts the first number inside a string up from zero, keeping prefix / suffix (e.g. "$3.97M", "84.9%"). */
function CountText({ text, active = true, dur = 1500, delay = 0 }) {
  const str = String(text); const m = /(\d[\d,]*\.?\d*)/.exec(str);
  const target = m ? parseFloat(m[1].replace(/,/g, '')) : 0;
  const [val, setVal] = useState(m && !reduced() ? 0 : target);
  useEffect(() => {
    if (!m || !active || reduced()) { setVal(target); return undefined; }
    let raf; let t0 = null; const timer = setTimeout(() => {
      const tick = (t) => { if (t0 === null) t0 = t; const k = Math.min(1, (t - t0) / dur); setVal(target * (1 - (1 - k) ** 3)); if (k < 1) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [active, target, dur, delay]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return str;
  const dec = (m[1].split('.')[1] || '').length;
  const out = val.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: m[1].includes(',') });
  return str.slice(0, m.index) + out + str.slice(m.index + m[1].length);
}

/** Small staggered entrance for cards. children can be a function receiving `inView`. */
function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...rest }) {
  const [ref, on] = useInView(0.2);
  return <Tag ref={ref} className={`rv ${on ? 'in' : ''} ${className}`} style={{ '--d': `${delay}ms` }} {...rest}>{typeof children === 'function' ? children(on) : children}</Tag>;
}

function Nav({ t, toggle, lang, user, cta, scrollTo }) {
  const { theme, cycle } = useTheme();
  const nav = useRef(null); const [open, setOpen] = useState(false); const [active, setActive] = useState('');
  const ids = ['findings', 'pipeline', 'dashboards', 'models', 'team'];
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = nav.current; if (!el) return;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        el.style.setProperty('--p', max > 0 ? Math.min(1, window.scrollY / max) : 0);
        el.classList.toggle('scrolled', window.scrollY > 12);
        if (window.scrollY < 240) setActive('');
      });
    };
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting && window.scrollY >= 240) setActive(e.target.id); }), { rootMargin: '-35% 0px -60% 0px' });
    ids.forEach((id) => { const el = document.getElementById(id); if (el) io.observe(el); });
    return () => io.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (id) => (e) => { setOpen(false); scrollTo(id)(e); };
  return (
    <header className={`lp-nav ${open ? 'open' : ''}`} ref={nav}>
      <div className="lp-wrap lp-navin">
        <Link to="/" className="lp-logo" onClick={() => setOpen(false)}><span className="brand-mark"><Icon name="truck" size={18} /></span><b>Supply Chain Analytics</b></Link>
        <nav aria-label="Sections" id="lp-menu">{ids.map((s) => <a key={s} href={`#${s}`} className={active === s ? 'on' : ''} aria-current={active === s ? 'true' : undefined} onClick={go(s)}>{t('lp.nav.' + s)}</a>)}</nav>
        <div className="lp-navr"><button className="lp-lang lp-theme" onClick={cycle} title={`${t('common.theme')}: ${theme}`} aria-label={`${t('common.theme')}: ${theme}`}><Icon name={theme === 'dark' ? 'moon' : theme === 'light' ? 'sun' : 'contrast'} size={16} /></button>
          <button className="lp-lang" onClick={toggle} title={t('common.lang')} aria-label={t('common.lang')}><Icon name="globe" size={16} /><span aria-hidden="true">{lang === 'ar' ? 'EN' : 'ع'}</span></button><Link className="btn gold sm" to={cta}>{user ? t('lp.open') : t('lp.signin')}</Link>
          <button className="lp-burger" aria-label={t('lp.menu')} aria-expanded={open} aria-controls="lp-menu" onClick={() => setOpen((o) => !o)}><Icon name="menu" size={20} /></button></div>
      </div>
      <i className="lp-prog" aria-hidden="true" />
    </header>
  );
}

function LaneMap({ label, t }) {
  const reduce = useRef(reduced()).current;
  const lanes = MARKETS.map((m, i) => {
    const cx = (HUB.x + m.x) / 2 + (m.y < HUB.y ? -28 : 28) * (i % 2 ? 1 : -1), cy = (HUB.y + m.y) / 2 + (i % 2 ? -34 : 34);
    return { ...m, d: `M${HUB.x} ${HUB.y} Q${cx} ${cy} ${m.x} ${m.y}`, mid: [(HUB.x + 2 * cx + m.x) / 4, (HUB.y + 2 * cy + m.y) / 4] };
  });
  return (
    <svg className="lp-map" viewBox="30 28 530 345" role="img" aria-label={label}>
      <defs><radialGradient id="lpglow"><stop offset="0" stopColor="#e3b341" stopOpacity=".35" /><stop offset="1" stopColor="#e3b341" stopOpacity="0" /></radialGradient></defs>
      <circle cx={HUB.x} cy={HUB.y} r="86" fill="url(#lpglow)" />
      <circle className="hub-ring" cx={HUB.x} cy={HUB.y} r="30" fill="none" stroke="#e3b341" strokeWidth="1.5" />
      {lanes.map((l, i) => <path key={l.k} className="lane" style={{ '--i': i }} id={`lane-${l.k.replace(' ', '')}`} d={l.d} fill="none" stroke="#5cc3c2" strokeOpacity=".4" strokeWidth="1.6" strokeDasharray="2 7" strokeLinecap="round" />)}
      {lanes.map((l, i) => [0, 1, 2, 3].map((j) => {
        const late = (i * 4 + j) % 7 < 4; const color = late ? '#e0644b' : '#e3b341'; const dur = 5 + i * 0.7 + j * 0.3;
        return reduce
          ? <rect key={`${l.k}${j}`} x={l.mid[0] - 5 + (j - 1.5) * 9} y={l.mid[1] - 5} width="9" height="9" rx="2" fill={color} />
          : <rect key={`${l.k}${j}`} width="9" height="9" x="-4.5" y="-4.5" rx="2" fill={color}>
            <animateMotion dur={`${dur}s`} begin={`${-j * (dur / 4)}s`} repeatCount="indefinite" path={l.d} />
          </rect>;
      }))}
      {lanes.map((l, i) => (
        <g key={l.k} className="node" style={{ '--i': i }}><circle cx={l.x} cy={l.y} r="26" fill="#0b3a42" stroke="#e3b341" strokeWidth="1.6" />
          <text x={l.x} y={l.y - 2} textAnchor="middle" fontSize={l.k === 'PACIFIC ASIA' ? 8.5 : 10} fontWeight="700" fill="#fff" fontFamily="var(--font-display)">{l.k === 'PACIFIC ASIA' ? 'PAC. ASIA' : l.k}</text>
          <text x={l.x} y={l.y + 12} textAnchor="middle" fontSize="10" fill="#a9d6d4">${l.s}</text></g>))}
      <circle cx={HUB.x} cy={HUB.y} r="30" fill="#06232a" stroke="#e3b341" strokeWidth="2.5" />
      <path d={`M${HUB.x - 12} ${HUB.y + 7}h16V${HUB.y - 8}h-16zM${HUB.x + 4} ${HUB.y - 3}h6l4 5v5h-10z`} fill="none" stroke="#e3b341" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function BarList({ t }) {
  const [ref, on] = useInView(0.35);
  return (
    <div className="lp-bars" role="img" aria-label={t('lp.f1.label')} ref={ref}>
      {LATE_BY_MODE.map(([m, v], n) => <div key={m}><span>{t('lp.m.mode.' + m)}</span><div className="lp-bar"><i style={{ width: on ? `${v * 100}%` : '0%', transitionDelay: `${n * 120}ms` }} /></div><b className="num"><CountText text={`${(v * 100).toFixed(1)}%`} active={on} delay={n * 120} /></b></div>)}
    </div>
  );
}

function Gallery({ t }) {
  const [i, setI] = useState(0); const [zoom, setZoom] = useState(false);
  useEffect(() => { if (!zoom) return undefined; const k = (e) => e.key === 'Escape' && setZoom(false); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [zoom]);
  return (
    <div>
      <div className="lp-tabs" role="tablist">{SHOTS.map(([k], n) => <button key={k} role="tab" aria-selected={i === n} className={i === n ? 'on' : ''} onClick={() => setI(n)}>{t('lp.g.' + k)}</button>)}</div>
      <button className="lp-shot" onClick={() => setZoom(true)} aria-label={t('lp.g.zoom')}><img key={i} className="swap" src={`/img/${SHOTS[i][1]}`} alt={t('lp.g.' + SHOTS[i][0])} loading="lazy" /><span>{t('lp.g.zoom')}</span></button>
      {zoom && <div className="lp-lightbox" role="dialog" aria-modal="true" onClick={() => setZoom(false)}><button className="lp-x" aria-label="Close">×</button><img src={`/img/${SHOTS[i][1]}`} alt={t('lp.g.' + SHOTS[i][0])} /></div>}
    </div>
  );
}

export default function Landing() {
  const { t, toggle, lang } = useT(); const { user } = useAuth();
  const cta = user ? '/app' : '/login';
  const scrollTo = (id) => (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); };
  return (
    <div className="lp">
      <Nav t={t} toggle={toggle} lang={lang} user={user} cta={cta} scrollTo={scrollTo} />

      <section className="lp-hero"><div className="lp-wrap lp-herogrid">
        <div>
          <h1><span className="lp-57 num"><CountText text="57" dur={1700} delay={250} /></span><span className="lp-hero-rest">{t('lp.hero.pre')}<br />{t('lp.hero.title')}</span></h1>
          <p className="lp-lead">{t('lp.hero.lead')}</p>
          <div className="lp-cta"><Link className="btn gold" to={cta}>{t('lp.hero.cta')}</Link><a className="btn lp-ghost" href="#findings" onClick={scrollTo('findings')}>{t('lp.hero.cta2')}</a></div>
          <dl className="lp-facts">{[['180,519', 'items'], ['164', 'countries'], ['3', 'years'], ['17', 'tables']].map(([v, k], n) => <div key={k}><dt className="num"><CountText text={v} dur={1600} delay={600 + n * 120} /></dt><dd>{t('lp.facts.' + k)}</dd></div>)}</dl>
        </div>
        <figure><LaneMap label={t('lp.hero.map')} t={t} /><figcaption><span className="lp-dot ok" />{t('lp.lg.ok')}<span className="lp-dot late" />{t('lp.lg.late')}</figcaption></figure>
      </div></section>

      <section id="findings" className="lp-sec lp-cream"><div className="lp-wrap">
        <h2>{t('lp.f.title')}</h2>
        <div className="lp-find">
          <Reveal as="article" className="lp-f1"><h3>{t('lp.f1.title')}</h3><p>{t('lp.f1.text')}</p>
            <BarList t={t} /><small>{t('lp.f1.label')}</small></Reveal>
          {[2, 3, 4].map((n) => <Reveal as="article" key={n} delay={n * 110} className="lp-fs">{(on) => (<><b className="lp-big num"><CountText text={t(`lp.f${n}.big`)} active={on} /></b><div><h3>{t(`lp.f${n}.title`)}</h3><p>{t(`lp.f${n}.text`)}</p></div></>)}</Reveal>)}
        </div>
      </div></section>

      <section id="pipeline" className="lp-sec lp-dark"><div className="lp-wrap">
        <h2>{t('lp.p.title')}</h2><p className="lp-sub">{t('lp.p.lead')}</p>
        <ol className="lp-steps">{[1, 2, 3, 4, 5].map((n) => <Reveal as="li" key={n} delay={(n - 1) * 140}><span className="lp-n">{n}</span><h3>{t(`lp.p${n}.t`)}</h3><p>{t(`lp.p${n}.d`)}</p></Reveal>)}</ol>
        <figure className="lp-schema"><img src="/img/Database_Schema.jpg" alt={t('lp.schema')} loading="lazy" /><figcaption>{t('lp.schema')}</figcaption></figure>
      </div></section>

      <section id="dashboards" className="lp-sec lp-cream"><div className="lp-wrap"><h2>{t('lp.g.title')}</h2><p className="lp-sub">{t('lp.g.lead')}</p><Gallery t={t} /></div></section>

      <section id="models" className="lp-sec"><div className="lp-wrap">
        <h2>{t('lp.ml.title')}</h2><p className="lp-sub">{t('lp.ml.lead')}</p>
        <div className="lp-models">
          <Reveal as="article"><h3>{t('lp.ml.late')}</h3><small>{t('lp.ml.lateType')}</small>
            <div className="lp-m3">{[['69.7%', 'accuracy'], ['84.9%', 'precision'], ['54.4%', 'recall']].map(([v, k]) => <div key={k}><b className="num">{v}</b><span>{t('lp.ml.' + k)}</span></div>)}</div>
            <p>{t('lp.ml.late.note')}</p><em>{t('lp.ml.driver')}: {t('lp.ml.sched')} 99.8%</em></Reveal>
          <Reveal as="article" delay={120}><h3>{t('lp.ml.days')}</h3><small>{t('lp.ml.daysType')}</small>
            <div className="lp-m3"><div><b className="num">0.39</b><span>R²</span></div><div><b className="num">0.98</b><span>{t('lp.ml.mae')} ({t('lp.ml.days.unit')})</span></div></div>
            <p>{t('lp.ml.days.note')}</p><em>{t('lp.ml.driver')}: {t('lp.ml.sched')} 99.8%</em></Reveal>
          <Reveal as="article" delay={240} className="lp-weak"><h3>{t('lp.ml.ben')}</h3><small>{t('lp.ml.benType')}</small>
            <div className="lp-m3"><div><b className="num">0.02</b><span>R²</span></div><div><b className="num">$54</b><span>{t('lp.ml.mae')}</span></div></div>
            <p>{t('lp.ml.ben.note')}</p><em>{t('lp.ml.driver')}: {t('lp.ml.sales')} 79.7%</em></Reveal>
        </div>
      </div></section>

      <section className="lp-sec lp-cream"><div className="lp-wrap lp-stack">
        <h2>{t('lp.t.title')}</h2>
        <div className="lp-stackgrid">{[['frontend', 'React 18, Vite, React Router, Recharts, CSS variables, Arabic and English with RTL'], ['backend', 'Node.js, Express, JWT in httpOnly cookies, bcrypt, in-memory columnar query engine'], ['data', 'SQL Server snowflake schema, Power BI and DAX, pandas'], ['ml', 'scikit-learn: logistic and linear regression, decision trees, GridSearchCV']].map(([k, v]) => <div key={k}><h3>{t('lp.t.' + k)}</h3><p>{v}</p></div>)}</div>
      </div></section>

      <section id="team" className="lp-sec"><div className="lp-wrap">
        <h2>{t('lp.team.title')}</h2><p className="lp-sub">{t('lp.team.lead')}</p>
        <ul className="lp-team">{TEAM.map(([n, k], i) => <Reveal as="li" key={n} delay={i * 80}><span className="avatar">{n[0]}</span><div><b>{n}</b><span>{t('lp.team.' + k)}</span></div></Reveal>)}</ul>
      </div></section>

      <section className="lp-final"><div className="lp-wrap"><h2>{t('lp.cta.title')}</h2><p>{t('lp.cta.text')}</p><Link className="btn gold" to={cta}>{t('lp.hero.cta')}</Link></div></section>
      <footer className="lp-foot"><div className="lp-wrap"><span>{t('lp.foot')}</span><a href={REPO} target="_blank" rel="noreferrer">{t('lp.foot.repo')} (GitHub)</a></div></footer>
    </div>
  );
}
