import { useRef, useState } from 'react';
import { useT } from '../../i18n/index.jsx';
import { Card, Loading } from '../../components/ui.jsx';
import { api } from '../../lib/api.js';
import { useAdminData } from './useAdmin.js';

async function sendCsv(path, file) {
  const res = await fetch('/api' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'text/csv', 'X-Filename': encodeURIComponent(file.name) }, body: file });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || 'Upload failed');
  return d;
}
const n = (v) => Number(v || 0).toLocaleString();

export default function DataAdmin() {
  const { t, lang } = useT();
  const info = useAdminData('/admin/data');
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [mode, setMode] = useState('upsert');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  const when = (ts) => (ts ? new Date(ts).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

  if (info.loading) return <Loading />;
  if (info.error) return <p className="hint">{info.error}</p>;
  const { dataset, database, imports, columns } = info.data;

  const run = async (label, fn) => { setBusy(label); setMsg(null); try { await fn(); } catch (e) { setMsg({ bad: true, text: e.message }); } finally { setBusy(''); } };
  const pick = (f) => { setFile(f || null); setPreview(null); setMsg(null); if (f) run('preview', async () => setPreview(await sendCsv('/admin/data/preview', f))); };
  const doImport = () => run('import', async () => {
    if (mode === 'replace' && !window.confirm(t('ad.d.confirmReplace'))) return;
    const r = await sendCsv(`/admin/data/import?mode=${mode}`, file);
    setMsg({ text: t('ad.d.done', { ins: n(r.report.inserted), upd: n(r.report.updated), skip: n(r.report.skipped) }) });
    setFile(null); setPreview(null); if (fileRef.current) fileRef.current.value = ''; info.reload();
  });
  const post = (path, ok) => run(path, async () => { await api(path, { method: 'POST' }); setMsg({ text: ok }); info.reload(); });

  return (
    <div className="ad-data">
      <Card title={t('ad.d.status')} note={t('ad.d.statusNote')}>
        <dl className="ad-ds">
          <dt>{t('ad.d.source')}</dt><dd>{dataset.source === 'database' ? `${t('ad.d.db')} (${database.driver === 'pg' ? 'Postgres / Supabase' : database.driver})` : t('ad.d.bundled')}</dd>
          <dt>{t('ad.d.rows')}</dt><dd>{n(dataset.rows)}</dd>
          <dt>{t('ad.d.range')}</dt><dd>{dataset.from} → {dataset.to}</dd>
          <dt>{t('ad.d.loaded')}</dt><dd>{when(dataset.loadedAt)}</dd>
          {database.enabled && <><dt>{t('ad.d.dbrows')}</dt><dd>{n(database.rows)}</dd><dt>{t('ad.d.lastImport')}</dt><dd>{when(database.last_import)}</dd></>}
        </dl>
        {!database.enabled && <p className="ad-rls">{t('ad.d.nodb')}</p>}
        {database.enabled && !database.rows && <p className="ad-rls">{t('ad.d.empty')} <button className="btn sm gold" disabled={!!busy} onClick={() => post('/admin/data/seed', t('ad.d.seeded'))}>{t('ad.d.seed')}</button></p>}
        {database.enabled && <div style={{ marginTop: 12 }}><button className="btn sm" disabled={!!busy} onClick={() => post('/admin/data/reload', t('ad.d.reloaded'))}>{t('ad.d.reload')}</button></div>}
      </Card>

      {database.enabled && (
        <Card title={t('ad.d.import')} note={t('ad.d.importNote')}>
          <div style={{ display: 'grid', gap: 12 }}>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="input" onChange={(e) => pick(e.target.files?.[0])} aria-label={t('ad.d.choose')} />
            <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 6 }}>
              <label><input type="radio" name="mode" checked={mode === 'upsert'} onChange={() => setMode('upsert')} /> <b>{t('ad.d.upsert')}</b> — {t('ad.d.upsertNote')}</label>
              <label><input type="radio" name="mode" checked={mode === 'replace'} onChange={() => setMode('replace')} /> <b>{t('ad.d.replace')}</b> — {t('ad.d.replaceNote')}</label>
            </fieldset>
            {busy === 'preview' && <Loading />}
            {preview && (
              <div className="ad-rls" style={{ marginBottom: 0 }}>
                <b>{t('ad.d.check')}</b>: {t('ad.d.checkText', { read: n(preview.rowsRead), valid: n(preview.valid), skip: n(preview.skipped) })}
                {!!preview.errors.length && <ul style={{ margin: '8px 0 0', paddingInlineStart: 18 }}>{preview.errors.slice(0, 6).map((e, i) => <li key={i}>{t('ad.d.line')} {e.line}: {e.error}</li>)}</ul>}
              </div>
            )}
            {msg && <p className={msg.bad ? 'hint err' : 'hint'} role="status" style={msg.bad ? { color: 'var(--bad, #b3261e)' } : undefined}>{msg.text}</p>}
            <div><button className="btn gold" disabled={!file || !preview || !preview.valid || !!busy} onClick={doImport}>{busy === 'import' ? t('ad.d.importing') : t('ad.d.run')}</button>{' '}
              <a className="btn sm" href="/api/admin/data/template">{t('ad.d.template')}</a></div>
          </div>
        </Card>
      )}

      <Card title={t('ad.d.cols')} note={t('ad.d.colsNote')}>
        <p className="hint"><b>{t('ad.d.req')}:</b> {columns.required.join(', ')}</p>
        <p className="hint"><b>{t('ad.d.opt')}:</b> {columns.optional.join(', ')}</p>
      </Card>

      {!!imports.length && (
        <Card title={t('ad.d.history')}>
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>{t('ad.a.time')}</th><th>{t('ad.a.who')}</th><th>{t('ad.d.file')}</th><th>{t('ad.d.mode')}</th><th>{t('ad.d.ins')}</th><th>{t('ad.d.upd')}</th><th>{t('ad.d.skip')}</th><th>{t('ad.d.st')}</th></tr></thead>
            <tbody>{imports.map((r) => <tr key={r.id}><td className="num">{when(r.at)}</td><td>{r.userEmail || '—'}</td><td>{r.filename || '—'}</td><td>{r.mode}</td><td className="num">{n(r.inserted)}</td><td className="num">{n(r.updated)}</td><td className="num">{n(r.skipped)}</td><td><span className={`tag ${r.status === 'ok' ? 'good' : r.status === 'failed' ? 'bad' : 'muted'}`}>{r.status}</span></td></tr>)}</tbody></table></div>
        </Card>
      )}
    </div>
  );
}
