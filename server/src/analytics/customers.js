import { D } from '../dataset.js';
import { byDict, sortBy, total, round } from './common.js';

export function customers(idx) {
  const c = D.c;
  const per = new Map(); // customer -> {orders:Set, sales, profit}
  for (let j = 0; j < idx.length; j++) {
    const i = idx[j]; let r = per.get(c.customerId[i]);
    if (!r) { r = { orders: new Set(), net: 0, profit: 0 }; per.set(c.customerId[i], r); }
    r.orders.add(c.orderId[i]); r.net += c.net[i]; r.profit += c.profit[i];
  }
  const list = [...per.entries()].map(([id, r]) => ({ id, orders: r.orders.size, net: r.net, profit: r.profit }));
  list.sort((a, b) => b.net - a.net);
  const totalNet = list.reduce((s, x) => s + x.net, 0) || 1;
  const topShare = (p) => list.slice(0, Math.max(1, Math.ceil(list.length * p))).reduce((s, x) => s + x.net, 0) / totalNet;
  const freqBuckets = [['1', 1, 1], ['2', 2, 2], ['3', 3, 3], ['4-5', 4, 5], ['6-9', 6, 9], ['10+', 10, 1e9]];
  const frequency = freqBuckets.map(([name, a, b]) => ({ name, customers: list.filter((x) => x.orders >= a && x.orders <= b).length }));
  const repeat = list.filter((x) => x.orders > 1).length;
  const kp = total(idx);
  const st = byDict(idx, 'custState', { customers: true });
  return {
    kpis: {
      customers: list.length, orders: kp.orders, ordersPerCustomer: round(kp.orders / (list.length || 1)),
      salesPerCustomer: round(totalNet / (list.length || 1)), repeatRate: round(repeat / (list.length || 1), 4),
      top10Share: round(topShare(0.1), 4), top20Share: round(topShare(0.2), 4), profitPerCustomer: round(kp.profit / (list.length || 1)),
    },
    bySegment: sortBy(byDict(idx, 'segment', { orders: true, customers: true }), 'sales'),
    frequency,
    topCustomers: list.slice(0, 10).map((x) => ({ id: x.id, orders: x.orders, net: round(x.net), profit: round(x.profit) })),
    countries: sortBy(byDict(idx, 'country', { orders: true, customers: true }), 'sales'),
    custStates: sortBy(st, 'sales').slice(0, 12),
    byMarket: sortBy(byDict(idx, 'market', { orders: true, customers: true }), 'sales'),
  };
}
