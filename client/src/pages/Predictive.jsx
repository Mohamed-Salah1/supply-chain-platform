import { useState } from 'react';
import { useT } from '../i18n/index.jsx';
import { useAnalytics, useFilters } from '../lib/filters.jsx';
import { useReportRows } from '../lib/rows.js';
import { api } from '../lib/api.js';
import { dec, int, money, pct, shortYm, titleCase } from '../lib/format.js';
import { Card, Kpi, PageData } from '../components/ui.jsx';
import { HBars, ScatterXY, Trend, VBars, C } from '../components/charts.jsx';
import DataTable from '../components/DataTable.jsx';

function Confusion({ c, t }) {
  const max = Math.max(c.tp, c.fp, c.tn, c.fn, 1);
  const cell = (v, good) => <div className="h-c" style={{ background: good ? `color-mix(in srgb, var(--s1) ${20 + (v / max) * 70}%, var(--surface))` : `color-mix(in srgb, var(--s4) ${15 + (v / max) * 60}%, var(--surface))`, minHeight: 74, fontSize: 18, fontWeight: 700, color: 'var(--text)' }}>{int(v)}<small>{pct(v / ((c.tp + c.fp + c.tn + c.fn) || 1), 1)}</small></div>;
  return (
    <div className="heat" style={{ gridTemplateColumns: '90px 1fr 1fr 70px' }}>
      <div /><div className="h-t">{t('m.predicted')}: {t('rec.risk0')}</div><div className="h-t">{t('m.predicted')}: {t('rec.risk1')}</div><div />
      <div className="h-l">{t('m.actual')}: {t('rec.risk0')}</div>{cell(c.tn, true)}{cell(c.fp, false)}<div className="h-l num">{int(c.tn + c.fp)}</div>
      <div className="h-l">{t('m.actual')}: {t('rec.risk1')}</div>{cell(c.fn, false)}{cell(c.tp, true)}<div className="h-l num">{int(c.fn + c.tp)}</div>
    </div>
  );
}

function Estimator({ t }) {
  const { options } = useFilters();
  const [f, setF] = useState({ shipMode: '', daysSched: 4, market: '', category: '' });
  const [r, setR] = useState(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const modes = (options.shipMode || []).map((o) => o.value);
  const run = async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { setR(await api('/predictive/estimate', { method: 'POST', body: { ...f, shipMode: f.shipMode || modes[0] } })); } catch (x) { setErr(x.message); } finally { setBusy(false); } };
  const bad = r && r.lateRate > 0.5;
  return (
    <Card title={t('pred.estTitle')} note={t('pred.estHelp')}>
      <form onSubmit={run} className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', alignItems: 'end', gap: 12 }}>
        <div className="field" style={{ margin: 0 }}><label>{t('f.shipMode')}</label><select className="select" value={f.shipMode || modes[0] || ''} onChange={(e) => setF({ ...f, shipMode: e.target.value })}>{modes.map((m) => <option key={m} value={m}>{titleCase(m)}</option>)}</select></div>
        <div className="field" style={{ margin: 0 }}><label>{t('m.sched')}</label><select className="select" value={f.daysSched} onChange={(e) => setF({ ...f, daysSched: +e.target.value })}>{[0, 1, 2, 3, 4, 5, 6].map((d) => <option key={d}>{d}</option>)}</select></div>
        <div className="field" style={{ margin: 0 }}><label>{t('f.market')}</label><select className="select" value={f.market} onChange={(e) => setF({ ...f, market: e.target.value })}><option value="">{t('common.all')}</option>{(options.market || []).map((o) => <option key={o.value} value={o.value}>{titleCase(o.value)}</option>)}</select></div>
        <div className="field" style={{ margin: 0 }}><label>{t('f.category')}</label><select className="select" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="">{t('common.all')}</option>{(options.category || []).map((o) => <option key={o.value} value={o.value}>{titleCase(o.value)}</option>)}</select></div>
        <button className="btn primary" disabled={busy}>{t('pred.estRun')}</button>
      </form>
      {err && <div className="err">{err}</div>}
      {r && (r.sample === 0 ? <p className="hint" style={{ marginTop: 14 }}>{t('pred.estNone')}</p> : (
        <div className="kpis" style={{ marginTop: 16 }}>
          <Kpi label={t('pred.estEmpirical')} value={pct(r.lateRate, 1)} tone={bad ? 'bad' : 'good'} />
          <Kpi label={t('pred.estModel')} value={r.modelLateRate == null ? '–' : pct(r.modelLateRate, 1)} sub={`${int(r.modelSample)} ${t('k.items')}`} />
          <Kpi label={t('pred.estAvgDays')} value={dec(r.avgRealDays)} />
          <Kpi label={t('pred.estSample')} value={int(r.sample)} sub={`${t('m.profit')} Ø ${money(r.avgProfit)}`} />
        </div>))}
    </Card>
  );
}

