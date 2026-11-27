import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/index.jsx';
import { int } from '../lib/format.js';

export default function MultiSelect({ label, options, value, onChange, searchable = true, format = (v) => v }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef();
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const k = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  const sel = value || [];
  const has = (v) => sel.some((x) => String(x) === String(v));
  const shown = (options || []).filter((o) => !q || String(format(o.value)).toLowerCase().includes(q.toLowerCase()));
  const toggle = (v) => onChange(has(v) ? sel.filter((x) => String(x) !== String(v)) : [...sel, v]);
  const summary = sel.length === 0 ? t('common.all') : sel.length === 1 ? format(sel[0]) : `${format(sel[0])} +${sel.length - 1}`;
  return (
    <div className="fbox" ref={ref}>
      <label>{label}</label>
      <button type="button" className={`ms-btn ${sel.length ? 'on' : ''}`} aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen(!open)}>
        <span>{summary}</span><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
      </button>
      {open && (
        <div className="ms-pop" role="listbox" aria-multiselectable="true">
          {searchable && (options || []).length > 7 && <input className="input" autoFocus placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />}
          <div className="ms-list">
            {shown.map((o) => (
              <label key={o.value} className="ms-item"><input type="checkbox" checked={has(o.value)} onChange={() => toggle(o.value)} style={{ accentColor: 'var(--accent)' }} />
                <span>{format(o.value)}</span>{o.count != null && <em>{int(o.count)}</em>}</label>
            ))}
            {!shown.length && <div className="hint" style={{ padding: 8 }}>—</div>}
          </div>
          <div className="ms-foot"><button type="button" className="btn sm ghost" onClick={() => onChange([])}>{t('common.clear')}</button><button type="button" className="btn sm primary" onClick={() => setOpen(false)}>{t('common.close')}</button></div>
        </div>
      )}
    </div>
  );
}
