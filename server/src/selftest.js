// Verifies KPIs against the Power BI report + RLS isolation on an in-memory Postgres. Run: npm run test -w server
process.env.DATABASE_URL = 'pglite://memory';
const { config } = await import('./config.js');
const db = await import('./db.js');
const { bundledRaw, dayToISO, loadDataset, D } = await import('./dataset.js');
const importer = await import('./importer.js');
const { initStore } = await import('./store/index.js');
const { select, countRows } = await import('./query.js');
const { total, byDict } = await import('./analytics/common.js');
const { predictive } = await import('./analytics/predictive.js');
const assert = (await import('node:assert/strict')).default;

await db.connect(); await db.migrate(); await initStore();
console.log('seeding the bundled sample into an in-memory Postgres...');
await importer.seedFromBundled(bundledRaw, dayToISO);
await loadDataset();
assert.equal(D.n, 180519);

const all = select({}, {});
const t = await total(all);
console.log('KPIs', { sales: t.sales, net: t.net, profit: t.profit, margin: t.margin, orders: t.orders, customers: t.customers, aov: t.aov, cancel: t.cancelRate, late: t.lateRate });
assert.equal(Math.round(t.sales / 1e4) / 100, 36.78); assert.equal(Math.round(t.profit / 1e4) / 100, 3.97);
assert.equal(t.orders, 65752); assert.equal(t.customers, 20652); assert.equal(Math.round(t.aov * 100) / 100, 502.71);
const p = await predictive(all); console.log('confusion', p.classification, 'days', p.days, 'benefit', p.benefit);
assert.deepEqual([p.classification.tn, p.classification.fp, p.classification.fn, p.classification.tp], [14396, 1912, 9032, 10764]);
// RLS: a Europe-scoped user must never see another market
const eu = await byDict(select({ markets: ['EUROPE'] }, {}), 'market');
assert.deepEqual(eu.map((x) => x.name), ['EUROPE']);
assert.equal(await countRows(select({ markets: ['EUROPE'] }, { market: ['LATAM'] })), 0, 'filter outside scope must return nothing');
const combo = await byDict(select({ markets: ['EUROPE'], years: [2017] }, { year: [2015, 2017] }), 'year');
assert.deepEqual(combo.map((x) => x.name), ['2017']);
// hostile input is only ever a bound parameter
assert.equal(await countRows(select({}, { market: ["x' or 1=1 --"] })), 0);
console.log('All checks passed - RLS isolation OK');
await db.close();
