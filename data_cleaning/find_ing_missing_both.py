# find_missing_qtys.py
import pandas as pd
import json
from pathlib import Path
import math

def is_null(x):
    return x is None or (isinstance(x, float) and math.isnan(x))

def main():
    # Adjust path if needed
    csv_path = Path("recipes_w_search_terms.processed.csv")
    if not csv_path.exists():
        raise FileNotFoundError("Could not find recipes_w_search_terms.processed.csv")

    df = pd.read_csv(csv_path)

    if "ingredients_parsed" not in df.columns:
        raise ValueError("CSV missing 'ingredients_parsed' column")

    missing = []
    for _, row in df.iterrows():
        rid = row.get("id")
        rname = row.get("name")
        try:
            ings = json.loads(row["ingredients_parsed"])
        except Exception:
            continue

        for ing in ings:
            if is_null(ing.get("qty_g")) and is_null(ing.get("qty_ml")):
                missing.append({
                    "recipe_id": rid,
                    "recipe_name": rname,
                    "raw": ing.get("raw"),
                    "name": ing.get("name"),
                    "unit_raw": ing.get("unit_raw"),
                    "qty_low": ing.get("qty_low"),
                    "qty_high": ing.get("qty_high"),
                    "qty_mean": ing.get("qty_mean"),
                    "has_range": ing.get("has_range"),
                })
                if len(missing) >= 100:
                    break
        if len(missing) >= 100:
            break

    # Print results
    if not missing:
        print("No ingredients with both qty_g and qty_ml missing.")
        return

    print(f"=== First {len(missing)} ingredients with both qty_g and qty_ml missing ===")
    for i, m in enumerate(missing, 1):
        print(f"\n[{i}] recipe_id={m['recipe_id']} | {m['recipe_name']}")
        print(f" raw      : {m['raw']}")
        print(f" name     : {m['name']}")
        print(f" unit_raw : {m['unit_raw']}")
        print(f" qty_mean : {m['qty_mean']} (low={m['qty_low']}, high={m['qty_high']}, range={m['has_range']})")

if __name__ == "__main__":
    main()
