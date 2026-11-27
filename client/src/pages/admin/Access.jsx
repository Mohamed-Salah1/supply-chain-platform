import { useT } from '../../i18n/index.jsx';
import { Card, Loading, ErrorState } from '../../components/ui.jsx';
import { HeatGrid } from '../../components/charts.jsx';
import DataTable from '../../components/DataTable.jsx';
import { pct, titleCase, money } from '../../lib/format.js';
import { useAdminData } from './useAdmin.js';

export default function Access() {
  const { t } = useT(); const r = useAdminData('/admin/overview');
  if (r.error) return <ErrorState message={r.error} />;
  if (!r.data) return <Loading />;
  const { matrix, marketsList } = r.data;
  const colMax = marketsList.map((_, i) => Math.max(...matrix.map((u) => u.markets[i]), 1));
  const byName = Object.fromEntries(matrix.map((u) => [u.name, u]));
  return (
    <div className="grid">
      <Card title={t('ad.m.title')} note={t('ad.m.note')}>
        <HeatGrid rows={matrix.map((u) => u.name)} cols={marketsList} ramp="seq" rowLabelW={150} rowFmt={(n) => n} get={(name, mk) => {
          const u = byName[name]; const i = marketsList.indexOf(mk); const share = u.markets[i] / colMax[i];
          return { v: share, label: pct(share, 0), sub: money(u.markets[i], 1) };
        }} />
      </Card>
      <Card title={t('ad.m.coverage')}>
        <DataTable rows={matrix.map((u) => ({ ...u, role: u.role }))} initialSort={{ key: 'pct', dir: -1 }} columns={[
          { key: 'name', label: t('ad.u.user') }, { key: 'role', label: t('ad.u.role'), fmt: (v) => t('ad.role.' + v) },
          { key: 'pct', label: t('ad.m.rows'), align: 'r', bar: 'var(--s1)', fmt: (v) => pct(v, 1) },
          { key: 'summary', label: t('ad.m.scope'), fmt: (v) => <span className="ad-scope" style={{ display: 'block' }}>{v === 'All data' ? t('ad.full') : v.split(' · ').map((s) => titleCase(s)).join(' · ')}</span> }]} />
      </Card>
    </div>
  );
}
