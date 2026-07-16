"""
Transform Faire orders CSV into JSON for the Lead Scout React app.
"""
from __future__ import annotations

import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import pandas as pd
import pgeocode
from sklearn.neighbors import BallTree

EARTH_RADIUS_KM = 6371.0088
CSV_PATH = Path(
    r"c:\Users\ci32184\OneDrive - Yardi Systems, Inc\Desktop\faire-orders-summary-2026-07-01 (1) (1).csv"
)
OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "data"

PRODUCT_TYPES = [
    ("Sticker", r"\bsticker\b"),
    ("Pen", r"\bpen\b"),
    ("Tote Bag", r"\btote\b"),
    ("Ornament", r"\bornament\b"),
    ("Button", r"\bbutton\b"),
    ("Surprise Pull", r"\bpull\b"),
    ("Magnet", r"\bmagnet\b"),
    ("Keychain", r"\bkeychain\b"),
    ("Pin", r"\bpin\b"),
    ("Apparel", r"\b(tee|t-shirt|shirt|hoodie|sweatshirt)\b"),
]

THEMES = [
    ("Books & Reading", r"\b(book|reading|library|bookworm|reader|novel)\b"),
    ("Resistance & Rights", r"\b(resist|resistance|rights|immigrant|ungovernable|patriarchy|trump|community is)\b"),
    ("Mental Health", r"\b(anxious|anxiety|dissociat|mental|overthinking|grounding|hyperfixation)\b"),
    ("Cats", r"\b(cat|kitten|feline)\b"),
    ("Humor & Sass", r"\b(bitch|fuck|fucks|rude|scam|biscuit|wonderwall)\b"),
    ("Holiday", r"\b(christmas|ornament|holiday|halloween)\b"),
    ("Feminism & Girls", r"\b(girl|women|feminist|feminism)\b"),
    ("Kindness & Community", r"\b(kind|community|brave|better humans|caring|decency)\b"),
    ("Floral / Nature", r"\b(floral|flower|hippo)\b"),
]

RETAIL_HINTS = [
    ("Bookstore", r"\b(book|bookstore|bookseller|library)\b"),
    ("Coffee Shop", r"\b(coffee|cafe|café|espresso|roaster)\b"),
    ("Gift Shop", r"\b(gift|souvenir|novelty)\b"),
    ("Boutique", r"\b(boutique|shoppe|mercantile|general store)\b"),
    ("Museum / Gallery", r"\b(museum|gallery|arts?\b)"),
    ("Florals", r"\b(florist|flower)\b"),
    ("Pet / Cat Cafe", r"\b(pet|cat cafe|animal)\b"),
]


def money(series: pd.Series) -> pd.Series:
    cleaned = series.fillna("").astype(str).str.replace(r"[\$,]", "", regex=True).str.strip()
    return pd.to_numeric(cleaned, errors="coerce").fillna(0)


def zip5(value) -> str:
    digits = re.sub(r"\D", "", str(value or ""))
    return digits[:5] if len(digits) >= 5 else ""


def classify(name: str, rules: list[tuple[str, str]], default: str = "Other") -> list[str]:
    hits = [label for label, pat in rules if re.search(pat, name, re.I)]
    return hits or [default]


def infer_store_type(name: str) -> str:
    for label, pat in RETAIL_HINTS:
        if re.search(pat, name, re.I):
            return label
    return "Specialty Retail"


def haversine_miles(lat1, lon1, lat2, lon2) -> float:
    r = 3958.7613
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def attach_geo(df: pd.DataFrame) -> pd.DataFrame:
    nomi = pgeocode.Nominatim("us")
    unique = sorted(z for z in df["zip"].unique() if z)
    rows = []
    for z in unique:
        row = nomi.query_postal_code(z)
        if row is None or (isinstance(row, float) and np.isnan(row)):
            continue
        lat, lon = row.latitude, row.longitude
        if pd.isna(lat) or pd.isna(lon):
            continue
        place = getattr(row, "place_name", None)
        county = getattr(row, "county_name", None)
        rows.append(
            {
                "zip": z,
                "lat": float(lat),
                "lon": float(lon),
                "place": "" if place is None or (isinstance(place, float) and np.isnan(place)) else str(place),
                "county": "" if county is None or (isinstance(county, float) and np.isnan(county)) else str(county),
            }
        )
    geo = pd.DataFrame(rows)
    return df.merge(geo, on="zip", how="left")


