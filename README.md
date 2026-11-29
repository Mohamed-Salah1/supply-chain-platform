<div align="center">

<img src="docs/assets/banner.svg" alt="Supply Chain Analytics Platform: 57 of every 100 orders arrive late" width="100%">

<br>

<img alt="React" src="https://img.shields.io/badge/React_18-0b3a42?logo=react&logoColor=61dafb">
<img alt="Vite" src="https://img.shields.io/badge/Vite-0b3a42?logo=vite&logoColor=ffd62e">
<img alt="Node" src="https://img.shields.io/badge/Node.js-0b3a42?logo=nodedotjs&logoColor=6cc24a">
<img alt="Express" src="https://img.shields.io/badge/Express-0b3a42?logo=express&logoColor=white">
<img alt="Supabase" src="https://img.shields.io/badge/Supabase-0b3a42?logo=supabase&logoColor=3ecf8e">
<img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-0b3a42?logo=postgresql&logoColor=6aa6d6">
<img alt="Power BI" src="https://img.shields.io/badge/Power_BI-0b3a42?logo=powerbi&logoColor=f2c811">
<img alt="Arabic and English" src="https://img.shields.io/badge/EN_%7C_AR-RTL-0b3a42">

<p>
  <a href="#overview">Overview</a> ·
  <a href="#key-findings">Findings</a> ·
  <a href="#features">Features</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#connect-supabase">Supabase</a> ·
  <a href="#add-new-data">New data</a> ·
  <a href="#row-level-security">RLS</a> ·
  <a href="#team">Team</a>
</p>

</div>

---

## Overview

This project follows the **DataCo Smart Supply Chain** dataset (180,519 order items, 2015 to January 2018) from raw CSV to a secured web product:

1. **SQL Server** warehouse with a snowflake schema.
2. **Power BI** report with six dashboards.
3. **Three machine-learning models** (late delivery, shipping days, order profit).
4. **This platform**: a React + Node web app with a landing page, six analytics pages, sign-in, **row-level security**, an admin area, and a **Supabase (PostgreSQL)** backend you can refresh with new CSV files.

Each person signs in and sees only the rows an administrator assigned to them. The rule runs on the server for every request, so a hand-edited filter cannot reach another market.

## Key findings

<table>
<tr>
<td width="25%" valign="top"><h3>57%</h3>of order items arrive late. Faster shipping classes are the worst: First Class is late 100% of the time.</td>
<td width="25%" valign="top"><h3>18.7%</h3>of order items sell at a loss, losing $3.88M, almost as much as the whole business earns ($3.97M).</td>
<td width="25%" valign="top"><h3>99.7%</h3>of the late-risk model rests on one input: the scheduled shipping days. Fix the promise, not the route.</td>
<td width="25%" valign="top"><h3>58%</h3>of the $36.78M sales come from Europe and LATAM.</td>
</tr>
</table>

| KPI | Value | KPI | Value |
|---|---|---|---|
| Net sales | $36.78M | Orders | 65,752 |
| Profit | $3.97M | Customers | 20,652 |
| Average order value | $502.71 | Order items | 180,519 |

## Features

<table>
<tr>
<td width="50%" valign="top">

**Landing page**
Story, findings, data pipeline, Power BI gallery and model results. Sticky navbar, animated numbers, English and Arabic with RTL, light and dark themes.

**Six analytics pages**
Overview, Sales & Profit, Shipping & Cancel Rate, Customers & Geography, Predictive, Data Records. All share 14 cross-filtering slicers.

**Predictive page**
Model metrics recomputed on the filtered data, confusion matrix, feature importance, and a late-risk estimator for a new order.

</td>
<td width="50%" valign="top">

**Authentication and RLS**
JWT in an httpOnly cookie, bcrypt, login rate limit, per-user scope on 8 dimensions, per-page and export permissions, audit log.

**Admin area**
Usage analytics, user management with a live preview of what each person will see, access matrix, audit log.

**Data management**
Upload a CSV in **Admin → Data**: rows are validated first, then added or updated. The dashboards refresh with no restart.

</td>
</tr>
</table>

### Screenshots

The Power BI report the platform is based on:

<table>
<tr>
<td><img src="client/public/img/Overview.jpg" alt="Overview dashboard"><br><sub><b>Overview</b></sub></td>
<td><img src="client/public/img/Sales_and_Profit.jpg" alt="Sales and profit dashboard"><br><sub><b>Sales & Profit</b></sub></td>
</tr>
<tr>
<td><img src="client/public/img/Shipping_and_Cancel_Rate.jpg" alt="Shipping and cancel rate dashboard"><br><sub><b>Shipping & Cancel Rate</b></sub></td>
<td><img src="client/public/img/Predictive.jpg" alt="Predictive dashboard"><br><sub><b>Predictive</b></sub></td>
</tr>
</table>

