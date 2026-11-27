import { useState } from 'react';
import { useT } from '../i18n/index.jsx';
import { useAnalytics, useFilters } from '../lib/filters.jsx';
import { useReportRows } from '../lib/rows.js';
import { compact, money, int, pct, dec, shortYm, monthNames, titleCase } from '../lib/format.js';
import { Card, Kpi, PageData } from '../components/ui.jsx';
import { Donut, HBars, Trend, VBars, C } from '../components/charts.jsx';

export default function Overview() {
  const { t } = useT(); const st = useAnalytics('overview'); const { filters, toggle } = useFilters();
  useReportRows(st.rows);
  const [mode, setMode] = useState('timeline');
  return (
    <PageData state={st}>{(d) => {
      const k = d.kpis;
      const years = [...new Set(d.timeline.map((x) => x.ym.slice(0, 4)))];
      const season = monthNames.map((m, i) => { const r = { name: m }; years.forEach((y) => { const f = d.timeline.find((x) => x.ym === `${y}-${String(i + 1).padStart(2, '0')}`); if (f) r['y' + y] = f.sales; }); return r; });
      const topM = d.byMarket[0], topC = d.byCategory[0];
      return (<>
        <div className="kpis">
          <Kpi label={t('k.sales')} value={money(k.sales)} sub={`${t('k.net')}: ${money(k.net)}`} />
          <Kpi label={t('k.profit')} value={money(k.profit)} sub={`${t('k.cost')}: ${money(k.cost)}`} tone={k.profit < 0 ? 'bad' : ''} />
          <Kpi label={t('k.margin')} value={pct(k.margin, 1)} sub={t('s.vsMargin', { v: pct(k.margin, 1) })} />
          <Kpi label={t('k.orders')} value={compact(k.orders, 1)} sub={`${int(k.items)} ${t('k.items')}`} />
          <Kpi label={t('k.customers')} value={compact(k.customers, 1)} sub={`${int(k.qty)} ${t('k.units')}`} />
          <Kpi label={t('k.aov')} value={dec(k.aov)} sub={`${t('k.discount')}: ${pct(k.avgDiscount, 1)}`} />
        </div>
        <div className="grid g2">
          <div className="insight"><b>{titleCase(topM.name)}</b><span>{pct(topM.sales / k.sales, 1)} · {money(topM.sales)} {t('k.sales')}</span></div>
          <div className="insight"><b>{titleCase(topC.name)}</b><span>{pct(topC.sales / k.sales, 1)} · {money(topC.sales)} {t('k.sales')}</span></div>
        </div>
        <div className="grid g21">
          <Card title={mode === 'timeline' ? t('c.salesMonth') : t('c.seasonality')} actions={
            <div style={{ display: 'flex', gap: 6 }}>{['timeline', 'season'].map((m) => <button key={m} className={`btn sm ${mode === m ? 'primary' : ''}`} onClick={() => setMode(m)}>{m === 'timeline' ? t('c.tl') : t('c.sn')}</button>)}</div>}>
            {mode === 'timeline'
              ? <Trend data={d.timeline} series={[{ key: 'sales', label: t('m.sales'), color: C[0], fmt: (v) => money(v), axisFmt: (v) => compact(v, 1) }, { key: 'profit', label: t('m.profit'), color: C[1], fmt: (v) => money(v), axisFmt: (v) => compact(v, 1) }]} xFmt={shortYm} area />
              : <Trend data={season} xKey="name" xEvery={0} series={years.map((y, i) => ({ key: 'y' + y, label: y, color: C[i], fmt: (v) => money(v), axisFmt: (v) => compact(v, 1) }))} />}
          </Card>
          <Card title={t('c.topProducts')}><HBars data={d.topProducts} series={[{ key: 'sales', label: t('m.sales'), color: C[0], fmt: (v) => money(v, 1) }]} labelW={215} /></Card>
        </div>
        <div className="grid g2">
          <Card title={t('c.salesMarket')}><VBars data={d.byMarket} height={270} nameFmt={titleCase} onSelect={(n) => toggle('market', n)} selected={filters.market || []} labels series={[{ key: 'sales', label: t('m.sales'), color: C[0], fmt: (v) => money(v, 1), axisFmt: (v) => compact(v, 0) }]} /></Card>
          <Card title={t('c.salesCat')}><Donut data={d.byCategory} valueKey="sales" fmt={(v) => money(v)} center={money(k.sales)} centerSub={t('m.sales')} onSelect={(n) => toggle('category', n)} selected={filters.category || []} /></Card>
        </div>
        <div className="grid g3">
          <Card title={t('c.weekday')}><VBars data={d.weekdays} height={220} series={[{ key: 'orders', label: t('m.orders'), color: C[2], fmt: (v) => int(v), axisFmt: (v) => compact(v, 0) }]} /></Card>
          <Card title={t('c.salesDept')}><HBars data={d.byDepartment} series={[{ key: 'sales', label: t('m.sales'), color: C[0], fmt: (v) => money(v, 1) }]} rowH={24} /></Card>
          <Card title={t('c.payType')}><Donut data={d.byPayType} valueKey="sales" fmt={(v) => money(v)} onSelect={(n) => toggle('payType', n)} selected={filters.payType || []} stack /></Card>
        </div>
      </>);
    }}</PageData>
  );
}
