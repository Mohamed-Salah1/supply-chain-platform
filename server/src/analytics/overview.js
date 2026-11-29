import { total, byDict, timeline, groupAgg, metrics, sortBy } from './common.js';

export async function overview(sel) {
  const [kpis, tl, prod, byMarket, byCategory, byDepartment, bySegment, byPayType, wd] = await Promise.all([
    total(sel), timeline(sel, { orders: true }),
    byDict(sel, 'product', { extra: ['min(category_name) as category'] }),
    byDict(sel, 'market', { orders: true }), byDict(sel, 'category'), byDict(sel, 'department'), byDict(sel, 'segment', { orders: true }), byDict(sel, 'payType'),
    groupAgg(sel, ['wd'], { orders: true }),
  ]);
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name, k) => {
    const r = wd.find((x) => Number(x.k0) === k);
    return { name, ...metrics(r || { orders: 0 }) };
  });
  return {
    kpis, timeline: tl, topProducts: sortBy(prod, 'sales').slice(0, 10),
    byMarket: sortBy(byMarket, 'sales'), byCategory: sortBy(byCategory, 'sales'), byDepartment: sortBy(byDepartment, 'sales'),
    bySegment: sortBy(bySegment, 'sales'), byPayType: sortBy(byPayType, 'sales'), weekdays,
  };
}