## Architecture

<div align="center">
<img src="docs/assets/architecture.svg" alt="Data flow: CSV to staging table, snowflake schema, flat view, analytics table, SQL queries, Express API, React app" width="100%">
</div>

The database holds the source of truth and does the maths. Every chart is a SQL `GROUP BY` over `mv_order_items`, a materialised copy of the flat snowflake view with precomputed month and weekday keys. The user's RLS scope and the filters become one parameterised `WHERE` clause, so a value typed in the UI can never reach the SQL text. After every import the snowflake is rebuilt and the analytics table is refreshed.

The API keeps **no data in memory** (only a one-minute result cache per warm instance), which is why it also runs on serverless hosts such as Vercel. Keep the Supabase region and the function region close to each other: every page is a handful of queries.

<details>
<summary><b>Snowflake schema in PostgreSQL</b></summary>

<br>

`order_items` is the **staging** table (the role of `stg_dataco` in SQL Server). After each import the function `rebuild_snowflake()` (`db/snowflake.sql`) rebuilds:

| Group | Tables |
|---|---|
| Fact | `fact_order_items` (plus `pred_*` columns with the ML outputs) |
| Date and status | `dim_date`, `dim_payment_type`, `dim_delivery_status`, `dim_shipping_mode`, `dim_order_status`, `dim_customer_segment` |
| Product hierarchy | `dim_department` → `dim_category` → `dim_product` |
| Customer hierarchy | `dim_customer_country` → `dim_customer_state` → `dim_customer_city` → `dim_customer` |
| Order location | `dim_market` → `dim_region` → `dim_order_country` → `dim_order_state` → `dim_order_city` |
| App tables | `app_users`, `audit_log`, `data_imports` |
| View | `vw_order_items_flat`: the fact joined to every dimension, with the staging column names. The web app reads this. |

All tables have row-level security enabled with no policies, and the Supabase public roles have no privileges, so the public `anon` key cannot read anything. Only the server's own connection can.

Differences from the SQL Server model: the staging table has no customer city, so each customer state gets one `UNKNOWN` city, and departments and categories are linked by name (the id is stored when the file has it).

<img src="client/public/img/Database_Schema.jpg" alt="Warehouse schema" width="100%">

</details>

<details>
<summary><b>Machine-learning models</b></summary>

<br>

| Model | Type | Result |
|---|---|---|
| Late delivery | Classification | Accuracy 69.7%, precision 84.9%, recall 54.4% |
| Shipping days | Regression | R² 0.39, mean error 0.98 days |
| Order profit | Regression | R² 0.02, mean error $54 (weak, shown as such) |

The late-delivery classifier was tested on a different split than the two regressors (which share rows). The Predictive page computes each group on its own rows. The Power BI card "Delivery Precision 254.8%" is the **sum** of three precisions; the correct value is 84.9%.

</details>

<details>
<summary><b>KPI definitions (match the Power BI report)</b></summary>

<br>

- **Net sales** = `Order Item Total`, **Cost** = Net sales − Profit, **Margin** = Profit ÷ Net sales.
- **Orders** and **customers** are distinct counts.
- **Late %** = late items ÷ items that were not `SHIPPING CANCELED`.
- **Cancel rate** = `Order Status = CANCELED` ÷ items. **Fraud** = `SUSPECTED_FRAUD`.

</details>

## Quick start

Requires **Node.js 18.18 or newer**.

```bash
npm install
cp .env.example server/.env        # Windows: copy .env.example server\.env
npm run dev                        # app: http://localhost:5173   API: http://localhost:4000
```

Open **http://localhost:5173** (not port 4000, which is the API). On first start the API takes a few seconds to load the data, so the dev server may print proxy errors until it is ready. They stop on their own.

Production build (one server for the app and the API):

```bash
npm run build
npm start                          # http://localhost:4000
```

<details>
<summary><b>Configuration (<code>server/.env</code>)</b></summary>

<br>

| Variable | Purpose | Default |
|---|---|---|
| `DATABASE_URL` | Supabase / PostgreSQL connection string. Empty = no database. | empty |
| `DATABASE_SSL` | `auto`, `true` or `false` | `auto` |
| `JWT_SECRET` | Signs the session cookie. **Required in production (24+ characters).** | dev value |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first admin, created when there are no users | `admin@supplychain.com` / `Admin@123` |
| `DEMO_MODE` | `true` also creates demo users and shows quick-login buttons | `true` |
| `COOKIE_SECURE` | `true` when served over HTTPS | `false` |
| `AUDIT_RETENTION_DAYS` | Older audit rows are deleted at start-up | `180` |
| `MAX_UPLOAD` | Largest CSV accepted by Admin → Data | `150mb` |
| `PORT` | API port | `4000` |

