import { useState } from 'react';
import { useT } from '../i18n/index.jsx';
import { useFilters, FILTER_ORDER, PRIMARY } from '../lib/filters.jsx';
import { monthNames, titleCase } from '../lib/format.js';
import MultiSelect from './MultiSelect.jsx';

export default function FilterBar({ matching }) {
  const { t, lang } = useT();
  const { filters, options, set, toggle, reset, active } = useFilters();
  const [more, setMore] = useState(false);
  const fmt = (dim) => (v) => (dim === 'month' ? monthNames[v - 1] : dim === 'quarter' ? `Q${v}` : dim === 'year' ? String(v) : titleCase(v));
  const box = (dim) => <MultiSelect key={dim} label={t('f.' + dim)} options={options[dim]} value={filters[dim]} onChange={(v) => set(dim, v)} format={fmt(dim)} />;
  return (
    <div className="filterbar" role="region" aria-label={t('filters.title')}>
      <div className="fb-row">
        {PRIMARY.map(box)}
        <button className="btn sm" onClick={() => setMore(!more)} aria-expanded={more}>{more ? t('filters.less') : t('filters.more')}</button>
        {active > 0 && <button className="btn sm ghost" onClick={reset}>{t('filters.reset')}</button>}
        <span className="hint" style={{ marginInlineStart: 'auto' }}>{matching != null && t('filters.matching', { n: new Intl.NumberFormat(lang === 'ar' ? 'en' : 'en-US').format(matching) })}</span>
      </div>
      {more && <div className="fb-more">{FILTER_ORDER.filter((d) => !PRIMARY.includes(d)).map(box)}</div>}
      {active > 0 && (
        <div className="chips">
          {FILTER_ORDER.flatMap((dim) => (filters[dim] || []).map((v) => (
            <button key={dim + v} className="chip" onClick={() => toggle(dim, v)} title={t('common.clear')}>{t('f.' + dim)}: {fmt(dim)(v)}<i aria-hidden="true">×</i></button>
          )))}
        </div>
      )}
    </div>
  );
}
