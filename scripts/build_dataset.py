"""
Build the compact, dictionary-encoded dataset used by the API server.

Usage:
    python scripts/build_dataset.py "<path to DataCoSupplyChain_Cleaned.csv>" "<path to 'Prediction models' folder>"

Outputs:
    server/data/dataset.json.gz   (columnar, dictionary-encoded, ~180K rows)
    server/data/models.json       (model comparison + feature importance from your ML pipelines)
"""
import sys, json, gzip, os
import pandas as pd, numpy as np

csv_path = sys.argv[1]
models_dir = sys.argv[2]
out_dir = os.path.join(os.path.dirname(__file__), "..", "server", "data")
os.makedirs(out_dir, exist_ok=True)

d = pd.read_csv(csv_path, encoding="latin-1")
d["dt"] = pd.to_datetime(d["order date (DateOrders)"], format="%m/%d/%Y")

def rd(p):
    return pd.read_csv(p, encoding="utf-8-sig")

ldr = rd(os.path.join(models_dir, "Late Delivery Risk", "ldr_predictions.csv")).set_index("Order Item Id")
dfs = rd(os.path.join(models_dir, "Days for Shipping Real", "dfs_predictions.csv")).set_index("Order Item Id")
bpo = rd(os.path.join(models_dir, "Benefit per Order", "bpo_predictions.csv")).set_index("Order Item Id")

d = d.join(ldr["Decision Tree (Tuned)"].rename("pLate"), on="Order Item Id")
d = d.join(dfs["Decision Tree (Tuned)"].rename("pDays"), on="Order Item Id")
d = d.join(bpo["Decision Tree (Tuned)"].rename("pBen"), on="Order Item Id")
has = d["pLate"].notna()
print("test rows joined:", int(has.sum()))

dicts, cols = {}, {}
def enc(name, series):
    cats = sorted(series.astype(str).unique())
    idx = {c: i for i, c in enumerate(cats)}
    dicts[name] = cats
    cols[name] = series.astype(str).map(idx).astype(int).tolist()

enc("market", d["Market"]); enc("region", d["Order Region"]); enc("country", d["Order Country"])
enc("department", d["Department Name"]); enc("category", d["Category Name"]); enc("product", d["Product Name"])
enc("segment", d["Customer Segment"]); enc("shipMode", d["Shipping Mode"]); enc("delStatus", d["Delivery Status"])
enc("ordStatus", d["Order Status"]); enc("payType", d["Type"]); enc("custState", d["Customer State"])

cols["year"] = (d.dt.dt.year - 2015).tolist(); dicts["year"] = [2015, 2016, 2017, 2018]
cols["month"] = d.dt.dt.month.tolist()
cols["day"] = (d.dt - pd.Timestamp("2015-01-01")).dt.days.tolist()
cols["orderId"] = d["Order Id"].tolist(); cols["itemId"] = d["Order Item Id"].tolist()
cols["customerId"] = d["Customer Id"].tolist()
cols["daysReal"] = d["Days for shipping (real)"].tolist(); cols["daysSched"] = d["Days for shipment (scheduled)"].tolist()
cols["late"] = d["Late_delivery_risk"].tolist(); cols["qty"] = d["Order Item Quantity"].tolist()
cols["sales"] = d["Sales"].round(2).tolist(); cols["net"] = d["Order Item Total"].round(2).tolist()
cols["profit"] = d["Benefit per order"].round(2).tolist(); cols["discount"] = d["Order Item Discount Rate"].round(3).tolist()
cols["pLate"] = d["pLate"].fillna(-1).astype(int).tolist()
cols["pDays"] = d["pDays"].fillna(-1).round(3).tolist(); cols["pBen"] = d["pBen"].fillna(0).round(2).tolist()  # pDays=-1 => row not in the regression test split (Days & Benefit share one split)

payload = {"rows": len(d), "dicts": dicts, "cols": cols}
with gzip.open(os.path.join(out_dir, "dataset.json.gz"), "wt", encoding="utf-8", compresslevel=9) as f:
    json.dump(payload, f, separators=(",", ":"))
print("dataset:", os.path.getsize(os.path.join(out_dir, "dataset.json.gz")) // 1024, "KB")

def pack(folder, comp, imp):
    c = rd(os.path.join(models_dir, folder, comp)).to_dict("records")
    i = rd(os.path.join(models_dir, folder, imp)).sort_values("Tuned", ascending=False).head(10)
    return {"comparison": c, "importance": i.to_dict("records")}
models = {
    "lateDelivery": pack("Late Delivery Risk", "ldr_comparison.csv", "ldr_importance.csv"),
    "daysShipping": pack("Days for Shipping Real", "dfs_comparison.csv", "dfs_importance.csv"),
    "benefit": pack("Benefit per Order", "bpo_comparison.csv", "bpo_importance.csv"),
}
json.dump(models, open(os.path.join(out_dir, "models.json"), "w"), indent=1)
print("ok")
