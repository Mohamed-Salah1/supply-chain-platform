import * as db from '../db.js';
import { models } from '../dataset.js';
import { TABLE, COL, where } from '../query.js';
import { round, monthLabel } from './common.js';

const div = (a, b) => (b ? a / b : 0);
const n = (x) => Number(x) || 0;

/** Model quality + predicted-vs-actual breakdowns, computed in SQL inside the caller's RLS scope. */
export async function predictive(sel) {
  const params = [];
  const w = where(sel, params);
  const CLS = `${w} and pred_late is not null`; // rows scored by the late-delivery classifier
  const REG = `${w} and pred_days is not null`; // rows scored by the days / benefit regressors
  const q = async (sql) => (await db.query(sql, params)).rows;
  const grp = (dim, cond, agg) => q(`select ${COL[dim]} k, count(*)::int n, ${agg} from ${TABLE} where ${cond} group by ${COL[dim]}`);

  const [[c], [r], lateMode, lateMarket, lateCat, daysMode, monthlyRows, scatterRows] = await Promise.all([
    q(`select count(*)::int n, (count(*) filter (where late_delivery_risk = 1 and pred_late = 1))::int tp, (count(*) filter (where late_delivery_risk = 0 and pred_late = 1))::int fp,
        (count(*) filter (where late_delivery_risk = 0 and pred_late = 0))::int tn, (count(*) filter (where late_delivery_risk = 1 and pred_late = 0))::int fn
       from ${TABLE} where ${CLS}`),
    q(`select count(*)::int n,
        sum(days_shipping_real)::float8 d_sum, sum(days_shipping_real::float8 ^ 2) d_sq, sum(abs(pred_days::float8 - days_shipping_real)) d_ae, sum((pred_days::float8 - days_shipping_real) ^ 2) d_se,
        sum(benefit_per_order)::float8 b_sum, sum(benefit_per_order ^ 2) b_sq, sum(abs(coalesce(pred_benefit, 0)::float8 - benefit_per_order)) b_ae, sum((coalesce(pred_benefit, 0)::float8 - benefit_per_order) ^ 2) b_se
       from ${TABLE} where ${REG}`),
    grp('shipMode', CLS, 'sum(late_delivery_risk)::float8 late, sum(pred_late)::float8 pl'),
    grp('market', CLS, 'sum(late_delivery_risk)::float8 late, sum(pred_late)::float8 pl'),
    grp('category', CLS, 'sum(late_delivery_risk)::float8 late, sum(pred_late)::float8 pl'),
    grp('shipMode', REG, 'sum(days_shipping_real)::float8 real, sum(pred_days::float8) pd'),
    q(`select ym k, count(*)::int n, sum(late_delivery_risk)::float8 late, sum(pred_late)::float8 pl from ${TABLE} where ${CLS} group by ym order by ym`),
    // a stable pseudo-random sample of 500 points for the scatter plot
    q(`select benefit_per_order::float8 a, coalesce(pred_benefit, 0)::float8 p from ${TABLE} where ${REG} order by (order_item_id * 2654435761) % 1000003 limit 500`),
  ]);

  const tp = n(c.tp), fp = n(c.fp), tn = n(c.tn), fn = n(c.fn), nc = n(c.n), nr = n(r.n);
  const dSST = n(r.d_sq) - div(n(r.d_sum) ** 2, nr), bSST = n(r.b_sq) - div(n(r.b_sum) ** 2, nr);
  const precision = div(tp, tp + fp), recall = div(tp, tp + fn);
  const late = (rows, minN = 1) => rows.map((x) => ({ name: String(x.k), n: x.n, actualLate: round(div(n(x.late), x.n), 4), predictedLate: round(div(n(x.pl), x.n), 4) }))
    .filter((x) => x.n >= minN).sort((a, b) => a.name.localeCompare(b.name));
  return {
    classRows: nc, regRows: nr,
    classification: { tp, fp, tn, fn, accuracy: round(div(tp + tn, nc), 4), precision: round(precision, 4), recall: round(recall, 4), f1: round(div(2 * precision * recall, precision + recall), 4) },
    days: { r2: round(1 - div(n(r.d_se), dSST), 4), mae: round(div(n(r.d_ae), nr), 3), mse: round(div(n(r.d_se), nr), 3) },
    benefit: { r2: round(1 - div(n(r.b_se), bSST), 4), mae: round(div(n(r.b_ae), nr), 2), mse: round(div(n(r.b_se), nr), 1) },
    lateByMode: late(lateMode), lateByMarket: late(lateMarket), lateByCategory: late(lateCat, 60).sort((a, b) => b.predictedLate - a.predictedLate).slice(0, 12),
    daysByMode: daysMode.map((x) => ({ name: String(x.k), n: x.n, actualDays: round(div(n(x.real), x.n)), predictedDays: round(div(n(x.pd), x.n)) })).sort((a, b) => a.name.localeCompare(b.name)),
    monthly: monthlyRows.map((x) => ({ ym: monthLabel(Number(x.k)), n: x.n, actual: round(div(n(x.late), x.n), 4), predicted: round(div(n(x.pl), x.n), 4) })),
    scatter: scatterRows.map((x) => ({ actual: round(x.a), predicted: round(x.p) })),
    models,
  };
}

/** Empirical late-risk estimator for a shipping scenario, computed inside the caller's RLS scope. */
export async function estimate(sel, { shipMode, daysSched, market, category }) {
  const params = [];
  let w = where(sel, params);
  params.push(String(shipMode)); w += ` and shipping_mode = $${params.length}`;
  params.push(Number(daysSched) || 0); w += ` and days_shipping_scheduled = $${params.length}`;
  if (market) { params.push(String(market)); w += ` and market = $${params.length}`; }
  if (category) { params.push(String(category)); w += ` and category_name = $${params.length}`; }
  const [r] = (await db.query(`select count(*)::int n, (count(*) filter (where delivery_status <> 'SHIPPING CANCELED'))::int base,
      sum(late_delivery_risk) filter (where delivery_status <> 'SHIPPING CANCELED') late, sum(days_shipping_real) real, sum(benefit_per_order) profit,
      count(pred_late)::int pn, sum(pred_late) pl from ${TABLE} where ${w}`, params)).rows;
  const cnt = n(r.n), pn = n(r.pn);
  return { sample: cnt, lateRate: round(div(n(r.late), n(r.base)), 4), avgRealDays: round(div(n(r.real), cnt)), avgProfit: round(div(n(r.profit), cnt)), modelLateRate: pn ? round(n(r.pl) / pn, 4) : null, modelSample: pn };
}
