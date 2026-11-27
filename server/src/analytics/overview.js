import { D } from '../dataset.js';
import { total, byDict, timeline, groupAgg, metrics, sortBy } from './common.js';

export function overview(idx) {
  const wd = groupAgg(idx, (i) => (D.c.day[i] + 5) % 7, 7, { orders: true });
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name, k) => ({ name, ...metrics(wd, k) }));
  const prod = byDict(idx, 'product');
  prod.forEach((p) => { p.category = String(D.dicts.category[D.productCategory[D.dicts.product.indexOf(p.name)]]); });
  return {
    kpis: total(idx),
    timeline: timeline(idx, { orders: true }),
    topProducts: sortBy(prod, 'sales').slice(0, 10),
    byMarket: sortBy(byDict(idx, 'market', { orders: true }), 'sales'),
    byCategory: sortBy(byDict(idx, 'category'), 'sales'),
    byDepartment: sortBy(byDict(idx, 'department'), 'sales'),
    bySegment: sortBy(byDict(idx, 'segment', { orders: true }), 'sales'),
    byPayType: sortBy(byDict(idx, 'payType'), 'sales'),
    weekdays,
  };
}
