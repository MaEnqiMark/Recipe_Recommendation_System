import pandas as pd
from pathlib import Path


csv_path = Path.cwd() / "FINAL FOOD DATASET" / "FOOD-DATA-GROUP5.csv"
assert csv_path.exists(), f"CSV not found: {csv_path}"

pd.options.display.max_columns = 100
df_raw = pd.read_csv(csv_path)
print("Shape:", df_raw.shape)
print("Columns:", list(df_raw.columns))
dupe_count = df_raw.duplicated().sum()
print(f"\nDuplicate rows: {dupe_count}")

df = df_raw.copy()

# 1. define unit categories
grams_cols = [
    "Fat", "Saturated Fats", "Monounsaturated Fats", "Polyunsaturated Fats",
    "Carbohydrates", "Sugars", "Protein", "Dietary Fiber", "Water"
]


#convert all to mg
df[grams_cols] = df[grams_cols] * 1000          # g → mg

print(df.head(3)[[c for c in df.columns if c.endswith("mg_per_100g")][:8]])


out_path = "FINAL FOOD DATASET/mg_normalized/FOOD-DATA-GROUP5.normalized_mg.csv"
df.to_csv(out_path, index=False)
print(f"✅ Saved fully unit-normalized dataset → {out_path}")
