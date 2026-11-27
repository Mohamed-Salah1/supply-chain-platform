import { useT } from '../i18n/index.jsx';
import { useAnalytics, useFilters } from '../lib/filters.jsx';
import { useReportRows } from '../lib/rows.js';
import { compact, money, int, pct, titleCase } from '../lib/format.js';
import { Card, Kpi, PageData } from '../components/ui.jsx';
import { Donut, HBars, VBars, Trend, HeatGrid, C } from '../components/charts.jsx';
import DataTable from '../components/DataTable.jsx';

export default function Sales() {
  const { t } = useT(); const st = useAnalytics('sales'); const { filters, toggle } = useFilters();
  useReportRows(st.rows);
  return (
    <PageData state={st}>{(d) => {
      const k = d.kpis;
      const cats = d.categories;
      const byProfit = [...cats].sort((a, b) => b.profit - a.profit).slice(0, 10);
      let cum = 0; const totalS = cats.reduce((s, c) => s + c.sales, 0) || 1;
      const pareto = cats.slice(0, 12).map((c) => { cum += c.sales; return { name: c.name, share: c.sales / totalS, cum: cum / totalS }; });
      const mk = [...new Set(d.matrix.map((x) => x.market))], sg = [...new Set(d.matrix.map((x) => x.segment))];
      const money1 = (v) => money(v, 1);
      return (<>
        <div className="kpis">
          <Kpi label={t('k.sales')} value={money(k.sales)} />
          <Kpi label={t('k.profit')} value={money(k.profit)} tone={k.profit < 0 ? 'bad' : ''} />
          <Kpi label={t('k.cost')} value={money(k.cost)} />
          <Kpi label={t('k.margin')} value={pct(k.margin)} />
          <Kpi label={t('k.loss')} value={pct(k.lossShare)} sub={`${money(k.lossAmt)}`} tone="bad" />
          <Kpi label={t('k.discount')} value={pct(k.avgDiscount)} />
        </div>
        <Card title={t('c.regionSPC')}><VBars rotate height={330} data={d.byRegion} nameFmt={titleCase} onSelect={(n) => toggle('region', n)} series={[
          { key: 'sales', label: t('m.sales'), color: C[0], fmt: money1, axisFmt: (v) => compact(v, 0) }, { key: 'profit', label: t('m.profit'), color: C[1], fmt: money1 }, { key: 'cost', label: t('m.cost'), color: C[2], fmt: money1 }]} /></Card>
        <div className="grid g2">
          <Card title={t('c.topCatProfit')}><HBars data={byProfit} onSelect={(n) => toggle('category', n)} selected={filters.category || []} series={[{ key: 'profit', label: t('m.profit'), color: C[1], fmt: money1 }]} /></Card>
          <Card title={t('c.topCatSales')}><HBars data={cats.slice(0, 10)} onSelect={(n) => toggle('category', n)} selected={filters.category || []} series={[{ key: 'sales', label: t('m.sales'), color: C[0], fmt: money1 }]} /></Card>
        </div>
        <div className="grid g21">
          <Card title={t('c.discount')}><VBars data={d.discount} height={250} labels series={[{ key: 'margin', label: t('m.margin'), color: C[0], fmt: (v) => pct(v, 1) }]} /></Card>
          <Card title={t('c.segment')}><Donut data={d.bySegment} valueKey="sales" fmt={(v) => money(v)} center={money(k.sales)} onSelect={(n) => toggle('segment', n)} selected={filters.segment || []} /></Card>
        </div>
        <div className="grid g2">
          <Card title={t('c.quarterly')}><VBars data={d.quarterly} rotate height={270} series={[{ key: 'sales', label: t('m.sales'), color: C[0], fmt: money1, axisFmt: (v) => compact(v, 0) }, { key: 'profit', label: t('m.profit'), color: C[1], fmt: money1 }]} /></Card>
          <Card title={t('c.pareto')}><Trend data={pareto} xKey="name" height={270} xFmt={(v) => titleCase(v).slice(0, 10)} xEvery={0} series={[{ key: 'cum', label: t('m.cum'), color: C[3], fmt: (v) => pct(v, 0), axisFmt: (v) => pct(v, 0), domain: [0, 1] }, { key: 'share', label: t('m.share'), color: C[0], fmt: (v) => pct(v, 1) }]} refY={0.8} /></Card>
        </div>
        <div className="grid g2">
          <Card title={t('c.matrix')}><HeatGrid rows={mk} cols={sg} ramp="seq" min={0} max={Math.max(0.2, ...d.matrix.map((x) => x.margin))} get={(r, c) => { const x = d.matrix.find((m) => m.market === r && m.segment === c); return x && { v: x.margin, label: pct(x.margin, 1), sub: money(x.profit, 1) }; }} /></Card>
          <Card title={t('c.lossCat')}><HBars data={d.topLossCategories.map((c) => ({ ...c, loss: Math.abs(c.lossAmt) }))} series={[{ key: 'loss', label: t('m.lossAmt'), color: C[3], fmt: money1 }]} /></Card>
        </div>
        <div className="grid g2">
          <Card title={t('c.deptMargin')}><HBars data={[...d.byDepartment].sort((a, b) => b.margin - a.margin)} series={[{ key: 'margin', label: t('m.margin'), color: C[0], fmt: (v) => pct(v, 1) }]} onSelect={(n) => toggle('department', n)} /></Card>
          <Card title={t('c.payType')}><Donut data={d.byPayType} valueKey="sales" fmt={(v) => money(v)} onSelect={(n) => toggle('payType', n)} selected={filters.payType || []} /></Card>
        </div>
        <Card title={t('c.products')}><DataTable dense limit={15} rows={d.products} initialSort={{ key: 'sales', dir: -1 }} columns={[
          { key: 'name', label: t('m.product'), fmt: titleCase }, { key: 'category', label: t('m.category'), fmt: titleCase },
          { key: 'sales', label: t('m.sales'), align: 'r', bar: 'var(--s1)', fmt: (v) => money(v, 1) }, { key: 'profit', label: t('m.profit'), align: 'r', fmt: (v) => money(v, 1) },
          { key: 'margin', label: t('m.margin'), align: 'r', fmt: (v) => pct(v, 1) }, { key: 'qty', label: t('m.qty'), align: 'r', fmt: int }, { key: 'lateRate', label: t('m.late'), align: 'r', fmt: (v) => pct(v, 1) }]} /></Card>
      </>);
    }}</PageData>
  );
}
