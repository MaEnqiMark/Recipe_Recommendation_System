#!/usr/bin/env python3
import pandas as pd

INPUT_CSV = "ingredient_nutrition_mapping_merged.csv"
OUTPUT_CSV = "ingredient_nutrition_mapping_cleaned.csv"

def main():
    # Load merged table
    df = pd.read_csv(INPUT_CSV)

    # Keep only the desired columns (in this order)
    keep_cols = [
        "ingredient_name",
        "nutrition_ingredient_name",
        "Protein",
        "Fat",
        "Saturated Fats",
        "Sugars",
        "Caloric Value",
        "Carbohydrates",
    ]
    df = df[keep_cols].copy()

    # First rename the first two columns
    df = df.rename(columns={
        "ingredient_name": "ingredient_name",
        "nutrition_ingredient_name": "nutrition_name",
    })

    # Then normalize all column names: lowercase + spaces -> underscores
    df.columns = [c.lower().replace(" ", "_") for c in df.columns]

    # Save result
    df.to_csv(OUTPUT_CSV, index=False)
    print(f"Saved cleaned mapping to {OUTPUT_CSV}")

if __name__ == "__main__":
    main()
