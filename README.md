# Supply Chain Analytics Platform / منصة تحليلات سلسلة الإمداد

React + Node platform built on the **DataCo Smart Supply Chain** project (SQL Server → Power BI → ML → web).
Landing page, secure login, 6 analytics pages with 14 cross-filtering slicers, **row-level security (RLS)**, and a full admin area.

## تشغيل المشروع (Quick start)

يحتاج Node.js 18.18 أو أحدث.

```bash
npm install
cp .env.example server/.env      # Windows: copy .env.example server\.env   (غيّر JWT_SECRET)
npm run dev                      # واجهة: http://localhost:5173  |  API: http://localhost:4000
```

للتشغيل النهائي (سيرفر واحد يخدم الواجهة والـ API):

```bash
npm run build
npm start                        # http://localhost:4000
```

## ربط Supabase (قاعدة بيانات حقيقية)

1. في Supabase: **New project** ← بعد ما يجهز اضغط **Connect** وانسخ **Session pooler** (بورت 5432، المستخدم `postgres.<project-ref>`). ده بيشتغل على IPv4 وهو المناسب لسيرفر Node دائم؛ الـ Direct connection بيحتاج IPv6.
2. لو الباسورد فيه رموز خاصة (`@ : / # ?`) اعمل لها percent-encode (مثلاً `@` ← `%40`).
3. في `server/.env` حط: `DATABASE_URL=postgresql://postgres.<ref>:<password>@<host>:5432/postgres`
4. شغّل `npm start`. السيرفر بينشئ الجداول لوحده (`db/schema.sql`، آمن يتشغّل أكتر من مرة) وبيفعّل RLS على كل الجداول بدون policies، فمفاتيح Supabase العامة (anon) ما تقدرش تقرا حاجة؛ السيرفر بيتصل بصلاحياته هو.
5. أول مرة قاعدة البيانات هتبقى فاضية: ادخل **Admin ← Data ← Load bundled dataset** (أو `npm run db:seed -w server`) لتحميل الداتا الحالية، وبعدها المستخدمين والـ audit log بيتخزنوا في Postgres بدل ملف JSON.

> بدون `DATABASE_URL` المشروع بيشتغل زي الأول (الداتا المدمجة + ملف JSON)، فمفيش حاجة اتكسرت.

## الـ Snowflake Schema على Supabase

الجدول `order_items` هو الـ **staging** (زي `stg_dataco` عندك). بعد كل استيراد بتتشغل الدالة `rebuild_snowflake()` (ملف `db/snowflake.sql`) اللي بتبني:

- **Dimensions:** `dim_date`, `dim_payment_type`, `dim_delivery_status`, `dim_shipping_mode`, `dim_order_status`, `dim_customer_segment`، وهرم المنتج `dim_department → dim_category → dim_product`، وهرم العميل `dim_customer_country → state → city → dim_customer`، وهرم الطلب `dim_market → dim_region → dim_order_country → dim_order_state → dim_order_city`.
- **Fact:** `fact_order_items` (مع أعمدة `pred_*` لنتائج الـ ML).
- **View:** `vw_order_items_flat` بنفس أسماء أعمدة الـ staging. ده اللي الموقع بيقرا منه، وتقدر توصّل Power BI على الـ fact والـ dims أو على الـ view.

اللي اتغير عن SQL Server: لا يوجد `customer_city` في الـ staging فبيتحط city واحدة `UNKNOWN` لكل state، و`dim_department/dim_category` بيتربطوا بالاسم (والـ id لو موجود في الملف). لإعادة البناء يدوياً: `npm run db:rebuild -w server`.

## إزاي تضيف داتا جديدة عند التحديث

**من الواجهة:** Admin ← **Data** ← اختار ملف CSV ← بيتفحص (عدد الصفوف السليمة والغلط وسبب كل خطأ) ← **Import file**.
- **Add and update** (الافتراضي): الصفوف الجديدة بتتضاف والموجودة (نفس `Order Item Id`) بتتحدّث. آمن تعيد رفع نفس الملف.
- **Replace everything**: يمسح الجدول ويحمّل الملف (كله أو لا شيء، ومحتاج 1000 صف على الأقل).
- بعد الاستيراد الداشبورد بتتحدث فوراً من غير إعادة تشغيل.

**من الـ terminal:** `npm run data:import -w server -- "path/to/file.csv" [--replace] [--dry-run]` ، و`npm run data:stats -w server` لعرض الحالة.

**شكل الملف:** ملف Kaggle الأصلي أو الـ Cleaned الاتنين شغالين (أسماء الأعمدة بتتطابق بمرونة، والنصوص بتتحول لـ UPPERCASE زي الـ Cleaned). الأعمدة المطلوبة معروضة في صفحة Data ويمكن تنزيل قالب العناوين. الأعمدة الاختيارية `pred_late`, `pred_days`, `pred_benefit` لنتائج الـ ML؛ لو مش في الملف، التوقعات القديمة بتفضل زي ما هي.

**ملاحظات:** تواريخ بصيغة `M/D/YYYY` أو `YYYY-MM-DD`؛ السنوات والشهور الجديدة بتظهر تلقائياً في الفلاتر والشارتات (مفيش سنوات مكتوبة ثابتة في الكود). الـ RLS بيطبق على الداتا الجديدة بنفس القواعد. لو محتاج تحدّث نتائج الموديلات، شغّل الـ notebook وصدّر الأعمدة `pred_*` في الملف.