def build_opportunities(buyer_zips: pd.DataFrame, radius_miles: float = 30.0, top_n: int = 400) -> list[dict]:
    buyers = buyer_zips.dropna(subset=["lat", "lon"]).copy()
    if buyers.empty:
        return []

    nomi = pgeocode.Nominatim("us")
    places = nomi._data.rename(columns={"postal_code": "zip"}).copy()
    places["zip"] = places["zip"].astype(str).str.slice(0, 5)
    places = places.dropna(subset=["latitude", "longitude"])
    places["lat"] = places["latitude"].astype(float)
    places["lon"] = places["longitude"].astype(float)

    owned = set(buyers["zip"].astype(str))
    tree = BallTree(
        np.radians(np.column_stack([buyers["lat"].to_numpy(), buyers["lon"].to_numpy()])),
        metric="haversine",
    )
    radius_rad = (radius_miles * 1.60934) / EARTH_RADIUS_KM
    wholesale = buyers["wholesale"].to_numpy(float)
    retailers = buyers["retailers"].to_numpy(float)
    top_products = buyers["topProducts"].tolist()

    cand = places[~places["zip"].isin(owned)].drop_duplicates("zip")
    cand = cand[(cand["lat"] > 24) & (cand["lat"] < 72) & (cand["lon"] > -170) & (cand["lon"] < -65)]
    coords = np.radians(np.column_stack([cand["lat"].to_numpy(), cand["lon"].to_numpy()]))

    idx_lists, dist_lists = tree.query_radius(coords, r=radius_rad, return_distance=True, sort_results=True)

    scores = []
    for i, (j, d) in enumerate(zip(idx_lists, dist_lists)):
        if len(j) == 0:
            continue
        nearby_w = float(wholesale[j].sum())
        nearby_r = float(retailers[j].sum())
        nearest = float(d[0] * EARTH_RADIUS_KM / 1.60934)
        score = math.log1p(nearby_w) * math.log1p(nearby_r) / (1.0 + nearest)
        mix: Counter = Counter()
        for ji in j[:8]:
            for p in top_products[ji][:5]:
                mix[p] += 1
        scores.append((i, score, nearby_w, nearby_r, nearest, mix))

    scores.sort(key=lambda x: x[1], reverse=True)
    out = []
    for i, score, nearby_w, nearby_r, nearest, mix in scores[:top_n]:
        row = cand.iloc[i]
        city = str(row.get("place_name") or "")
        state = str(row.get("state_code") or "")
        out.append(
            {
                "zip": str(row["zip"]),
                "city": city,
                "state": state,
                "county": str(row.get("county_name") or ""),
                "lat": float(row["lat"]),
                "lon": float(row["lon"]),
                "score": round(float(score), 4),
                "nearbyWholesale": round(nearby_w, 2),
                "nearbyRetailers": int(nearby_r),
                "nearestBuyerMiles": round(nearest, 1),
                "suggestedProducts": [p for p, _ in mix.most_common(6)],
                "searchHints": [
                    f"women owned gift shop near {city}, {state}",
                    f"LGBTQ owned gift shop near {city}, {state}",
                    f"women owned bookstore near {city}, {state}",
                    f"queer owned boutique near {city}, {state}",
                    f"WBENC certified women owned retailer {city} {state}",
                    f"NGLCC LGBTBE certified retailer {city} {state}",
                ],
            }
        )
    return out


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw = pd.read_csv(CSV_PATH, dtype=str, keep_default_na=False)
    df = pd.DataFrame(
        {
            "orderDate": raw["Order Date"],
            "orderNumber": raw["Order Number"],
            "retailer": raw["Retailer Name"].str.strip(),
            "address1": raw["Address 1"].str.strip(),
            "address2": raw["Address 2"].str.strip(),
            "city": raw["City"].str.strip().str.title(),
            "state": raw["State"].str.strip().str.upper(),
            "zip": raw["Zip Code"].map(zip5),
            "country": raw["Country"].str.strip(),
            "product": raw["Product Name"].str.strip(),
            "qty": pd.to_numeric(raw["Quantity"], errors="coerce").fillna(0).astype(int),
            "wholesale": money(raw["Wholesale Price"]),
            "retail": money(raw["Retail Price"]),
            "status": raw["Status"].str.strip(),
        }
    )
    df["lineWholesale"] = df["wholesale"] * df["qty"]
    df["productType"] = df["product"].map(lambda n: classify(n, PRODUCT_TYPES)[0])
    df["themes"] = df["product"].map(lambda n: classify(n, THEMES, default="General"))
    df["storeType"] = df["retailer"].map(infer_store_type)
    df["retailerId"] = (
        df["retailer"] + "|" + df["address1"] + "|" + df["city"] + "|" + df["state"] + "|" + df["zip"]
    )
    df = attach_geo(df)

    # Products
    products = []
    for product, g in df.groupby("product"):
        themes = Counter(t for lst in g["themes"] for t in lst)
        store_rows = (
            g.groupby(
                ["retailerId", "retailer", "city", "state", "zip", "address1", "storeType"],
                as_index=False,
            )
            .agg(qty=("qty", "sum"), wholesale=("lineWholesale", "sum"))
            .sort_values(["state", "city", "wholesale"], ascending=[True, True, False])
        )
        stores = [
            {
                "id": str(row["retailerId"]),
                "name": str(row["retailer"]),
                "city": str(row["city"]),
                "state": str(row["state"]),
                "zip": str(row["zip"]),
                "address": str(row["address1"]),
                "storeType": str(row["storeType"]),
                "qty": int(row["qty"]),
                "wholesale": round(float(row["wholesale"]), 2),
            }
            for _, row in store_rows.iterrows()
        ]
        products.append(
            {
                "name": product,
                "type": g["productType"].iloc[0],
                "themes": [t for t, _ in themes.most_common(4)],
                "orders": int(g["orderNumber"].nunique()),
                "qty": int(g["qty"].sum()),
                "wholesale": round(float(g["lineWholesale"].sum()), 2),
                "retailers": int(g["retailerId"].nunique()),
                "topStates": [
                    {"state": s, "qty": int(q)}
                    for s, q in g.groupby("state")["qty"].sum().sort_values(ascending=False).head(8).items()
                ],
                "topCities": [
                    {"city": c, "state": st, "qty": int(q)}
                    for (c, st), q in g.groupby(["city", "state"])["qty"]
                    .sum()
                    .sort_values(ascending=False)
                    .head(8)
                    .items()
                ],
                "stores": stores,
            }
        )
    products.sort(key=lambda x: x["wholesale"], reverse=True)

    # Retailers
    retailers = []
    for rid, g in df.groupby("retailerId"):
        prod_counts = (
            g.groupby("product")
            .agg(qty=("qty", "sum"), wholesale=("lineWholesale", "sum"))
            .sort_values("wholesale", ascending=False)
        )
        type_counts = Counter(g["productType"])
        theme_counts = Counter(t for lst in g["themes"] for t in lst)
        retailers.append(
            {
                "id": rid,
                "name": g["retailer"].iloc[0],
                "address": ", ".join(x for x in [g["address1"].iloc[0], g["address2"].iloc[0]] if x),
                "city": g["city"].iloc[0],
                "state": g["state"].iloc[0],
                "zip": g["zip"].iloc[0],
                "lat": None if pd.isna(g["lat"].iloc[0]) else float(g["lat"].iloc[0]),
                "lon": None if pd.isna(g["lon"].iloc[0]) else float(g["lon"].iloc[0]),
                "storeType": g["storeType"].iloc[0],
                "orders": int(g["orderNumber"].nunique()),
                "qty": int(g["qty"].sum()),
                "wholesale": round(float(g["lineWholesale"].sum()), 2),
                "productTypes": [t for t, _ in type_counts.most_common()],
                "themes": [t for t, _ in theme_counts.most_common(5)],
                "topProducts": [
                    {"name": p, "qty": int(r["qty"]), "wholesale": round(float(r["wholesale"]), 2)}
                    for p, r in prod_counts.head(12).iterrows()
                ],
            }
        )
    retailers.sort(key=lambda x: x["wholesale"], reverse=True)

    # Areas (city/state)
    areas = []
    for (city, state), g in df.groupby(["city", "state"]):
        type_counts = Counter(g["productType"])
        theme_counts = Counter(t for lst in g["themes"] for t in lst)
        store_types = Counter(g.drop_duplicates("retailerId")["storeType"])
        lat = g["lat"].dropna()
        lon = g["lon"].dropna()
        areas.append(
            {
                "city": city,
                "state": state,
                "zip": g["zip"].mode().iloc[0] if len(g["zip"].mode()) else "",
                "lat": float(lat.mean()) if len(lat) else None,
                "lon": float(lon.mean()) if len(lon) else None,
                "retailers": int(g["retailerId"].nunique()),
                "orders": int(g["orderNumber"].nunique()),
                "qty": int(g["qty"].sum()),
                "wholesale": round(float(g["lineWholesale"].sum()), 2),
                "productTypes": [{"type": t, "count": c} for t, c in type_counts.most_common()],
                "themes": [{"theme": t, "count": c} for t, c in theme_counts.most_common(6)],
                "storeTypes": [{"type": t, "count": c} for t, c in store_types.most_common()],
                "retailerIds": list(g["retailerId"].unique()[:40]),
            }
        )
    areas.sort(key=lambda x: x["wholesale"], reverse=True)

    # States
    states = []
    for state, g in df.groupby("state"):
        states.append(
            {
                "state": state,
                "retailers": int(g["retailerId"].nunique()),
                "orders": int(g["orderNumber"].nunique()),
                "qty": int(g["qty"].sum()),
                "wholesale": round(float(g["lineWholesale"].sum()), 2),
                "cities": int(g[["city", "state"]].drop_duplicates().shape[0]),
                "topProducts": [
                    {"name": p, "qty": int(q)}
                    for p, q in g.groupby("product")["qty"].sum().sort_values(ascending=False).head(8).items()
                ],
            }
        )
    states.sort(key=lambda x: x["wholesale"], reverse=True)

    # Buyer ZIP rollup for leads
    zip_rows = []
    for z, g in df[df["zip"] != ""].groupby("zip"):
        top = (
            g.groupby("product")["qty"].sum().sort_values(ascending=False).head(8).index.tolist()
        )
        lat = g["lat"].dropna()
        lon = g["lon"].dropna()
        if lat.empty:
            continue
        zip_rows.append(
            {
                "zip": z,
                "lat": float(lat.iloc[0]),
                "lon": float(lon.iloc[0]),
                "wholesale": float(g["lineWholesale"].sum()),
                "retailers": int(g["retailerId"].nunique()),
                "topProducts": top,
            }
        )
    buyer_zip_df = pd.DataFrame(zip_rows)
    leads = build_opportunities(buyer_zip_df)

    # Product-type affinity by region (for lead matching)
    affinity = []
    for ptype, g in df.groupby("productType"):
        for (city, state), gg in g.groupby(["city", "state"]):
            if gg["retailerId"].nunique() < 1:
                continue
            affinity.append(
                {
                    "productType": ptype,
                    "city": city,
                    "state": state,
                    "retailers": int(gg["retailerId"].nunique()),
                    "qty": int(gg["qty"].sum()),
                    "wholesale": round(float(gg["lineWholesale"].sum()), 2),
                }
            )
    affinity.sort(key=lambda x: x["wholesale"], reverse=True)

    product_types = [
        {
            "type": t,
            "products": int(g["product"].nunique()),
            "retailers": int(g["retailerId"].nunique()),
            "qty": int(g["qty"].sum()),
            "wholesale": round(float(g["lineWholesale"].sum()), 2),
        }
        for t, g in df.groupby("productType")
    ]
    product_types.sort(key=lambda x: x["wholesale"], reverse=True)

    themes = [
        {
            "theme": theme,
            "retailers": int(g["retailerId"].nunique()),
            "qty": int(g["qty"].sum()),
            "wholesale": round(float(g["lineWholesale"].sum()), 2),
        }
        for theme, g in df.explode("themes").groupby("themes")
    ]
    themes.sort(key=lambda x: x["wholesale"], reverse=True)

    meta = {
        "generatedFrom": CSV_PATH.name,
        "lineItems": int(len(df)),
        "retailers": int(df["retailerId"].nunique()),
        "products": int(df["product"].nunique()),
        "states": int(df["state"].nunique()),
        "cities": int(df[["city", "state"]].drop_duplicates().shape[0]),
        "orders": int(df["orderNumber"].nunique()),
        "totalWholesale": round(float(df["lineWholesale"].sum()), 2),
        "totalQty": int(df["qty"].sum()),
        "dateRange": {
            "min": df["orderDate"].min(),
            "max": df["orderDate"].max(),
        },
        "note": "All retailers in the export are existing buyers. Lead ZIPs are nearby non-buyer postal codes ranked by proximity to buyer demand.",
    }

    payloads = {
        "meta.json": meta,
        "products.json": products,
        "retailers.json": retailers,
        "areas.json": areas,
        "states.json": states,
        "leads.json": leads,
        "affinity.json": affinity[:2000],
        "productTypes.json": product_types,
        "themes.json": themes,
    }
    for name, data in payloads.items():
        path = OUT_DIR / name
        with path.open("w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False)
        print(f"Wrote {path} ({path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
