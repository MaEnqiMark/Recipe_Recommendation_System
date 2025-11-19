#!/usr/bin/env python3
"""
Build an ingredient -> nutrition mapping table (no normalization, light fuzzy matching).

Input:
  - recipe_ingredients.csv  (needs at least: ingredient_name)
  - FOOD-DATA-GROUP.all.normalized_mg.csv
      (needs at least: food + nutrient columns)

Output:
  - ingredient_nutrition_mapping.csv
    columns:
        ingredient_name            (from recipes)
        nutrition_ingredient_name  (food from nutrition.csv)
        ... all nutrition columns ...
  - unmatched_ingredients.txt
    one unmatched ingredient_name per line

Notes:
  - Matching is based ONLY on raw text names (no normalization).
  - Nutrition table is deduplicated on the raw 'food' string.
  - Any recipe ingredient we can't match is simply left out, and its
    original name is written to unmatched_ingredients.txt.
"""

import pandas as pd
from tqdm import tqdm
from rapidfuzz import process, fuzz

# ---------------------------------------------------------------------
# Config: paths (change if needed)
# ---------------------------------------------------------------------
RECIPE_INGR_PATH = "recipe_ingredients.csv"
NUTRITION_PATH   = "FOOD-DATA-GROUP.all.normalized_mg.csv"
OUTPUT_PATH      = "tempTest.csv"
UNMATCHED_PATH   = "unmatched_ingredients.txt"

# Fuzzy matching parameters
FUZZY_THRESHOLD = 90  # "light" fuzzy; increase for stricter, lower for looser


# ---------------------------------------------------------------------
# 1. Load data
# ---------------------------------------------------------------------
print("Loading CSVs...")
recipes = pd.read_csv(RECIPE_INGR_PATH)
nutri   = pd.read_csv(NUTRITION_PATH)

if "ingredient_name" not in recipes.columns:
    raise ValueError("recipe_ingredients.csv must have an 'ingredient_name' column")
if "food" not in nutri.columns:
    raise ValueError("nutrition CSV must have a 'food' column with ingredient names")

# Ensure 'food' is string
nutri["food"] = nutri["food"].astype(str)

# Deduplicate nutrition rows on the raw food name
before_rows = len(nutri)
nutri = nutri.drop_duplicates(subset="food", keep="first").reset_index(drop=True)
after_rows = len(nutri)
print(f"Nutrition rows before dedup: {before_rows}, after dedup: {after_rows}")

# Precompute lowercase version for case-insensitive matching
nutri["food_lower"] = nutri["food"].str.lower()
nutri_food = nutri["food"]
nutri_food_lower = nutri["food_lower"]
nutri_food_list = nutri_food.tolist()  # for rapidfuzz


# ---------------------------------------------------------------------
# 2. Matching helper
# ---------------------------------------------------------------------
def find_best_nutrition_index(recipe_name: str, fuzzy_threshold: int = FUZZY_THRESHOLD):
    """
    Given a raw recipe ingredient name, return the index of the best-matching
    row in nutri (or None if nothing looks good enough).

    Deterministic steps (in order):

      1. Exact match on nutri['food'] (case-sensitive).
      2. Exact match on nutri['food_lower'] (case-insensitive).
      3. Fuzzy match on nutri['food'] with a minimum score threshold.
    """
    if not isinstance(recipe_name, str):
        return None

    # Strip leading/trailing whitespace only (no other normalization)
    raw = recipe_name.strip()
    if not raw:
        return None

    # 1) exact, case-sensitive match
    exact = nutri_food[nutri_food == raw]
    if not exact.empty:
        return exact.index[0]

    # 2) exact, case-insensitive match
    lower = raw.lower()
    exact_lower = nutri_food_lower[nutri_food_lower == lower]
    if not exact_lower.empty:
        return exact_lower.index[0]

    # 3) light fuzzy match on raw 'food' values
    match = process.extractOne(raw, nutri_food_list, scorer=fuzz.WRatio)
    if match is None:
        return None

    match_food, score, idx = match
    if score < fuzzy_threshold:
        return None

    # idx is positional in nutri_food_list; convert to dataframe index
    return nutri_food.index[idx]


# ---------------------------------------------------------------------
# 3. Build mapping: unique recipe ingredient -> nutrition ingredient
# ---------------------------------------------------------------------
print("Matching unique recipe ingredient names to nutrition data (no normalization)...")
unique_recipe_names = sorted(recipes["ingredient_name"].dropna().unique().tolist())

mapping_rows = []
unmatched = []

for raw_name in tqdm(unique_recipe_names, desc="Matching ingredients", unit="ingredient"):
    idx = find_best_nutrition_index(raw_name)
    if idx is None:
        unmatched.append(raw_name)
        continue

    nutrition_name = nutri.loc[idx, "food"]
    mapping_rows.append({
        "ingredient_name": raw_name,
        "nutrition_ingredient_name": nutrition_name
    })

mapping_df = pd.DataFrame(mapping_rows)

print(f"\nMatched {len(mapping_df)} unique ingredients "
      f"out of {len(unique_recipe_names)} total unique recipe ingredients.")
if unmatched:
    print(f"Unmatched unique ingredients (will NOT appear in output): {len(unmatched)}")
    for u in unmatched[:10]:
        print("  -", u)

# ---------------------------------------------------------------------
# 4. Ingredient-level mapping -> add nutrition columns
# ---------------------------------------------------------------------
print("Joining ingredient-level mapping with nutrition facts...")

# nutrition columns: everything except the helper 'food_lower'
exclude_cols = {"food_lower"}
nutri_cols = [c for c in nutri.columns if c not in exclude_cols]

ingredient_mapping = mapping_df.merge(
    nutri[nutri_cols],
    left_on="nutrition_ingredient_name",
    right_on="food",
    how="left",
    suffixes=("", "_nutri")
)

# Drop helper columns if any remain besides 'food'
drop_cols = [c for c in ["food_lower"] if c in ingredient_mapping.columns]
if drop_cols:
    ingredient_mapping.drop(columns=drop_cols, inplace=True)

# Reorder: ingredient_name, nutrition_ingredient_name, then nutrients
front_cols = ["ingredient_name", "nutrition_ingredient_name"]
other_cols = [c for c in ingredient_mapping.columns if c not in front_cols]
ingredient_mapping = ingredient_mapping[front_cols + other_cols]

# ---------------------------------------------------------------------
# 5. Save
# ---------------------------------------------------------------------
print(f"Saving unmatched ingredient list to {UNMATCHED_PATH} ...")
with open(UNMATCHED_PATH, "w", encoding="utf-8") as f:
    for u in unmatched:
        f.write(u + "\n")

print(f"Writing output to {OUTPUT_PATH} ...")
ingredient_mapping.to_csv(OUTPUT_PATH, index=False)
print("Done ✅")
