import { useT } from '../../i18n/index.jsx';
import { Card, Kpi, Loading, ErrorState } from '../../components/ui.jsx';
import { Donut, HBars, Trend, C } from '../../components/charts.jsx';
import { int } from '../../lib/format.js';
import { useAdminData } from './useAdmin.js';

export default function AdminOverview() {
  const { t } = useT(); const r = useAdminData('/admin/overview');
  if (r.error) return <ErrorState message={r.error} />;
  if (!r.data) return <Loading />;
  const d = r.data; const f = int;
  const views = d.pageViews.map((p) => ({ name: p.name, count: p.count }));
  return (
    <div className="grid">
      <div className="kpis">
        <Kpi label={t('ad.k.users')} value={d.totals.users} sub={`${d.totals.admins} ${t('ad.role.admin')}`} />
        <Kpi label={t('ad.k.active')} value={d.totals.active} tone="good" />
        <Kpi label={t('ad.k.restricted')} value={d.totals.restricted} />
        <Kpi label={t('ad.k.failed')} value={d.totals.failed24h} tone={d.totals.failed24h ? 'bad' : ''} />
        <Kpi label={t('ad.k.denied')} value={d.totals.denied24h} tone={d.totals.denied24h ? 'bad' : ''} />
      </div>
      <div className="grid g21">
        <Card title={t('ad.c.activity')}><Trend data={d.activity} xKey="date" xEvery={1} series={[
          { key: 'views', label: t('ad.s.views'), color: C[0], fmt: f }, { key: 'logins', label: t('ad.s.logins'), color: C[1], fmt: f },
          { key: 'failed', label: t('ad.s.failed'), color: C[3], fmt: f }, { key: 'exports', label: t('ad.s.exports'), color: C[2], fmt: f }]} /></Card>
        <Card title={t('ad.c.roles')}><Donut data={d.byRole.filter((x) => x.count)} valueKey="count" fmt={f} nameFmt={(n) => t('ad.role.' + n)} center={d.totals.users} stack /></Card>
      </div>
      <div className="grid g3">
        <Card title={t('ad.c.views')}>{views.length ? <HBars data={views} series={[{ key: 'count', label: t('ad.s.views'), color: C[0], fmt: f }]} nameFmt={(n) => t('nav.' + n)} /> : <p className="hint">{t('ad.noViews')}</p>}</Card>
        <Card title={t('ad.c.top')}><HBars data={d.topUsers} series={[{ key: 'events', label: t('ad.s.views'), color: C[1], fmt: f }]} nameFmt={(n) => n} /></Card>
        <Card title={t('ad.c.dataset')}><dl className="ad-ds">
          <dt>{t('ad.ds.rows')}</dt><dd>{f(d.dataset.rows)}</dd><dt>{t('ad.ds.range')}</dt><dd>{d.dataset.from} → {d.dataset.to}</dd>
          <dt>{t('ad.ds.markets')}</dt><dd>{d.dataset.markets}</dd><dt>{t('ad.ds.countries')}</dt><dd>{d.dataset.countries}</dd><dt>{t('ad.ds.products')}</dt><dd>{d.dataset.products}</dd></dl></Card>
      </div>
    </div>
  );
}
