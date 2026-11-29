import * as db from '../db.js';
import { TABLE, where } from '../query.js';
import { byDict, sortBy, total, round } from './common.js';

export async function customers(sel) {
  const params = [];
  const w = where(sel, params);
  const [perRows, kp, st, bySegment, countries, byMarket] = await Promise.all([
    db.query(`select customer_id::float8 id, count(distinct order_id)::int orders, sum(order_item_total)::float8 net, sum(benefit_per_order)::float8 profit
              from ${TABLE} where ${w} group by customer_id`, params),
    total(sel),
    byDict(sel, 'custState', { customers: true }),
    byDict(sel, 'segment', { orders: true, customers: true }),
    byDict(sel, 'country', { orders: true, customers: true }),
    byDict(sel, 'market', { orders: true, customers: true }),
  ]);
  const list = perRows.rows.map((r) => ({ id: r.id, orders: r.orders, net: r.net, profit: r.profit }));
  list.sort((a, b) => b.net - a.net || a.id - b.id);
  const totalNet = list.reduce((s, x) => s + x.net, 0) || 1;
  const topShare = (p) => list.slice(0, Math.max(1, Math.ceil(list.length * p))).reduce((s, x) => s + x.net, 0) / totalNet;
  const freqBuckets = [['1', 1, 1], ['2', 2, 2], ['3', 3, 3], ['4-5', 4, 5], ['6-9', 6, 9], ['10+', 10, 1e9]];
  const frequency = freqBuckets.map(([name, a, b]) => ({ name, customers: list.filter((x) => x.orders >= a && x.orders <= b).length }));
  const repeat = list.filter((x) => x.orders > 1).length;
  return {
    kpis: {
      customers: list.length, orders: kp.orders, ordersPerCustomer: round(kp.orders / (list.length || 1)),
      salesPerCustomer: round(totalNet / (list.length || 1)), repeatRate: round(repeat / (list.length || 1), 4),
      top10Share: round(topShare(0.1), 4), top20Share: round(topShare(0.2), 4), profitPerCustomer: round(kp.profit / (list.length || 1)),
    },
    bySegment: sortBy(bySegment, 'sales'), frequency,
    topCustomers: list.slice(0, 10).map((x) => ({ id: x.id, orders: x.orders, net: round(x.net), profit: round(x.profit) })),
    countries: sortBy(countries, 'sales'), custStates: sortBy(st, 'sales').slice(0, 12), byMarket: sortBy(byMarket, 'sales'),
  };
}
