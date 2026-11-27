import { D } from '../dataset.js';
import { byDict, groupAgg, metrics, sortBy, total } from './common.js';

export function sales(idx) {
  // discount buckets (0-4%, 5-9%, ...)
  const buckets = 6;
  const dg = groupAgg(idx, (i) => Math.min(buckets - 1, Math.floor(D.c.discount[i] * 100 / 5 + 1e-6)), buckets);
  const discount = Array.from({ length: buckets }, (_, k) => ({ name: `${k * 5}-${k * 5 + 4}%`, ...metrics(dg, k) })).filter((x) => x.items);
  // quarterly
  const qg = groupAgg(idx, D.c.qk, D.years * 4);
  const quarterly = [];
  for (let k = 0; k < D.years * 4; k++) if (qg.A.items[k]) quarterly.push({ name: `${D.baseYear + Math.floor(k / 4)} Q${(k % 4) + 1}`, ...metrics(qg, k) });
  // market x segment margin matrix
  const nm = D.dicts.market.length, ns = D.dicts.segment.length;
  const mg = groupAgg(idx, (i) => D.c.market[i] * ns + D.c.segment[i], nm * ns);
  const matrix = [];
  for (let a = 0; a < nm; a++) for (let b = 0; b < ns; b++) {
    const k = a * ns + b; if (mg.A.items[k]) matrix.push({ market: D.dicts.market[a], segment: D.dicts.segment[b], ...metrics(mg, k) });
  }
  const prod = byDict(idx, 'product');
  prod.forEach((p) => { p.category = String(D.dicts.category[D.productCategory[D.dicts.product.indexOf(p.name)]]); });
  const cats = byDict(idx, 'category');
  return {
    kpis: total(idx, { orders: true }),
    byRegion: sortBy(byDict(idx, 'region'), 'sales'),
    categories: sortBy(cats, 'sales'),
    bySegment: sortBy(byDict(idx, 'segment'), 'sales'),
    byDepartment: sortBy(byDict(idx, 'department'), 'sales'),
    byPayType: sortBy(byDict(idx, 'payType'), 'sales'),
    discount, quarterly, matrix,
    products: sortBy(prod, 'sales'),
    topLossCategories: sortBy(cats.filter((c) => c.lossAmt < 0), 'lossAmt', 1).slice(0, 10),
  };
}