With `DEMO_MODE=false` the server refuses to start unless `JWT_SECRET` is strong, `COOKIE_SECURE=true`, and the admin password has been changed.

Never commit `server/.env`. It is listed in `.gitignore`.

</details>

## Connect Supabase

1. In Supabase, create a project, then click **Connect** and copy the **Session pooler** string (port 5432, user `postgres.<project-ref>`). It works over IPv4 and suits an always-on Node server. The direct connection needs IPv6.
2. If the password has special characters (`@ : / # ?`), percent-encode them (`@` becomes `%40`). A password with letters and digits only is easiest.
3. Put it in `server/.env`, with no brackets and no quotes:
   ```env
   DATABASE_URL=postgresql://postgres.<project-ref>:<password>@<host>.pooler.supabase.com:5432/postgres
   JWT_SECRET=<a long random string>
   ```
4. Run `npm run dev`. The server creates every table, view and function itself (`db/schema.sql` and `db/snowflake.sql` are safe to run again) and prints `[db] connected`.
5. The database starts empty. Load data with **Admin → Data** (see below) or the command line.

Only the Postgres connection string is needed. The Supabase API keys (`anon`, `service_role`, JWKS) are **not used** and should never be placed in the front end.

## Add new data

<table>
<tr>
<td width="50%" valign="top">

**From the app**

1. Sign in as admin, open **Admin → Data**.
2. Choose a CSV. It is checked first: rows read, valid, skipped, and the reason for each error.
3. Pick a mode and click **Import file**.

| Mode | What it does |
|---|---|
| **Add and update** | New `Order Item Id` rows are added, existing ones updated. Safe to upload the same file twice. |
| **Replace everything** | Deletes all rows, then loads the file (all or nothing, at least 1,000 valid rows). |

</td>
<td width="50%" valign="top">

**From the command line**

```bash
npm run data:import -w server -- "file.csv"
npm run data:import -w server -- "file.csv" --dry-run
npm run data:import -w server -- "file.csv" --replace
npm run data:stats  -w server
npm run db:rebuild  -w server
```

</td>
</tr>
</table>

- The original Kaggle file and the cleaned file both work. Header names are matched loosely and text is trimmed and upper-cased like the cleaned data.
- Dates can be `M/D/YYYY`, `M/D/YYYY H:MM` or `YYYY-MM-DD`. New years and months appear in the filters and charts automatically.
- Optional columns `pred_late`, `pred_days`, `pred_benefit` carry the ML outputs. A file without them never erases the existing predictions.
- Download an empty header template from the Data page. RLS applies to new rows with no change.

## Row-level security

- Every user has a **scope** over eight dimensions: market, region, country, department, category, segment, shipping mode and year. Empty means no restriction; values inside one dimension are OR-ed, different dimensions are AND-ed.
- The server reads the scope from the user record on **every request** (never from the token) and applies it before any filter. A filter outside the scope returns zero rows.
- Filter option lists show only values inside the user's scope. Changes made by an admin apply on the next request.
- Pages and CSV export are permissions too. Sign-ins, exports, denials and user edits go to the audit log.
- Sessions end when a password changes, a role changes or an account is deactivated.

<details>
<summary><b>Demo accounts (<code>DEMO_MODE=true</code>)</b></summary>

<br>

| Account | Password | What the user sees |
|---|---|---|
| `admin@supplychain.com` | `Admin@123` | Everything, plus the admin area |
| `europe@supplychain.com` | `Demo@123` | Europe market only (27.8% of rows) |
| `latam@supplychain.com` | `Demo@123` | LATAM only, no export |
| `logistics@supplychain.com` | `Demo@123` | All markets; Shipping, Predictive and Records pages |
| `golf@supplychain.com` | `Demo@123` | Golf, Footwear and Apparel departments; two pages |
| `corporate@supplychain.com` | `Demo@123` | USCA and Africa, Corporate segment only |
| `asia@supplychain.com` | `Demo@123` | Pacific Asia, two regions, 2017 to 2018 |

Turn demo mode off and change the admin password before any real deployment. `npm run seed:reset` restores the users file (file mode only).

</details>

## Deploy

The API is stateless, so it runs either as a normal Node server or as a Vercel serverless function. Supabase is the database in both cases. Run `npm run db:migrate` once from your machine (with `DATABASE_URL` in `server/.env`) before the first deployment: it creates the tables, the analytics table and the first admin.

### Vercel (free)

