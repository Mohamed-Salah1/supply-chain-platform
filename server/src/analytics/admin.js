import { D } from '../dataset.js';
import { select, scopeIsEmpty } from '../query.js';
import { byDict, total, sortBy } from './common.js';
import { store } from '../store/index.js';

export function scopeSummary(scope) {
  if (scopeIsEmpty(scope)) return 'All data';
  const L = { markets: 'Markets', regions: 'Regions', countries: 'Countries', departments: 'Departments', categories: 'Categories', segments: 'Segments', shipModes: 'Shipping', years: 'Years' };
  return Object.entries(scope).filter(([, v]) => v?.length).map(([k, v]) => `${L[k]}: ${v.join(', ')}`).join(' · ');
}

export function coverage(scope) {
  const idx = select(scope, {});
  const t = total(idx);
  return { rows: idx.length, totalRows: D.n, pct: idx.length / D.n, orders: t.orders, customers: t.customers, sales: t.sales, profit: t.profit,
    byMarket: sortBy(byDict(idx, 'market'), 'sales'), byYear: byDict(idx, 'year'), summary: scopeSummary(scope) };
}

export async function adminOverview() {
  const day = 86400000;
  const all = await store.listUsers();
  const log = await store.auditSince(Date.now() - 30 * day);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const logins = []; 
  for (let k = 13; k >= 0; k--) {
    const from = today.getTime() - k * day, to = from + day;
    const ev = log.filter((e) => e.t >= from && e.t < to);
    logins.push({ date: new Date(from).toISOString().slice(5, 10), logins: ev.filter((e) => e.type === 'login').length, failed: ev.filter((e) => e.type === 'login_failed').length, views: ev.filter((e) => e.type === 'view').length, exports: ev.filter((e) => e.type === 'export').length });
  }
  const views = {};
  log.filter((e) => e.type === 'view').forEach((e) => { views[e.detail?.page] = (views[e.detail?.page] || 0) + 1; });
  const perUser = {};
  log.forEach((e) => { if (e.userId) perUser[e.userId] = (perUser[e.userId] || 0) + 1; });
  const markets = D.dicts.market;
  const matrix = all.map((u) => {
    const idx = select(u.role === 'admin' ? {} : u.scope, {});
    const g = byDict(idx, 'market');
    const m = Object.fromEntries(g.map((x) => [x.name, x.sales]));
    return { id: u.id, name: u.name, role: u.role, active: u.active, rows: idx.length, pct: idx.length / D.n, markets: markets.map((mk) => m[mk] || 0), summary: u.role === 'admin' ? 'All data' : scopeSummary(u.scope) };
  });
  return {
    totals: { users: all.length, active: all.filter((u) => u.active).length, admins: all.filter((u) => u.role === 'admin').length, restricted: all.filter((u) => u.role !== 'admin' && !scopeIsEmpty(u.scope)).length,
      failed24h: log.filter((e) => e.type === 'login_failed' && e.t > Date.now() - day).length, denied24h: log.filter((e) => e.type === 'access_denied' && e.t > Date.now() - day).length },
    byRole: ['admin', 'manager', 'analyst', 'viewer'].map((r) => ({ name: r, count: all.filter((u) => u.role === r).length })),
    activity: logins,
    pageViews: Object.entries(views).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    topUsers: all.map((u) => ({ id: u.id, name: u.name, events: perUser[u.id] || 0 })).sort((a, b) => b.events - a.events).slice(0, 6),
    marketsList: markets, matrix,
    dataset: { rows: D.n, from: D.dateRange.from, to: D.dateRange.to, markets: markets.length, products: D.dicts.product.length, countries: D.dicts.country.length },
  };
}
