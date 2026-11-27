# Extending the platform / التوسّع والاستخدام لاحقاً

## What is flexible, honestly
- **New data, same shape** (new months, years, markets, products, customers): no code change. Import a CSV (Admin → Data). Filters, charts, RLS options and year/month axes are all built from the data.
- **New users, scopes, pages**: Admin UI only.
- **Another dataset / new columns**: needs code, as below. The engine is built for the DataCo order-item shape, not for arbitrary tables.

## Add a new column that should be a filter / RLS dimension (e.g. `customer_city`)
1. `db/schema.sql`: add the column to `order_items` (`alter table order_items add column if not exists ...` at the end of the file).
2. `server/src/importer.js`: add it to `ALIASES`, `TEXT_OPT` (or `TEXT_REQ`) and `ALL_COLS`.
3. `server/src/dataset.js`: add it to `SPEC`, `DICT_DIMS` and `DB_DIM`; the bundled loader is unaffected.
4. `server/src/query.js`: add to `FILTER_DIMS` (filter) and `SCOPE_DIMS` (RLS) and the `dictDims` list.
5. Client: add the label in `i18n/core.js` and the key in `lib/filters.jsx` (`FILTER_ORDER`).

## Add a KPI
Add the accumulator in `analytics/common.js` (`groupAgg`) and the formula in `metrics()`; every page that uses `metrics` gets it. Show it with a `<Kpi>` in the page component and add an i18n label.

## Add a chart / page
1. `server/src/analytics/<page>.js` exporting a function `(idx) => data` (idx = row indexes already filtered by RLS + user filters).
2. Register it in `PAGE_FN` and `PAGES` (`config.js`) and add a `<Route>` + nav entry on the client.
3. Reuse `components/charts.jsx` (HBars, VBars, Trend, Donut, HeatGrid, ScatterXY).

## Rule that must not be broken
Always get rows through `select(scope, filters)`; never read `D.c.*` for all rows in a route. That is what keeps RLS intact.