1. Import the GitHub repository in Vercel. `vercel.json` already sets the build, output folder, the `/api` function and the region (`dub1`, Dublin, next to Supabase `eu-west-1`; change it if your Supabase project is elsewhere).
2. Add the environment variables below. For `DATABASE_URL` use the Supabase **Transaction pooler** string (port 6543) with the password percent-encoded.
3. Deploy. Open `/api/health` to check the connection.

| Variable | Value |
|---|---|
| `DATABASE_URL` | Supabase pooler connection string |
| `JWT_SECRET` | 24+ random characters |
| `COOKIE_SECURE` | `true` |
| `DEMO_MODE` | `false` for a public site (or keep `true` for a demo) |
| `ADMIN_PASSWORD` | the password you used when you ran `db:migrate` |

Limits on a serverless host: uploads larger than a few MB cannot go through Admin > Data (import big files with `npm run data:import -- file.csv` from your machine), and the login rate limiter is per instance. The first request after a quiet period is slower (cold start).

### Render, Railway, Fly.io or a VPS

| Setting | Value |
|---|---|
| Build | `npm install && npm run build` |
| Start | `npm start` |
| Variables | `DATABASE_URL`, `JWT_SECRET`, `COOKIE_SECURE=true`, `DEMO_MODE=false`, `ADMIN_PASSWORD` |
| Health check | `GET /api/health` |

## Test

```bash
npm run test -w server
```

Seeds the bundled 180,519-row sample into an in-memory Postgres, then checks the Power BI figures (sales, profit, orders, customers, confusion matrix) and the RLS isolation.

## Project structure

<details>
<summary><b>Show the folder tree</b></summary>

```text
client/                      React 18 + Vite + Recharts (EN/AR with RTL, light/dark)
  src/pages/                 Landing, Login, six analytics pages, admin/
  src/components/            charts, filters, tables, layout
  src/i18n/                  English and Arabic strings
  public/img/                Power BI screenshots and schema
server/
  src/index.js               Express app, security headers, error handling
  src/routes/api.js          All API routes (auth, analytics, records, admin, data)
  src/app.js                 Express app + start-up (shared by the server and Vercel)
  src/query.js               RLS + filters turned into a parameterised WHERE
  src/dataset.js             Dictionaries / row count read from Postgres; bundled snapshot reader
  src/importer.js            CSV validation and upsert, snowflake rebuild
  src/analytics/             One module per page
  src/store/                 Users and audit: PostgreSQL or JSON file
  src/cli.js                 migrate, seed, import, stats, rebuild
  data/models.json           ML model metrics shown in the app
db/schema.sql                Staging, users, audit and import tables
db/snowflake.sql             Dimensions, fact, flat view, rebuild function
scripts/build_dataset.py     Optional: builds a local snapshot from the cleaned CSV
docs/EXTENDING.md            How to add a column, KPI, chart or page
```

</details>

<details>
<summary><b>API overview</b></summary>

<br>

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `logout`, `password` · `GET /api/auth/me` |
| Analytics | `POST /api/analytics/:page` (overview, sales, shipping, customers, predictive) · `POST /api/meta/options` · `POST /api/predictive/estimate` |
| Records | `POST /api/records` · `POST /api/records/export` |
| Admin | `/api/admin/users`, `/overview`, `/audit`, `/dimensions`, `/preview-scope` |
| Data | `/api/admin/data` (status), `/data/preview`, `/data/import`, `/data/reload`, `/data/seed`, `/data/template` |
| Health | `GET /api/health` |

Everything except login, health and the demo list requires a valid session; admin routes require the admin role.

</details>

## Good to know

- Analytics run in Postgres, so the dataset can grow well past what fits in memory. For very large tables add indexes on the columns you filter by.
- If `DATABASE_URL` is empty (local development) the server starts an embedded Postgres in `server/data/pgdata` and fills it from `server/data/dataset.json.gz` the first time (about a minute). No Supabase account is needed to try the project.
- To extend the platform, see [`docs/EXTENDING.md`](docs/EXTENDING.md).

## Team

DEPI Team 5. Repository: [Team5-Depi/Supply-Chain-Dataset-Analysis-Final_Project](https://github.com/Team5-Depi/Supply-Chain-Dataset-Analysis-Final_Project)

| Member | Contribution |
|---|---|
| Mohamed Salah | SQL Server design, snowflake schema and backup |
| Donia Ragab | Data cleaning, EDA, KPIs and DAX measures |
| Dalia Hamdy | Data cleaning, EDA, KPIs and the live ticker |
| Omar El-Zayat | Predictive models and Power BI integration |
| Menna Emad | Power BI dashboard design and visuals |

<div align="center"><sub>Data: DataCo Smart Supply Chain (Kaggle). Built as a graduation project.</sub></div>
