#!/usr/bin/env python3
"""
match_ingredients_to_nutrition.py

Reads:
  - recipe_ingredients_normalized.csv
      (must contain: recipe_id, ingredient_name, ingredient_name_normalized, ...)
  - nutrition_normalized.csv
      (must contain: food, food_normalized, plus nutrition columns)

Does:
  - exact match on ingredient_name_normalized ↔ food_normalized
  - if match found: outputs recipe + nutrition row
  - if no match: skips (can be handled later with NL / manual mapping)

Writes:
  - recipe_ingredient_nutrition_matches.csv
"""

import pandas as pd
from tqdm import tqdm

# ================== EDIT THESE PATHS IF NEEDED ==================

RECIPE_PATH          = "recipe_ingredients_normalized.csv"
NUTRITION_PATH       = "nutrition_normalized.csv"
OUTPUT_MATCHES_PATH  = "recipe_ingredient_nutrition_matches.csv"
UNMATCHED_LIST_PATH  = "unmatched_ingredients.txt"

# Column names
RECIPE_ID_COL        = "recipe_id"
RECIPE_NAME_COL      = "ingredient_name"
RECIPE_NORM_COL      = "ingredient_name_normalized"

NUTRITION_NAME_COL   = "food"
NUTRITION_NORM_COL   = "food_normalized"

# ================================================================

def main():
    print(f"Loading recipes from {RECIPE_PATH} ...")
    recipes = pd.read_csv(RECIPE_PATH)

    print(f"Loading nutrition from {NUTRITION_PATH} ...")
    nutrition = pd.read_csv(NUTRITION_PATH)

    # Basic column checks
    for col, name in [
        (RECIPE_NAME_COL, "recipe name"),
        (RECIPE_NORM_COL, "recipe normalized name"),
        (RECIPE_ID_COL, "recipe id"),
    ]:
        if col not in recipes.columns:
            raise ValueError(f"Expected column '{col}' ({name}) in {RECIPE_PATH}")

    for col, name in [
        (NUTRITION_NAME_COL, "nutrition food name"),
        (NUTRITION_NORM_COL, "nutrition normalized name"),
    ]:
        if col not in nutrition.columns:
            raise ValueError(f"Expected column '{col}' ({name}) in {NUTRITION_PATH}")

    # Build a lookup map from normalized nutrition name -> row index
    print("Building nutrition lookup map (normalized name → row index)...")
    nutri_map = {}
    for idx, row in nutrition.iterrows():
        norm = row[NUTRITION_NORM_COL]
        if isinstance(norm, str) and norm.strip():
            # If duplicates exist, first one wins. You can change this policy if needed.
            nutri_map.setdefault(norm, idx)

    print(f"Nutrition lookup entries: {len(nutri_map)}")

    results = []
    unmatched = set()

    print("Matching recipe ingredients to nutrition (exact normalized match)...")
    for _, r in tqdm(recipes.iterrows(), total=len(recipes), unit="row", desc="Matching"):
        norm = r[RECIPE_NORM_COL]

        if not isinstance(norm, str) or not norm.strip():
            unmatched.add(r[RECIPE_NAME_COL])
            continue

        idx = nutri_map.get(norm)
        if idx is None:
            unmatched.add(r[RECIPE_NAME_COL])
            continue

        nrow = nutrition.loc[idx]

        # Base output row
        out = {
            RECIPE_ID_COL: r[RECIPE_ID_COL],
            "recipe_ingredient_name": r[RECIPE_NAME_COL],
            "ingredient_name_normalized": norm,
            "nutrition_ingredient_name": nrow[NUTRITION_NAME_COL],
            "nutrition_name_normalized": nrow[NUTRITION_NORM_COL],
        }

        # Add all nutrition columns (everything except name + normalized name)
        for col in nutrition.columns:
            if col in (NUTRITION_NAME_COL, NUTRITION_NORM_COL):
                continue
            out[col] = nrow[col]

        results.append(out)

    matches_df = pd.DataFrame(results)

    print(f"\nMatched rows: {len(matches_df)}")
    print(f"Unique unmatched ingredient names: {len(unmatched)}")

    print(f"\nWriting matches to {OUTPUT_MATCHES_PATH} ...")
    matches_df.to_csv(OUTPUT_MATCHES_PATH, index=False)

    if unmatched:
        print(f"Writing unmatched ingredient names to {UNMATCHED_LIST_PATH} ...")
        with open(UNMATCHED_LIST_PATH, "w", encoding="utf-8") as f:
            for name in sorted(unmatched):
                f.write(name + "\n")

    print("\nDone ✅")
    print("Next step: use the unmatched_ingredients.txt list for NL / manual mapping.")

if __name__ == "__main__":
    main()