## النشر
السيرفر Node دائم (Render / Railway / Fly.io): Build `npm install && npm run build`، Start `npm start`، وضبط المتغيرات: `DATABASE_URL`, `JWT_SECRET` (24+ حرف)، `COOKIE_SECURE=true`, `DEMO_MODE=false`, `ADMIN_PASSWORD` جديد. في الإنتاج السيرفر يرفض الإقلاع لو الإعدادات دي مش آمنة. Supabase هنا قاعدة بيانات فقط. `GET /api/health` للمراقبة.

## الحسابات التجريبية (DEMO_MODE=true)

| الحساب | كلمة المرور | ما يراه (RLS) |
|---|---|---|
| admin@supplychain.com | Admin@123 | كل البيانات + صفحة الأدمن |
| europe@supplychain.com | Demo@123 | سوق أوروبا فقط (27.8%) |
| latam@supplychain.com | Demo@123 | سوق LATAM فقط، بدون تصدير |
| logistics@supplychain.com | Demo@123 | كل الأسواق، صفحات الشحن/التنبؤ/السجل فقط |
| golf@supplychain.com | Demo@123 | أقسام Golf + Footwear + Apparel، صفحتان فقط |
| corporate@supplychain.com | Demo@123 | USCA + Africa وشريحة Corporate فقط |
| asia@supplychain.com | Demo@123 | Pacific Asia، منطقتان، من 2017 إلى 2018 |

لإنتاج حقيقي: اضبط `DEMO_MODE=false` و`ADMIN_PASSWORD` و`JWT_SECRET` و`COOKIE_SECURE=true` (HTTPS) في `server/.env`.
لإعادة المستخدمين للوضع الأول: `npm run seed:reset` ثم أعد تشغيل السيرفر.

## كيف يعمل الـ RLS

* لكل مستخدم `scope` يحدد: الأسواق، المناطق، الدول، الأقسام، الفئات، الشرائح، أوضاع الشحن، السنوات (فارغ = بلا قيد؛ داخل البُعد "أو"، وبين الأبعاد "و").
* السيرفر يقرأ الـ scope من قاعدة المستخدمين **في كل طلب** (ليس من التوكن)، ويطبقه على كل استعلام قبل الفلاتر. أي فلتر أو طلب معدّل خارج النطاق يرجع صفر صفوف (`server/src/query.js`).
* الفلاتر في الواجهة تعرض فقط القيم الموجودة داخل نطاق المستخدم، والتعديلات من الأدمن تسري فورًا.
* صلاحيات إضافية: الصفحات المسموحة لكل مستخدم، وصلاحية تصدير CSV. كل دخول/تصدير/رفض/تعديل مستخدم يُسجَّل في Audit log.
* اختبار آلي: `npm run test -w server` (يتحقق من أرقام Power BI ومن عزل الـ RLS).

## الصفحات

| الصفحة | المحتوى |
|---|---|
| Landing | قصة المشروع، النتائج، خط الأنابيب، صور تقرير Power BI، النماذج، عرض تفاعلي للـ RLS |
| Overview | KPIs، المبيعات عبر الزمن/الموسمية، أفضل المنتجات، الأسواق، الفئات، أيام الأسبوع |
| Sales & Profit | المناطق، الفئات، الخصم مقابل الهامش، ربع سنوي، Pareto، مصفوفة السوق×الشريحة، الخسائر، جدول المنتجات |
| Shipping & Cancel | التأخير، الإلغاء، الاحتيال، Heatmap السوق×وضع الشحن، توزيع التأخير، الأيام المجدولة |
| Customers & Geography | العملاء المتكررون، تركّز المبيعات، أفضل العملاء، الدول، الولايات |
| Predictive | مقاييس النماذج على بياناتك المفلترة، Confusion Matrix، أهمية المتغيرات، مقدّر مخاطر التأخر |
| Data Records | بحث/ترتيب/تصفح على السيرفر + تصدير CSV (حسب الصلاحية) |
| Admin | تحليلات الاستخدام، إدارة المستخدمين ومحرر RLS مع معاينة حية، مصفوفة الوصول، Audit log |

## ملاحظات على البيانات

* تعريفات الـ KPIs مطابقة لتقرير Power BI: Net Sales = `Order Item Total`، Cost = Net − Profit، Margin = Profit / Net، Cancel Rate = `Order Status = CANCELED`، Late % = المتأخر ÷ غير الملغي.
* نموذج Late Delivery اختُبر على split مختلف عن نموذجي Days و Benefit (اللذين يتشاركان نفس الصفوف)، والصفحة تحسب كل مجموعة على حدة.
* في لوحة Power BI خانة "Delivery Precision 254.8%" ناتجة عن **جمع** precision للنماذج الثلاثة؛ الصحيح 84.9%، وهذا ما تعرضه المنصة.

## البنية

```
client/   React 18 + Vite + Recharts (عربي/إنجليزي RTL، وضع فاتح/داكن)
server/   Express API، محرك استعلام عمودي في الذاكرة، JWT في httpOnly cookie، bcrypt
  data/dataset.json.gz   الداتا المضغوطة (180,519 صف + تنبؤات النماذج)
scripts/build_dataset.py يعيد بناء الداتا من DataCoSupplyChain_Cleaned.csv ومجلد Prediction models
```

لتغيير الداتا: `python scripts/build_dataset.py "<Cleaned.csv>" "<Prediction models folder>"`.
المستخدمون وسجل التدقيق محفوظان في `server/data/store.json` (يمكن استبداله بقاعدة SQL Server).
