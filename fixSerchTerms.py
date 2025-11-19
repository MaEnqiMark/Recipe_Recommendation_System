#!/usr/bin/env python3
import pandas as pd

INPUT = "recipe_ingredients.csv"
OUTPUT = "recipe_ingredients.cleaned.csv"

df = pd.read_csv(INPUT)

def replace_quotes(val):
    if isinstance(val, str):
        return val.replace('"', "'")
    return val

# Apply to every cell
df = df.applymap(replace_quotes)

df.to_csv(OUTPUT, index=False)
print("Done! Saved cleaned CSV to:", OUTPUT)
