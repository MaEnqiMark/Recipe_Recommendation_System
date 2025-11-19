# collect_missing_factors.py
# Usage:
#   python collect_missing_factors.py \
#       --in recipes_w_search_terms.processed.csv \
#       --out_csv missing_factors_candidates.csv \
#       --out_txt missing_factors_candidates.txt

import argparse, json, re, math, ast
from collections import defaultdict, Counter
import pandas as pd
from pathlib import Path

MASS_UNITS = {"g","gram","grams","kg","kilogram","kilograms","oz","ounce","ounces","lb","lbs","pound","pounds"}
VOL_UNITS  = {"ml","milliliter","milliliters","l","liter","liters","cup","c","tablespoon","tbsp","tbs","teaspoon","tsp","pint","quart","gallon","fluid_ounce","fl_oz"}
PIECE_TOKENS = {"clove","cloves","leaf","leaves","slice","slices","stick","sticks","head","heads","bunch","bunches","piece","pieces","pinch","pinches","dash","sprig","sprigs"}
CONTAINER_TOKENS = {"can","bottle","bottles","pack","package","packages","bag","bags"}

def is_null(x):
    return x is None or (isinstance(x, float) and math.isnan(x))

def canonical_key(name: str) -> str:
    n = (name or "").lower().strip()
    n = re.sub(r"\b(chopped|minced|shredded|diced|grated|fresh|coarse|fine|ground|sifted|packed|large|medium|small)\b", "", n)
    n = re.sub(r"[^a-z0-9\s\-]+", "", n)
    n = re.sub(r"\s+", " ", n)
    return n.strip()

def guess_need(units_seen: set, saw_ml: bool, saw_count: bool) -> str:
    if "cup" in units_seen:
        return "g_per_cup (or g_per_ml if density known)"
    if any(u in VOL_UNITS for u in units_seen) or saw_ml:
        return "g_per_ml (density) or g_per_cup"
    if any(u in PIECE_TOKENS for u in units_seen) or saw_count:
        return "g_per_unit (per piece)"
    if any(u in CONTAINER_TOKENS for u in units_seen):
        return "parenthetical mass/volume per container"
    return "g_per_unit or density (depends on ingredient form)"

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="in_path", default="recipes_w_search_terms.processed.csv")
    ap.add_argument("--out_csv", default="missing_factors_candidates.csv")
    ap.add_argument("--out_txt", default="missing_factors_candidates.txt")
    args = ap.parse_args()

    in_path = Path(args.in_path)
    if not in_path.exists():
        raise FileNotFoundError(f"Input file not found: {in_path}")

    df = pd.read_csv(in_path)
    if "ingredients_parsed" not in df.columns:
        raise ValueError("CSV missing 'ingredients_parsed' column")

    agg = defaultdict(lambda: {
        "key": "",
        "names_seen": Counter(),
        "units_seen": Counter(),
        "examples": [],
        "count_rows": 0,
        "saw_ml": False,
        "saw_count": False,
    })

    for _, row in df.iterrows():
        ings = row.get("ingredients_parsed")
        if isinstance(ings, str):
            try:
                ings = json.loads(ings)
            except Exception:
                try:
                    ings = ast.literal_eval(ings)
                except Exception:
                    continue
        if not isinstance(ings, list):
            continue

        for ing in ings:
            if not is_null(ing.get("qty_g")):
                continue

            name = (ing.get("name") or "").strip()
            key = canonical_key(name) or "(unknown)"

            rec = agg[key]
            rec["key"] = key
            rec["count_rows"] += 1

            unit = ing.get("unit_raw")
            if unit is not None:
                rec["units_seen"][str(unit)] += 1

            rec["names_seen"][name] += 1

            if not is_null(ing.get("qty_ml")):
                rec["saw_ml"] = True

            qty_mean = ing.get("qty_mean")
            if qty_mean is not None and (unit is None or (unit not in MASS_UNITS and unit not in VOL_UNITS)):
                rec["saw_count"] = True

            if len(rec["examples"]) < 3:
                rec["examples"].append(ing.get("raw"))

    rows = []
    for key, rec in agg.items():
        units = [u for u,_ in rec["units_seen"].most_common(8)]
        top_name = (rec["names_seen"].most_common(1)[0][0] if rec["names_seen"] else key)
        need = guess_need(set(units), rec["saw_ml"], rec["saw_count"])
        rows.append({
            "key": key,
            "representative_name": top_name,
            "occurrences_missing": rec["count_rows"],
            "units_seen": ", ".join(units) if units else "",
            "need": need,
            "example_raw_1": rec["examples"][0] if len(rec["examples"]) > 0 else "",
            "example_raw_2": rec["examples"][1] if len(rec["examples"]) > 1 else "",
            "example_raw_3": rec["examples"][2] if len(rec["examples"]) > 2 else "",
        })

    rows.sort(key=lambda r: r["occurrences_missing"], reverse=True)

    # Write CSV (structured view)
    out_csv = Path(args.out_csv)
    pd.DataFrame(rows).to_csv(out_csv, index=False)

    # Write full JSON to a text file (paste-friendly)
    out_txt = Path(args.out_txt)
    with out_txt.open("w", encoding="utf-8") as f:
        f.write(json.dumps(rows, indent=2, ensure_ascii=False))

    print(f"✅ Wrote CSV: {out_csv}")
    print(f"✅ Wrote JSON (full list) to: {out_txt}")
    print(f"Total unique ingredients needing factors: {len(rows)}")

if __name__ == "__main__":
    main()
