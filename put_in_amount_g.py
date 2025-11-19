import argparse, sqlite3, json, math, re, shutil
from pathlib import Path
import pandas as pd
from tqdm.auto import tqdm  # ✅ progress bar

# ---------- constants ----------
VOL_TO_ML = {
    "teaspoon": 4.92892, "tsp": 4.92892,
    "tablespoon": 14.7868, "tbsp": 14.7868, "tbs": 14.7868,
    "cup": 236.588, "c": 236.588,
    "fluid_ounce": 29.5735, "fl_oz": 29.5735,
    "pint": 473.176, "pt": 473.176,
    "quart": 946.353, "qt": 946.353,
    "gallon": 3785.41, "gal": 3785.41,
    "milliliter": 1.0, "ml": 1.0,
    "liter": 1000.0, "l": 1000.0,
}
CUP_ML = 236.588
MASS_UNITS = {"g","gram","grams","kg","kilogram","kilograms","oz","ounce","ounces","lb","lbs","pound","pounds"}
PIECE_TOKENS = {"clove","leaf","slice","stick","head","bunch","piece","pinch","dash","sprig","chip",
                "cloves","leaves","slices","sticks","heads","bunches","pieces"}
CONTAINER_TOKENS = {"can","bottle","bottles","pack","package","packages","bag","bags"}

# ---------- canonicalization ----------
def canonical_key(name: str) -> str:
    n = (name or "").lower().strip()
    n = re.sub(r"\b(chopped|minced|shredded|diced|grated|fresh|coarse|fine|ground|sifted|packed|large|medium|small)\b", "", n)
    n = re.sub(r"[^a-z0-9\s\-]+", "", n)
    n = re.sub(r"\s+", " ", n)
    return n.strip() or "(unknown)"

def is_null(x):
    return x is None or (isinstance(x, float) and math.isnan(x))

# ---------- load cache ----------
def load_cache(db_path: Path):
    conn = sqlite3.connect(str(db_path))
    cur = conn.execute("SELECT payload FROM cache")
    cache = {}
    for (payload,) in cur:
        try:
            obj = json.loads(payload)
            k = str(obj.get("key") or "")
            if not k:
                continue
            cache[k] = {"unit_type": (obj.get("unit_type") or "").lower(), "value": obj.get("value")}
        except Exception:
            continue
    conn.close()
    return cache

# ---------- conversions ----------
def to_ml(qty_mean, unit_raw):
    if unit_raw is None or qty_mean is None:
        return None
    u = str(unit_raw).strip().lower().replace(".", "").replace("-", " ")
    return float(qty_mean) * VOL_TO_ML[u] if u in VOL_TO_ML else None

def to_cups(qty_mean, unit_raw):
    if unit_raw is None or qty_mean is None:
        return None
    u = str(unit_raw).strip().lower().replace(".", "").replace("-", " ")
    if u in ("cup","c"):
        return float(qty_mean)
    if u in VOL_TO_ML:
        return float(qty_mean) * VOL_TO_ML[u] / CUP_ML
    return None

# ---------- compute amount ----------
def compute_amount_g(ing, factor):
    if not is_null(ing.get("qty_g")):
        try: return float(ing["qty_g"])
        except: pass
    try:
        qty_mean = float(ing["qty_mean"]) if ing.get("qty_mean") is not None else None
    except: qty_mean = None
    try:
        qty_ml = float(ing["qty_ml"]) if ing.get("qty_ml") is not None else None
    except: qty_ml = None
    unit_raw = ing.get("unit_raw")

    if not factor or factor.get("value") in (None, "", "null"):
        return None
    unit_type = (factor.get("unit_type") or "").lower()
    try:
        value = float(factor["value"])
    except Exception:
        return None

    if unit_type == "g_per_ml":
        if qty_ml is not None:
            return qty_ml * value
        ml = to_ml(qty_mean, unit_raw)
        return ml * value if ml else None

    if unit_type == "g_per_cup":
        cups = to_cups(qty_mean, unit_raw)
        if cups:
            return cups * value
        if qty_ml:
            return (qty_ml / CUP_ML) * value
        return None

    if unit_type == "g_per_unit":
        if qty_mean is not None:
            u = str(unit_raw or "").lower()
            if (not u) or (u not in MASS_UNITS and (u in PIECE_TOKENS or u not in VOL_TO_ML)):
                return qty_mean * value
        return None

    if unit_type == "per_container_g":
        if qty_mean is not None:
            u = str(unit_raw or "").lower()
            if (not u) or (u in CONTAINER_TOKENS):
                return qty_mean * value
        return None

    return None

# ---------- main ----------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", required=True, dest="in_path")
    ap.add_argument("--db", required=True, dest="db_path")
    ap.add_argument("--out", dest="out_path")
    ap.add_argument("--inplace", action="store_true")
    args = ap.parse_args()

    in_path = Path(args.in_path)
    db_path = Path(args.db_path)
    out_path = Path(args.out_path) if args.out_path else None

    if not out_path and not args.inplace:
        raise SystemExit("Specify --out or use --inplace")

    cache = load_cache(db_path)
    df = pd.read_csv(in_path, low_memory=False)

    new_col = []
    print(f"Processing {len(df)} recipes...")
    for _, row in tqdm(df.iterrows(), total=len(df), desc="Computing amount_g"):
        ings_str = row.get("ingredients_parsed")
        try:
            ings = json.loads(ings_str) if isinstance(ings_str, str) else []
        except Exception:
            import ast
            try:
                ings = ast.literal_eval(ings_str)
            except:
                ings = []

        if not isinstance(ings, list):
            ings = []

        out_list = []
        for ing in ings:
            if not isinstance(ing, dict):
                continue
            key = canonical_key(ing.get("name") or "")
            factor = cache.get(key)
            amount_g = compute_amount_g(ing, factor)
            filled = dict(ing)
            filled["amount_g"] = None if amount_g is None else float(amount_g)
            out_list.append(filled)

        new_col.append(json.dumps(out_list, ensure_ascii=False))

    df["ingredients_parsed_with_amount_g"] = new_col

    if args.inplace:
        backup = in_path.with_suffix(in_path.suffix + ".bak")
        shutil.copy2(in_path, backup)
        df.to_csv(in_path, index=False)
        print(f"✅ Overwrote {in_path} (backup at {backup})")
    else:
        df.to_csv(out_path, index=False)
        print(f"✅ Wrote {out_path}")

if __name__ == "__main__":
    main()
