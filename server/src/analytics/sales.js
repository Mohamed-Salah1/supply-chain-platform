import { byDict, groupAgg, metrics, sortBy, total } from './common.js';

export async function sales(sel) {
  const buckets = 6; // discount buckets 0-4%, 5-9%, ... 25%+
  const [dg, qg, mg, kpis, byRegion, cats, bySegment, byDepartment, byPayType, prod] = await Promise.all([
    groupAgg(sel, [`least(${buckets - 1}, floor(discount_rate * 100 / 5 + 1e-6))::int`]),
    groupAgg(sel, ['yr * 4 + qtr - 1']),
    groupAgg(sel, ['market', 'customer_segment']),
    total(sel, { orders: true }),
    byDict(sel, 'region'), byDict(sel, 'category'), byDict(sel, 'segment'), byDict(sel, 'department'), byDict(sel, 'payType'),
    byDict(sel, 'product', { extra: ['min(category_name) as category'] }),
  ]);
  const discount = dg.sort((a, b) => a.k0 - b.k0).map((r) => ({ name: `${r.k0 * 5}-${r.k0 * 5 + 4}%`, ...metrics(r) }));
  const quarterly = qg.sort((a, b) => a.k0 - b.k0).map((r) => ({ name: `${Math.floor(r.k0 / 4)} Q${(r.k0 % 4) + 1}`, ...metrics(r) }));
  const matrix = mg.sort((a, b) => String(a.k0).localeCompare(String(b.k0)) || String(a.k1).localeCompare(String(b.k1)))
    .map((r) => ({ market: r.k0, segment: r.k1, ...metrics(r) }));
  return {
    kpis, byRegion: sortBy(byRegion, 'sales'), categories: sortBy(cats, 'sales'), bySegment: sortBy(bySegment, 'sales'),
    byDepartment: sortBy(byDepartment, 'sales'), byPayType: sortBy(byPayType, 'sales'),
    discount, quarterly, matrix, products: sortBy(prod, 'sales'),
    topLossCategories: sortBy(cats.filter((c) => c.lossAmt < 0), 'lossAmt', 1).slice(0, 10),
  };
}