const short = (v) => v.replace('Days for shipment (scheduled)', 'Scheduled days').replace('Category Name_', 'Cat: ').replace('Customer State_', 'State: ').replace('Customer Segment_', 'Segment: ').replace('Order Region_', 'Region: ').replace('Shipping Mode_', 'Ship: ').replace('Department Name_', 'Dept: ').replace('Order Item Discount Rate', 'Discount rate');
export default function Predictive() {
  const { t } = useT(); const st = useAnalytics('predictive');
  useReportRows(st.rows);
  return (
    <PageData state={st}>{(d) => {
      const c = d.classification; const M = d.models;
      const imp = (m) => m.importance.filter((x) => x.Tuned > 0.0001 || x.Base > 0.0001).map((x) => ({ name: x.Feature, Base: x.Base, Tuned: x.Tuned }));
      const impSeries = [{ key: 'Base', label: t('m.base'), color: C[2], fmt: (v) => pct(v, 2) }, { key: 'Tuned', label: t('m.tuned'), color: C[0], fmt: (v) => pct(v, 2) }];
      const cmpCols = (keys) => [{ key: 'Model', label: t('m.name') }, ...keys.map((k) => ({ key: k, label: k, align: 'r', fmt: (v) => (v <= 1 && k !== 'MAE' && k !== 'MSE' && k !== 'R2' ? pct(v, 1) : dec(v, 3)) }))];
      return (<>
        <div className="callout">{t('pred.note', { c: int(d.classRows), r: int(d.regRows) })}</div>
        <div className="kpis">
          <Kpi label={t('k.accuracy')} value={pct(c.accuracy)} />
          <Kpi label={t('k.precision')} value={pct(c.precision)} />
          <Kpi label={t('k.recall')} value={pct(c.recall)} />
          <Kpi label={t('k.f1')} value={pct(c.f1)} />
          <Kpi label={t('k.r2')} value={dec(d.days.r2, 3)} sub={`MAE ${dec(d.days.mae, 3)} · MSE ${dec(d.days.mse, 3)}`} />
          <Kpi label={t('k.bR2')} value={dec(d.benefit.r2, 3)} sub={`MAE ${money(d.benefit.mae)}`} />
        </div>
        <div className="grid g2">
          <Card title={t('c.confusion')}><Confusion c={c} t={t} /></Card>
          <Card title={t('c.featLate')}><HBars data={imp(M.lateDelivery)} series={impSeries} labelW={170} nameFmt={short} /></Card>
        </div>
        <div className="grid g2">
          <Card title={t('c.featDays')}><HBars data={imp(M.daysShipping)} series={impSeries} labelW={170} nameFmt={short} /></Card>
          <Card title={t('c.featBen')}><HBars data={imp(M.benefit)} series={impSeries} labelW={170} nameFmt={short} /></Card>
        </div>
        <div className="grid g2">
          <Card title={t('c.actPredDays')}><VBars data={d.daysByMode} nameFmt={titleCase} height={260} series={[{ key: 'actualDays', label: t('m.actual'), color: C[0], fmt: (v) => dec(v) }, { key: 'predictedDays', label: t('m.predicted'), color: C[1], fmt: (v) => dec(v) }]} /></Card>
          <Card title={t('c.lateActPred')}><VBars data={d.lateByMarket} nameFmt={titleCase} height={260} series={[{ key: 'actualLate', label: t('m.actual'), color: C[0], fmt: (v) => pct(v, 1) }, { key: 'predictedLate', label: t('m.predicted'), color: C[1], fmt: (v) => pct(v, 1) }]} /></Card>
        </div>
        <div className="grid g2">
          <Card title={t('c.monthlyPred')}><Trend data={d.monthly} xFmt={shortYm} series={[{ key: 'actual', label: t('m.actual'), color: C[0], fmt: (v) => pct(v, 1), domain: [0, 1] }, { key: 'predicted', label: t('m.predicted'), color: C[1], fmt: (v) => pct(v, 1), dash: '5 4' }]} /></Card>
          <Card title={t('c.scatter')}><ScatterXY data={d.scatter} xLabel={t('m.actual')} yLabel={t('m.predicted')} fmt={(v) => money(v, 0)} /></Card>
        </div>
        <Estimator t={t} />
        <div className="grid g2">
          <Card title={t('c.modelCmp') + ': ' + t('k.late')}><DataTable rows={M.lateDelivery.comparison} columns={cmpCols(['Accuracy', 'Precision', 'Recall', 'F1'])} initialSort={{ key: 'Model', dir: 1 }} /><p className="hint" style={{ marginTop: 8 }}>{t('pred.pbiNote')}</p></Card>
          <Card title={t('c.modelCmp') + ': ' + t('k.real') + ' / ' + t('m.profit')}>
            <DataTable rows={M.daysShipping.comparison} columns={cmpCols(['R2', 'MSE', 'MAE'])} initialSort={{ key: 'Model', dir: 1 }} />
            <div style={{ height: 12 }} /><DataTable rows={M.benefit.comparison} columns={cmpCols(['R2', 'MSE', 'MAE'])} initialSort={{ key: 'Model', dir: 1 }} />
          </Card>
        </div>
        <Card title={t('c.riskCat')}><HBars data={d.lateByCategory} series={[{ key: 'predictedLate', label: t('m.predicted'), color: C[1], fmt: (v) => pct(v, 1) }, { key: 'actualLate', label: t('m.actual'), color: C[0], fmt: (v) => pct(v, 1) }]} labelW={150} /></Card>
      </>);
    }}</PageData>
  );
}
