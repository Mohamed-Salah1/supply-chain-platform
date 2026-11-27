import { useT } from '../i18n/index.jsx';
import { useFilters } from '../lib/filters.jsx';

export function Kpi({ label, value, sub, tone }) {
  return <div className={`kpi ${tone || ''}`}><div className="k-l">{label}</div><div className="k-v">{value}</div>{sub && <div className="k-s">{sub}</div>}</div>;
}
export function Card({ title, note, actions, children, style, bodyStyle }) {
  return (
    <section className="card" style={style}>
      {(title || actions) && <header className="card-h"><div><h3>{title}</h3>{note && <p>{note}</p>}</div>{actions}</header>}
      <div className="card-b" style={bodyStyle}>{children}</div>
    </section>
  );
}
export function Loading() { const { t } = useT(); return <div className="state" role="status"><div className="spinner" /><span>{t('common.loading')}</span></div>; }
export function Empty() {
  const { t } = useT(); const { reset, active } = useFilters();
  return <div className="state"><h3>{t('state.empty')}</h3><p>{t('state.emptyHint')}</p>{active > 0 && <button className="btn primary" onClick={reset}>{t('filters.reset')}</button>}</div>;
}
export function ErrorState({ message }) { const { t } = useT(); return <div className="state"><h3>{t('state.error')}</h3><p>{message}</p></div>; }

/** Wraps a dashboard page: handles loading / empty / error and hands data to children. */
export function PageData({ state, children }) {
  if (state.error && !state.data) return <ErrorState message={state.error} />;
  if (!state.data) return <Loading />;
  if (state.rows === 0) return <Empty />;
  return <div className={`grid ${state.loading ? 'dim' : ''}`} style={{ transition: 'opacity .15s' }}>{children(state.data)}</div>;
}
