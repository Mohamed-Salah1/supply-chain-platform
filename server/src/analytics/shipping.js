import { D } from '../dataset.js';
import { byDict, groupAgg, metrics, sortBy, total, timeline } from './common.js';

export function shipping(idx) {
  const ns = D.dicts.shipMode.length, nm = D.dicts.market.length;
  const hg = groupAgg(idx, (i) => D.c.market[i] * ns + D.c.shipMode[i], nm * ns);
  const heatmap = [];
  for (let a = 0; a < nm; a++) for (let b = 0; b < ns; b++) {
    const k = a * ns + b; if (hg.A.items[k]) heatmap.push({ market: D.dicts.market[a], shipMode: D.dicts.shipMode[b], ...metrics(hg, k) });
  }
  // delay histogram (real - scheduled), clamped to -2..4
  const lo = -2, hi = 4;
  const dg = groupAgg(idx, (i) => Math.max(lo, Math.min(hi, D.c.daysReal[i] - D.c.daysSched[i])) - lo, hi - lo + 1);
  const delayDist = Array.from({ length: hi - lo + 1 }, (_, k) => ({ name: k + lo <= lo ? `≤${lo}` : k + lo >= hi ? `≥${hi}` : String(k + lo), delay: k + lo, items: dg.A.items[k] }));
  // late % by scheduled days
  const sg = groupAgg(idx, D.c.daysSched, 8);
  const bySched = [];
  for (let k = 0; k < 8; k++) if (sg.A.items[k]) bySched.push({ name: `${k}d`, days: k, ...metrics(sg, k) });
  // delivery status by distinct orders
  const delStatus = byDict(idx, 'delStatus', { orders: true });
  const ordStatus = byDict(idx, 'ordStatus', { orders: true });
  const kp = total(idx, { orders: true });
  const ds = Object.fromEntries(delStatus.map((d) => [d.name, d.items]));
  const items = kp.items || 1;
  return {
    kpis: { ...kp, onTimeRate: +(((ds['SHIPPING ON TIME'] || 0) / items).toFixed(4)), advanceRate: +(((ds['ADVANCE SHIPPING'] || 0) / items).toFixed(4)) },
    byShipMode: sortBy(byDict(idx, 'shipMode'), 'lateRate'),
    categories: byDict(idx, 'category'),
    byMarket: sortBy(byDict(idx, 'market'), 'cancelRate'),
    byRegion: sortBy(byDict(idx, 'region'), 'lateRate'),
    byDepartment: sortBy(byDict(idx, 'department'), 'lateRate'),
    byPayType: byDict(idx, 'payType'),
    delStatus: sortBy(delStatus, 'orders'), ordStatus: sortBy(ordStatus, 'orders'),
    trend: timeline(idx), delayDist, bySched, heatmap,
  };
}
