// Verifies KPIs against the Power BI report + RLS isolation. Run: npm run test -w server
import { D, loadDataset } from './dataset.js';
import { select } from './query.js';
import { total } from './analytics/common.js';
import { predictive } from './analytics/predictive.js';
import assert from 'node:assert/strict';

await loadDataset();
const bundled = D.source === 'bundled' && D.n === 180519;
const all = select({}, {});
const t = total(all);
console.log('KPIs', { sales: t.sales, net: t.net, profit: t.profit, margin: t.margin, orders: t.orders, customers: t.customers, aov: t.aov, cancel: t.cancelRate, late: t.lateRate });
assert.equal(Math.round(t.sales / 1e4) / 100, 36.78); assert.equal(Math.round(t.profit / 1e4) / 100, 3.97);
assert.equal(t.orders, 65752); assert.equal(t.customers, 20652); assert.equal(Math.round(t.aov * 100) / 100, 502.71);
const p = predictive(all); console.log('confusion', p.classification, p.days, p.benefit);
console.log('days',p.days,'benefit',p.benefit);
assert.deepEqual([p.classification.tn, p.classification.fp, p.classification.fn, p.classification.tp], [14396, 1912, 9032, 10764]);
// RLS: a Europe-scoped user must never see another market
const eu = select({ markets: ['EUROPE'] }, {});
assert.ok(eu.every((i) => D.dicts.market[D.c.market[i]] === 'EUROPE'));
const tryOther = select({ markets: ['EUROPE'] }, { market: ['LATAM'] });
assert.equal(tryOther.length, 0, 'filter outside scope must return nothing');
const combo = select({ markets: ['EUROPE'], years: [2017] }, { year: [2015, 2017] });
assert.ok(combo.length > 0 && combo.every((i) => D.dicts.year[D.c.year[i]] === 2017));
console.log('All checks passed - RLS isolation OK');
