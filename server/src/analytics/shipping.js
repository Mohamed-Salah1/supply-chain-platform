import { byDict, groupAgg, metrics, sortBy, total, timeline } from './common.js';

export async function shipping(sel) {
  const lo = -2, hi = 4;
  const [hg, dg, sg, delStatus, ordStatus, kp, byShipMode, categories, byMarket, byRegion, byDepartment, byPayType, trend] = await Promise.all([
    groupAgg(sel, ['market', 'shipping_mode']),
    groupAgg(sel, [`greatest(${lo}, least(${hi}, days_shipping_real - days_shipping_scheduled))::int`]),
    groupAgg(sel, ['days_shipping_scheduled']),
    byDict(sel, 'delStatus', { orders: true }), byDict(sel, 'ordStatus', { orders: true }),
    total(sel, { orders: true }),
    byDict(sel, 'shipMode'), byDict(sel, 'category'), byDict(sel, 'market'), byDict(sel, 'region'), byDict(sel, 'department'), byDict(sel, 'payType'),
    timeline(sel),
  ]);
  const heatmap = hg.sort((a, b) => String(a.k0).localeCompare(String(b.k0)) || String(a.k1).localeCompare(String(b.k1)))
    .map((r) => ({ market: r.k0, shipMode: r.k1, ...metrics(r) }));
  // delay histogram (real - scheduled), clamped to -2..4
  const delayDist = Array.from({ length: hi - lo + 1 }, (_, k) => {
    const r = dg.find((x) => Number(x.k0) === k + lo);
    return { name: k + lo <= lo ? `≤${lo}` : k + lo >= hi ? `≥${hi}` : String(k + lo), delay: k + lo, items: r ? r.items : 0 };
  });
  // late % by scheduled days (0..7)
  const bySched = sg.filter((r) => r.k0 >= 0 && r.k0 < 8).sort((a, b) => a.k0 - b.k0).map((r) => ({ name: `${r.k0}d`, days: r.k0, ...metrics(r) }));
  const ds = Object.fromEntries(delStatus.map((d) => [d.name, d.items]));
  const items = kp.items || 1;
  return {
    kpis: { ...kp, onTimeRate: +(((ds['SHIPPING ON TIME'] || 0) / items).toFixed(4)), advanceRate: +(((ds['ADVANCE SHIPPING'] || 0) / items).toFixed(4)) },
    byShipMode: sortBy(byShipMode, 'lateRate'), categories, byMarket: sortBy(byMarket, 'cancelRate'),
    byRegion: sortBy(byRegion, 'lateRate'), byDepartment: sortBy(byDepartment, 'lateRate'), byPayType,
    delStatus: sortBy(delStatus, 'orders'), ordStatus: sortBy(ordStatus, 'orders'),
    trend, delayDist, bySched, heatmap,
  };
}
