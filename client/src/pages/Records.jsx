import { useEffect, useState } from 'react';
import { useT } from '../i18n/index.jsx';
import { useFilters } from '../lib/filters.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useReportRows } from '../lib/rows.js';
import { api, download } from '../lib/api.js';
import { Card, Loading } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { int, money, titleCase } from '../lib/format.js';

const COLS = ['date', 'orderId', 'customerId', 'product', 'category', 'market', 'region', 'country', 'segment', 'shipMode', 'delStatus', 'ordStatus', 'daysSched', 'daysReal', 'delay', 'qty', 'sales', 'profit', 'predLate'];
const NUM = ['daysSched', 'daysReal', 'delay', 'qty', 'sales', 'profit'];

export default function Records() {
  const { t } = useT(); const { filters } = useFilters(); const { user } = useAuth();
  const [q, setQ] = useState(''); const [dq, setDq] = useState('');
  const [sort, setSort] = useState({ key: 'date', dir: 'desc' }); const [page, setPage] = useState(1);
  const [res, setRes] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const fk = JSON.stringify(filters);
  useEffect(() => { const h = setTimeout(() => { setDq(q); setPage(1); }, 300); return () => clearTimeout(h); }, [q]);
  useEffect(() => { setPage(1); }, [fk]);
  useEffect(() => {
    const ac = new AbortController(); setBusy(true);
    api('/records', { method: 'POST', body: { filters, q: dq, page, size: 25, sort: sort.key, dir: sort.dir }, signal: ac.signal })
      .then((r) => { setRes(r); setErr(''); setBusy(false); }).catch((e) => { if (e.name !== 'AbortError') { setErr(e.message); setBusy(false); } });
    return () => ac.abort();
  }, [fk, dq, page, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  useReportRows(res?.total);
  const pages = res ? Math.max(1, Math.ceil(res.total / res.size)) : 1;
  const cell = (r, c) => {
    const v = r[c];
    if (c === 'sales' || c === 'profit') return <span style={{ color: c === 'profit' && v < 0 ? 'var(--bad)' : undefined }}>{money(v, 2).replace('$-', '-$')}</span>;
    if (c === 'delay') return <span style={{ color: v > 0 ? 'var(--bad)' : 'var(--good)' }}>{v > 0 ? '+' : ''}{v}</span>;
    if (c === 'predLate') return v == null ? '–' : <span className={`tag ${v ? 'bad' : 'good'}`}>{t(`rec.risk${v}`)}</span>;
    if (['product', 'category', 'market', 'region', 'country', 'segment', 'shipMode', 'delStatus', 'ordStatus'].includes(c)) return titleCase(v);
    return v;
  };
  const doExport = async () => { try { await download('/records/export', { filters, q: dq }, 'supply-chain-orders.csv'); } catch (e) { setErr(e.message); } };
  if (err && !res) return <div className="state"><p>{err}</p></div>;
  return (
    <Card bodyStyle={{ paddingTop: 16 }}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <input className="input" style={{ maxWidth: 440 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('rec.search')} aria-label={t('common.search')} />
        <span style={{ flex: 1 }} />
        {user.canExport ? <button className="btn" onClick={doExport}><Icon name="download" size={16} />{t('common.export')}</button> : <span className="hint" style={{ alignSelf: 'center' }}>{t('rec.noExport')}</span>}
      </div>
      {err && <div className="err">{err}</div>}
      {!res ? <Loading /> : (
        <div className={busy ? 'dim' : ''}>
          <div className="tbl-wrap" style={{ maxHeight: 640 }}>
            <table className="tbl"><thead><tr>{COLS.map((c) => (
              <th key={c} className={`sortable ${NUM.includes(c) ? 'r' : ''}`} onClick={() => { setSort((s) => ({ key: c, dir: s.key === c && s.dir === 'desc' ? 'asc' : 'desc' })); setPage(1); }} aria-sort={sort.key === c ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                {t('rec.col.' + c)}{sort.key === c ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>))}</tr></thead>
              <tbody>{res.rows.map((r) => <tr key={r.itemId}>{COLS.map((c) => <td key={c} className={NUM.includes(c) ? 'r' : ''}>{cell(r, c)}</td>)}</tr>)}</tbody></table>
          </div>
          <div className="pager">
            <span className="hint">{int(res.total)} {t('common.rows')} · {t('common.page')} {page} {t('common.of')} {int(pages)}</span>
            <span style={{ display: 'flex', gap: 8 }}><button className="btn sm" disabled={page <= 1} onClick={() => setPage(1)}>«</button><button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('common.prev')}</button><button className="btn sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t('common.next')}</button></span>
          </div>
        </div>
      )}
    </Card>
  );
}
