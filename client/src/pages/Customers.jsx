import { useT } from '../i18n/index.jsx';
import { useAnalytics, useFilters } from '../lib/filters.jsx';
import { useReportRows } from '../lib/rows.js';
import { compact, dec, int, money, pct, titleCase } from '../lib/format.js';
import { Card, Kpi, PageData } from '../components/ui.jsx';
import { Donut, HBars, VBars, C } from '../components/charts.jsx';
import DataTable from '../components/DataTable.jsx';

export default function Customers() {
  const { t } = useT(); const st = useAnalytics('customers'); const { filters, toggle } = useFilters();
  useReportRows(st.rows);
  return (
    <PageData state={st}>{(d) => {
      const k = d.kpis; const m1 = (v) => money(v, 1);
      return (<>
        <div className="kpis">
          <Kpi label={t('k.customers')} value={int(k.customers)} />
          <Kpi label={t('k.ordersPerCust')} value={dec(k.ordersPerCustomer)} />
          <Kpi label={t('k.salesPerCust')} value={money(k.salesPerCustomer, 0)} sub={`${t('k.profitPerCust')}: ${money(k.profitPerCustomer, 0)}`} />
          <Kpi label={t('k.repeat')} value={pct(k.repeatRate, 1)} />
          <Kpi label={t('k.top10')} value={pct(k.top10Share, 1)} sub={`Top 20%: ${pct(k.top20Share, 1)}`} />
        </div>
        <div className="grid g2">
          <Card title={t('c.topCountries')}><HBars data={d.countries.slice(0, 15)} onSelect={(n) => toggle('country', n)} selected={filters.country || []} series={[{ key: 'sales', label: t('m.sales'), color: C[0], fmt: m1 }]} labelW={140} /></Card>
          <div className="grid">
            <Card title={t('c.custSegment')}><HBars data={d.bySegment} nameFmt={titleCase} series={[{ key: 'customers', label: t('m.customers'), color: C[2], fmt: int }]} /></Card>
            <Card title={t('c.freq')}><VBars data={d.frequency} height={220} labels series={[{ key: 'customers', label: t('m.customers'), color: C[0], fmt: int, axisFmt: (v) => compact(v, 0) }]} /></Card>
          </div>
        </div>
        <div className="grid g2">
          <Card title={t('c.salesMarket')}><Donut data={d.byMarket} valueKey="sales" fmt={m1} onSelect={(n) => toggle('market', n)} selected={filters.market || []} /></Card>
          <Card title={t('c.custStates')}><HBars data={d.custStates} series={[{ key: 'sales', label: t('m.sales'), color: C[1], fmt: m1 }]} nameFmt={(v) => v} /></Card>
        </div>
        <div className="grid g21">
          <Card title={t('c.countries')}><DataTable dense limit={15} rows={d.countries} initialSort={{ key: 'sales', dir: -1 }} columns={[
            { key: 'name', label: t('m.country'), fmt: titleCase }, { key: 'sales', label: t('m.sales'), align: 'r', bar: 'var(--s1)', fmt: m1 }, { key: 'profit', label: t('m.profit'), align: 'r', fmt: m1 },
            { key: 'margin', label: t('m.margin'), align: 'r', fmt: (v) => pct(v, 1) }, { key: 'customers', label: t('m.customers'), align: 'r', fmt: int }, { key: 'lateRate', label: t('m.late'), align: 'r', fmt: (v) => pct(v, 1) }, { key: 'cancelRate', label: t('m.cancel'), align: 'r', fmt: (v) => pct(v, 1) }]} /></Card>
          <Card title={t('c.topCustomers')}><DataTable dense rows={d.topCustomers} initialSort={{ key: 'net', dir: -1 }} columns={[
            { key: 'id', label: t('m.id') }, { key: 'orders', label: t('m.orders'), align: 'r' }, { key: 'net', label: t('k.net'), align: 'r', fmt: (v) => money(v, 1) }, { key: 'profit', label: t('m.profit'), align: 'r', fmt: (v) => money(v, 1) }]} /></Card>
        </div>
      </>);
    }}</PageData>
  );
}
