import { D, models } from '../dataset.js';
import { round } from './common.js';

const div = (a, b) => (b ? a / b : 0);

export function predictive(idx) {
  const c = D.c;
  // NOTE: the late-delivery classifier has its own train/test split; the days & benefit regressors share another one.
  const cls = [], reg = [];
  for (let j = 0; j < idx.length; j++) { const i = idx[j]; if (c.pLate[i] >= 0) cls.push(i); if (c.pDays[i] >= 0) reg.push(i); }
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const i of cls) { const a = c.late[i], p = c.pLate[i]; if (a && p) tp++; else if (!a && p) fp++; else if (!a && !p) tn++; else fn++; }
  const nc = cls.length, nr = reg.length;
  let dSum = 0, dAE = 0, dSE = 0, bSum = 0, bAE = 0, bSE = 0;
  for (const i of reg) {
    dSum += c.daysReal[i]; const de = c.pDays[i] - c.daysReal[i]; dAE += Math.abs(de); dSE += de * de;
    bSum += c.profit[i]; const be = c.pBen[i] - c.profit[i]; bAE += Math.abs(be); bSE += be * be;
  }
  let dSST = 0, bSST = 0; const dMean = div(dSum, nr), bMean = div(bSum, nr);
  for (const i of reg) { dSST += (c.daysReal[i] - dMean) ** 2; bSST += (c.profit[i] - bMean) ** 2; }
  const precision = div(tp, tp + fp), recall = div(tp, tp + fn);

  const grpLate = (dim, minN = 1) => {
    const a = Array.from({ length: D.dicts[dim].length }, () => ({ n: 0, late: 0, pLate: 0 }));
    for (const i of cls) { const r = a[c[dim][i]]; r.n++; r.late += c.late[i]; r.pLate += c.pLate[i]; }
    return a.map((r, k) => ({ name: String(D.dicts[dim][k]), n: r.n, actualLate: round(div(r.late, r.n), 4), predictedLate: round(div(r.pLate, r.n), 4) })).filter((r) => r.n >= minN);
  };
  const grpDays = (dim) => {
    const a = Array.from({ length: D.dicts[dim].length }, () => ({ n: 0, real: 0, pDays: 0 }));
    for (const i of reg) { const r = a[c[dim][i]]; r.n++; r.real += c.daysReal[i]; r.pDays += c.pDays[i]; }
    return a.map((r, k) => ({ name: String(D.dicts[dim][k]), n: r.n, actualDays: round(div(r.real, r.n)), predictedDays: round(div(r.pDays, r.n)) })).filter((r) => r.n);
  };
  const mg = new Map();
  for (const i of cls) { const k = c.ym[i]; const r = mg.get(k) || { n: 0, late: 0, pLate: 0 }; r.n++; r.late += c.late[i]; r.pLate += c.pLate[i]; mg.set(k, r); }
  const monthly = [...mg.entries()].sort((a, b) => a[0] - b[0]).map(([k, r]) => ({ ym: `${D.baseYear + Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`, n: r.n, actual: round(div(r.late, r.n), 4), predicted: round(div(r.pLate, r.n), 4) }));
  const step = Math.max(1, Math.floor(nr / 500)); const scatter = [];
  for (let j = 0; j < nr && scatter.length < 500; j += step) { const i = reg[j]; scatter.push({ actual: round(c.profit[i]), predicted: round(c.pBen[i]) }); }
  return {
    classRows: nc, regRows: nr,
    classification: { tp, fp, tn, fn, accuracy: round(div(tp + tn, nc), 4), precision: round(precision, 4), recall: round(recall, 4), f1: round(div(2 * precision * recall, precision + recall), 4) },
    days: { r2: round(1 - div(dSE, dSST), 4), mae: round(div(dAE, nr), 3), mse: round(div(dSE, nr), 3) },
    benefit: { r2: round(1 - div(bSE, bSST), 4), mae: round(div(bAE, nr), 2), mse: round(div(bSE, nr), 1) },
    lateByMode: grpLate('shipMode'), lateByMarket: grpLate('market'), lateByCategory: grpLate('category', 60).sort((a, b) => b.predictedLate - a.predictedLate).slice(0, 12),
    daysByMode: grpDays('shipMode'), monthly, scatter, models,
  };
}

/** Empirical late-risk estimator for a shipping scenario, computed inside the caller's RLS scope. */
export function estimate(idx, { shipMode, daysSched, market, category }) {
  const c = D.c;
  const sm = D.dicts.shipMode.indexOf(shipMode), mk = market ? D.dicts.market.indexOf(market) : -1, ct = category ? D.dicts.category.indexOf(category) : -1;
  let n = 0, late = 0, base = 0, real = 0, profit = 0, pl = 0, pn = 0;
  for (let j = 0; j < idx.length; j++) {
    const i = idx[j];
    if (c.shipMode[i] !== sm || c.daysSched[i] !== Number(daysSched)) continue;
    if (mk >= 0 && c.market[i] !== mk) continue;
    if (ct >= 0 && c.category[i] !== ct) continue;
    n++; real += c.daysReal[i]; profit += c.profit[i];
    if (c.delStatus[i] !== D.dicts.delStatus.indexOf('SHIPPING CANCELED')) { base++; late += c.late[i]; }
    if (c.pLate[i] >= 0) { pn++; pl += c.pLate[i]; }
  }
  return { sample: n, lateRate: round(div(late, base), 4), avgRealDays: round(div(real, n)), avgProfit: round(div(profit, n)), modelLateRate: pn ? round(pl / pn, 4) : null, modelSample: pn };
}
