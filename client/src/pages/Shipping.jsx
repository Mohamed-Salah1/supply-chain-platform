import { useT } from '../i18n/index.jsx';
import { useAnalytics, useFilters } from '../lib/filters.jsx';
import { useReportRows } from '../lib/rows.js';
import { dec, int, pct, shortYm, titleCase } from '../lib/format.js';
import { Card, Kpi, PageData } from '../components/ui.jsx';
import { Donut, HBars, VBars, Trend, HeatGrid, C } from '../components/charts.jsx';

export default function Shipping() {
  const { t } = useT(); const st = useAnalytics('shipping'); const { filters, toggle } = useFilters();
  useReportRows(st.rows);
  return (
    <PageData state={st}>{(d) => {
      const k = d.kpis; const p1 = (v) => pct(v, 1); const p2 = (v) => pct(v, 2);
      const mk = [...new Set(d.heatmap.map((x) => x.market))], sm = [...new Set(d.heatmap.map((x) => x.shipMode))];
      const cancelCat = [...d.categories].sort((a, b) => b.cancelRate - a.cancelRate).slice(0, 10);
      return (<>
        <div className="kpis">
          <Kpi label={t('k.sched')} value={dec(k.avgSched)} />
          <Kpi label={t('k.real')} value={dec(k.avgReal)} sub={t('s.lateVs', { v: (k.avgDelay >= 0 ? '+' : '') + dec(k.avgDelay) })} />
          <Kpi label={t('k.late')} value={p1(k.lateRate)} tone={k.lateRate > 0.5 ? 'bad' : ''} />
          <Kpi label={t('k.cancel')} value={p2(k.cancelRate)} sub={t('s.cancelSub')} />
          <Kpi label={t('k.ontime')} value={p1(k.onTimeRate + k.advanceRate)} tone="good" />
          <Kpi label={t('k.fraud')} value={p2(k.fraudRate)} />
        </div>
        <div className="grid g3">
          <Card title={t('c.lateMode')}><HBars data={d.byShipMode} onSelect={(n) => toggle('shipMode', n)} selected={filters.shipMode || []} series={[{ key: 'lateRate', label: t('m.late'), color: C[3], fmt: p1 }]} /></Card>
          <Card title={t('c.cancelCat')}><HBars data={cancelCat} onSelect={(n) => toggle('category', n)} selected={filters.category || []} series={[{ key: 'cancelRate', label: t('m.cancel'), color: C[0], fmt: p2 }]} labelW={130} /></Card>
          <Card title={t('c.cancelMarket')}><HBars data={d.byMarket} onSelect={(n) => toggle('market', n)} selected={filters.market || []} series={[{ key: 'cancelRate', label: t('m.cancel'), color: C[0], fmt: p2 }]} /></Card>
        </div>
        <div className="grid g21">
          <Card title={t('c.schedReal')}><VBars data={d.byShipMode} nameFmt={titleCase} height={260} series={[{ key: 'avgSched', label: t('m.sched'), color: C[0], fmt: (v) => dec(v) }, { key: 'avgReal', label: t('m.real'), color: C[1], fmt: (v) => dec(v) }]} /></Card>
          <Card title={t('c.delStatus')}><Donut data={d.delStatus} valueKey="orders" fmt={int} center={int(k.orders)} centerSub={t('m.orders')} stack onSelect={(n) => toggle('delStatus', n)} selected={filters.delStatus || []} /></Card>
        </div>
        <Card title={t('c.heat')}><HeatGrid rows={mk} cols={sm} ramp="heat" min={0.3} max={1} rowLabelW={110} get={(r, c) => { const x = d.heatmap.find((h) => h.market === r && h.shipMode === c); return x && { v: x.lateRate, label: p1(x.lateRate), sub: `${int(x.items)}` }; }} /></Card>
        <div className="grid g2">
          <Card title={t('c.lateTrend')}><Trend data={d.trend} xFmt={shortYm} series={[{ key: 'lateRate', label: t('m.late'), color: C[3], fmt: p1, domain: [0, 1] }]} /></Card>
          <Card title={t('c.schedLate')}><VBars data={d.bySched} height={260} labels series={[{ key: 'lateRate', label: t('m.late'), color: C[3], fmt: (v) => pct(v, 0) }]} /></Card>
        </div>
        <div className="grid g2">
          <Card title={t('c.delayDist')}><VBars data={d.delayDist} height={240} series={[{ key: 'items', label: t('m.items'), color: C[2], fmt: int }]} /></Card>
          <Card title={t('c.lateRegion')}><HBars data={d.byRegion.slice(0, 12)} onSelect={(n) => toggle('region', n)} series={[{ key: 'lateRate', label: t('m.late'), color: C[3], fmt: p1 }]} /></Card>
        </div>
        <div className="grid g3">
          <Card title={t('c.ordStatus')}><HBars data={d.ordStatus} series={[{ key: 'orders', label: t('m.orders'), color: C[0], fmt: int }]} labelW={115} onSelect={(n) => toggle('ordStatus', n)} selected={filters.ordStatus || []} /></Card>
          <Card title={t('c.fraud')}><HBars data={[...d.byMarket].sort((a, b) => b.fraudRate - a.fraudRate)} series={[{ key: 'fraudRate', label: t('m.fraud'), color: C[4], fmt: p2 }]} /></Card>
          <Card title={t('c.lateDept')}><HBars data={d.byDepartment} series={[{ key: 'lateRate', label: t('m.late'), color: C[3], fmt: p1 }]} /></Card>
        </div>
      </>);
    }}</PageData>
  );
}
