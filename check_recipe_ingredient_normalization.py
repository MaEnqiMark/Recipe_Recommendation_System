#!/usr/bin/env python3
"""
check_recipe_ingredient_normalization.py

Goal: detect ingredient names that were not normalized well.

Reads:
  - recipe_ingredients_normalized.csv
      (must contain: ingredient_name, ingredient_name_normalized)

Does:
  - recomputes a *better* normalized version:
      - decodes HTML entities (&quot;, &#8531, etc.)
      - strips HTML tags (<a href=...> etc.)
      - removes weird symbols like %, quotes, etc.
      - then applies the same token cleaning logic
  - compares old vs new normalization
  - flags suspicious rows (different or empty)
  - writes a CSV report with:
      ingredient_name, old_normalized, new_normalized, flags

Output:
  - ingredient_name_normalization_check.csv
"""

import re
import html
import pandas as pd
from tqdm import tqdm

# ============= EDIT PATH IF NEEDED ==================
RECIPE_PATH = "recipe_ingredients_normalized.csv"
OUTPUT_PATH = "ingredient_name_normalization_check.csv"

RAW_COL     = "ingredient_name"
OLD_NORM_COL = "ingredient_name_normalized"
# ====================================================

# Same general stopwords as before, can tweak as needed
STOPWORDS = {
    "chopped", "minced", "sliced", "shredded", "fresh", "dried", "canned",
    "drained", "large", "small", "extra", "virgin", "unsalted", "low",
    "fat", "reduced", "sodium", "boneless", "skinless", "raw", "cooked",
    "lean"
}

def clean_html_and_symbols(s: str) -> str:
    """Decode HTML entities and strip HTML tags and odd leading symbols."""
    if not isinstance(s, str):
        return ""

    # Decode HTML entities: &quot;, &#8531;, etc.
    s = html.unescape(s)

    # Remove HTML tags: <a href="...">, </a>, etc.
    s = re.sub(r"<[^>]+>", " ", s)

    # Strip leading/trailing quotes, percent signs, ampersands etc.
    s = s.strip().lstrip('\'"&#% ').rstrip()

    return s

def normalize_name_v2(s: str) -> str:
    """Improved normalization for checking."""
    s = clean_html_and_symbols(s)
    s = s.lower()
    # Keep only letters and spaces
    s = re.sub(r"[^a-z\s]", " ", s)
    tokens = [t for t in s.split() if t not in STOPWORDS]

    # Very simple singularization
    tokens = [t[:-1] if t.endswith("s") and len(t) > 3 else t for t in tokens]

    return " ".join(tokens)

def main():
    print(f"Loading recipe ingredients from {RECIPE_PATH} ...")
    df = pd.read_csv(RECIPE_PATH)

    if RAW_COL not in df.columns:
        raise ValueError(f"Expected '{RAW_COL}' column in {RECIPE_PATH}.")
    if OLD_NORM_COL not in df.columns:
        raise ValueError(f"Expected '{OLD_NORM_COL}' column in {RECIPE_PATH}.")

    tqdm.pandas(desc="Recomputing normalized names (v2)")
    df["new_normalized"] = df[RAW_COL].progress_apply(normalize_name_v2)

    # Flags
    def flag_row(row):
        flags = []
        raw = row[RAW_COL] if isinstance(row[RAW_COL], str) else ""
        old = row[OLD_NORM_COL] if isinstance(row[OLD_NORM_COL], str) else ""
        new = row["new_normalized"] if isinstance(row["new_normalized"], str) else ""

        if not old.strip():
            flags.append("old_empty")
        if not new.strip():
            flags.append("new_empty")

        if old.strip() != new.strip():
            flags.append("differs")

        # Suspicious characters in raw
        if any(ch in raw for ch in ['<', '>', '&', '%', '#', '"']):
            flags.append("raw_has_html_or_symbols")

        return ",".join(flags)

    print("Flagging suspicious rows...")
    df["flags"] = df.apply(flag_row, axis=1)

    # Only keep rows that actually have some issue
    issues = df[df["flags"] != ""]

    print(f"Total rows: {len(df)}")
    print(f"Rows with potential normalization issues: {len(issues)}")

    # Only output relevant columns
    out_cols = [RAW_COL, OLD_NORM_COL, "new_normalized", "flags"]
    for c in out_cols:
        if c not in issues.columns:
            raise ValueError(f"Missing expected column '{c}' in issues dataframe.")
    issues = issues[out_cols]

    print(f"Writing report to {OUTPUT_PATH} ...")
    issues.to_csv(OUTPUT_PATH, index=False)

    # Show a few problematic examples in console
    print("\nSample problematic rows:")
    for _, row in issues.head(20).iterrows():
        print(f"- RAW: {row[RAW_COL]!r}")
        print(f"  OLD: {row[OLD_NORM_COL]!r}")
        print(f"  NEW: {row['new_normalized']!r}")
        print(f"  FLAGS: {row['flags']}")
        print()

    print("Done ✅")
    print("Open ingredient_name_normalization_check.csv to inspect and decide how to fix/update normalization.")

if __name__ == "__main__":
    main()
