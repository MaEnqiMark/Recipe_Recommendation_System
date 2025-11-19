#!/usr/bin/env python3
"""
Quick analysis of ingredient→nutrition mapping vs FOOD_ALL dataset.

- Checks row counts
- Cross-compares columns to see what's missing / extra
"""

from pathlib import Path
import pandas as pd

# ===== CONFIG: edit these filenames if needed =====
INGREDIENT_MAPPING_CSV = "ingredient_nutrition_mapping_merged.csv"
FOOD_ALL_CSV           = "FOOD-DATA-GROUP.all.normalized_mg.csv"
# ==================================================


def main():
    mapping_path = Path(INGREDIENT_MAPPING_CSV)
    food_path    = Path(FOOD_ALL_CSV)

    if not mapping_path.exists():
        raise FileNotFoundError(f"Ingredient mapping CSV not found: {mapping_path}")
    if not food_path.exists():
        raise FileNotFoundError(f"FOOD_ALL CSV not found: {food_path}")

    # Load both tables
    mapping_df = pd.read_csv(mapping_path)
    food_df    = pd.read_csv(food_path)

    # Row counts
    print("=== ROW COUNTS ===")
    print(f"Ingredient mapping: {len(mapping_df)} rows")
    print(f"FOOD_ALL:           {len(food_df)} rows\n")

    # Column sets
    mapping_cols = set(mapping_df.columns)
    food_cols    = set(food_df.columns)

    # You might not care about the FOOD name column when comparing nutrition fields.
    # If you want to include it, just remove this discard.
    food_cols_for_compare = food_cols.copy()
    food_cols_for_compare.discard("food")

    # Columns present in both (intersection)
    in_both = sorted(mapping_cols & food_cols_for_compare)

    # Columns present in FOOD_ALL but missing from mapping
    missing_in_mapping = sorted(food_cols_for_compare - mapping_cols)

    # Columns present in mapping but not in FOOD_ALL
    extra_in_mapping = sorted(mapping_cols - food_cols_for_compare)

    print("=== COLUMN OVERVIEW ===")
    print(f"Ingredient mapping columns ({len(mapping_cols)}):")
    print(mapping_df.columns.tolist())
    print()
    print(f"FOOD_ALL columns ({len(food_cols)}):")
    print(food_df.columns.tolist())
    print()

    print("=== COLUMN COMPARISON ===")
    print(f"Columns in BOTH mapping and FOOD_ALL ({len(in_both)}):")
    print(in_both)
    print()

    print(f"Columns in FOOD_ALL but MISSING from mapping ({len(missing_in_mapping)}):")
    print(missing_in_mapping)
    print()

    print(f"Columns in mapping but NOT in FOOD_ALL ({len(extra_in_mapping)}):")
    print(extra_in_mapping)
    print()


if __name__ == "__main__":
    main()
