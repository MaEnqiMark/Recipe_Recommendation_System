#!/usr/bin/env python3
"""
NLP-based matcher for hard ingredient cases (batched + cached).

Run AFTER build_deterministic_mapping.py.

Inputs:
  - unmatched_ingredients.txt
        one ingredient_name (raw from recipes) per line
  - FOOD-DATA-GROUP.all.normalized_mg.csv
        same nutrition file as deterministic step

Output (append-only, resumable):
  - nlp_ingredient_mapping.csv
        ingredient_name
        ingredient_name_normalized
        decision            # 'MATCH' or 'NONE'
        nutrition_food      # 'food' from nutrition file, if MATCH
        nutrition_norm      # normalized name, if MATCH
        canonical_guess     # single generic noun: 'fish', 'bean', 'butter', ...
        confidence          # 0–1
        explanation         # short description
"""

import os
import re
import html
import json
import csv
import pandas as pd
from tqdm import tqdm
from rapidfuzz import process, fuzz
from openai import OpenAI

# ---------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------
UNMATCHED_PATH      = "unmatched_ingredients.txt"
NUTRITION_PATH      = "FOOD-DATA-GROUP.all.normalized_mg.csv"
OUTPUT_MAPPING_PATH = "nlp_ingredient_mapping.csv"

TOP_K_CANDIDATES      = 20
BATCH_SIZE            = 50
AUTO_MATCH_THRESHOLD  = 93
MAX_NEW_INGREDIENTS   = None   # set to None for "no limit"

OPENAI_MODEL          = "gpt-4.1-mini"

client = OpenAI()  # needs OPENAI_API_KEY in env

# ---------------------------------------------------------------------
# Normalization (same as deterministic script)
# ---------------------------------------------------------------------
STOPWORDS = {
    "chopped", "minced", "sliced", "shredded", "fresh", "dried", "canned",
    "drained", "large", "small", "extra", "virgin", "unsalted", "low",
    "fat", "reduced", "sodium", "boneless", "skinless", "raw", "cooked",
    "lean", "garnish", "garnishes", "hot", "cold", "tiny", "ripe",
    "seeded", "peeled", "pitted", "whole", "plain", "double",
    "g", "gram", "grams",
    "kg", "kilogram", "kilograms",
    "oz", "ounce", "ounces",
    "lb", "pound", "pounds",
    "tsp", "teaspoon", "teaspoons",
    "tbsp", "tablespoon", "tablespoons",
    "cup", "cups",
    "can", "cans",
    "package", "packages",
    "jar", "jars",
    "ml", "l", "liter", "liters",
    "inch", "inches",
    "bottle", "bottles",
    "container", "containers",
    "envelope", "envelopes",
    "packet", "packets",
    "bag", "bags",
    "box", "boxes",
    "frac", "amp", "nbsp",
    "and", "or",
}

def clean_html_and_symbols(s: str) -> str:
    if not isinstance(s, str):
        return ""
    s = html.unescape(s)
    s = re.sub(r"<[^>]+>", " ", s)
    s = re.sub(r"&[#a-zA-Z0-9]+;?", " ", s)
    s = s.strip().lstrip('\'"&#% ').rstrip()
    return s

def normalize_name(s: str) -> str:
    if not isinstance(s, str):
        return ""

    s = clean_html_and_symbols(s)
    s = s.lower()
    s = re.sub(r"[()]", " ", s)
    s = re.sub(r"\d+", " ", s)
    s = re.sub(r"[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]", " ", s)
    s = re.sub(r"[^a-z\s]", " ", s)

    tokens = []
    for t in s.split():
        if t in STOPWORDS:
            continue
        if len(t) <= 1:
            continue
        if t.endswith("s") and len(t) > 3:
            t = t[:-1]
        tokens.append(t)

    if not tokens:
        raw_tokens = re.findall(r"[a-z]+", s)
        for t in raw_tokens:
            if len(t) <= 1:
                continue
            if t.endswith("s") and len(t) > 3:
                t = t[:-1]
            tokens.append(t)

    return " ".join(tokens)

def generalize_head_noun(name: str) -> str:
    """Return a single generic noun, like 'fish', 'bean', 'butter'."""
    norm = normalize_name(name)
    tokens = norm.split()
    if not tokens:
        return ""
    return tokens[-1]

# ---------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------
def load_unmatched(path: str):
    if not os.path.exists(path):
        raise FileNotFoundError(f"Unmatched list not found: {path}")
    with open(path, "r", encoding="utf-8") as f:
        lines = [line.strip() for line in f if line.strip()]
    seen = set()
    out = []
    for x in lines:
        if x not in seen:
            seen.add(x)
            out.append(x)
    return out

def build_nutrition_candidates(nutrition_df: pd.DataFrame):
    if "food_normalized" in nutrition_df.columns:
        norm_series = nutrition_df["food_normalized"].fillna("").astype(str)
    else:
        norm_series = nutrition_df["food"].fillna("").astype(str).apply(normalize_name)
    return norm_series.tolist(), norm_series

def get_top_k_candidates(raw_ingredient: str,
                         nutrition_df: pd.DataFrame,
                         norm_list_all,
                         norm_series,
                         k: int):
    norm_name = normalize_name(raw_ingredient)
    if not norm_name:
        return norm_name, []

    fuzzy_matches = process.extract(
        norm_name,
        norm_list_all,
        scorer=fuzz.token_sort_ratio,
        limit=k,
    )
    candidate_idxs = {idx for _, _, idx in fuzzy_matches}

    tokens = norm_name.split()
    for tok in tokens:
        if len(tok) < 3:
            continue
        exact = norm_series[norm_series == tok].index.tolist()
        candidate_idxs.update(exact)

    candidates = []
    for idx in candidate_idxs:
        row = nutrition_df.iloc[idx]
        score = fuzz.token_sort_ratio(norm_name, norm_series.iloc[idx])
        candidates.append({
            "food": row["food"],
            "food_normalized": row.get("food_normalized", ""),
            "norm_internal": norm_series.iloc[idx],
            "score": float(score),
        })

    candidates.sort(key=lambda c: c["score"], reverse=True)
    candidates = candidates[:k]

    return norm_name, candidates

def batched(seq, n):
    for i in range(0, len(seq), n):
        yield seq[i:i+n]

# ---------------------------------------------------------------------
# LLM call
# ---------------------------------------------------------------------
def call_llm_batch(batch_items):
    payload = {"items": batch_items}

    system_msg = (
        "You map noisy recipe ingredient strings to canonical nutrition items.\n"
        "You are given a JSON object with an 'items' list. Each item has:\n"
        "  - ingredient_name (raw from recipes)\n"
        "  - ingredient_name_normalized (tokenized / cleaned)\n"
        "  - candidates: a list of possible nutrition items with fields:\n"
        "       food, food_normalized, norm_internal, score (0-100)\n\n"
        "For EACH item, choose the single best candidate or 'NONE' if all are clearly unrelated.\n"
        "Small differences in brand, fat percentage, cut, etc. are acceptable.\n\n"
        "In ADDITION, you must always infer a very short generic ingredient "
        "description called canonical_guess. canonical_guess MUST be a SINGLE "
        "lowercase noun with NO adjectives or extra detail. Examples: 'fish', "
        "'bean', 'butter', 'cheese', 'sugar', 'rice', 'chicken', 'pork', 'onion'. "
        "If the ingredient is a mixture (e.g. 'mixed vegetables'), pick the main "
        "obvious noun (e.g. 'vegetable'). Even if you decide 'NONE', still fill "
        "canonical_guess with your best generic noun.\n\n"
        "Return a JSON object with key 'results' whose value is a list of result "
        "objects in the SAME ORDER as the input. Each result object must have:\n"
        "  ingredient_name\n"
        "  ingredient_name_normalized\n"
        "  decision            # 'MATCH' or 'NONE'\n"
        "  nutrition_food      # chosen 'food' value or null\n"
        "  nutrition_norm      # chosen normalized/food_normalized or null\n"
        "  canonical_guess     # single generic noun\n"
        "  confidence          # float 0–1\n"
        "  explanation         # short explanation\n"
        "Do not include any other keys. Do not wrap the JSON in extra text."
    )

    user_msg = json.dumps(payload, ensure_ascii=False)

    resp = client.chat.completions.create(
        model=OPENAI_MODEL,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": system_msg},
            {"role": "user", "content": user_msg},
        ],
    )

    content = resp.choices[0].message.content
    try:
        data = json.loads(content)
    except json.JSONDecodeError:
        results = []
        for item in batch_items:
            results.append({
                "ingredient_name": item["ingredient_name"],
                "ingredient_name_normalized": item["ingredient_name_normalized"],
                "decision": "NONE",
                "nutrition_food": None,
                "nutrition_norm": None,
                "canonical_guess": "",
                "confidence": 0.0,
                "explanation": f"Failed to parse JSON from model: {content!r}",
            })
        return results

    results = data.get("results", [])
    if len(results) != len(batch_items):
        fixed = []
        for item in batch_items:
            fixed.append({
                "ingredient_name": item["ingredient_name"],
                "ingredient_name_normalized": item["ingredient_name_normalized"],
                "decision": "NONE",
                "nutrition_food": None,
                "nutrition_norm": None,
                "canonical_guess": "",
                "confidence": 0.0,
                "explanation": "Length mismatch between input items and model results.",
            })
        return fixed

    cleaned = []
    for item, res in zip(batch_items, results):
        decision = str(res.get("decision", "NONE")).upper()
        if decision not in {"MATCH", "NONE"}:
            decision = "NONE"
        nf = res.get("nutrition_food")
        nn = res.get("nutrition_norm")
        cg = str(res.get("canonical_guess", "")).strip().lower()
        cg_tokens = re.findall(r"[a-z]+", cg)
        cg = cg_tokens[-1] if cg_tokens else ""

        try:
            conf = float(res.get("confidence", 0.0))
        except Exception:
            conf = 0.0
        expl = str(res.get("explanation", "")).strip()

        cleaned.append({
            "ingredient_name": item["ingredient_name"],
            "ingredient_name_normalized": item["ingredient_name_normalized"],
            "decision": decision,
            "nutrition_food": nf if decision == "MATCH" else None,
            "nutrition_norm": nn if decision == "MATCH" else None,
            "canonical_guess": cg,
            "confidence": conf,
            "explanation": expl,
        })

    return cleaned

# ---------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------
def main():
    # unmatched list
    print(f"Loading unmatched ingredients from {UNMATCHED_PATH} ...")
    unmatched_all = load_unmatched(UNMATCHED_PATH)
    print(f"Total unmatched unique ingredients in file: {len(unmatched_all)}")

    # existing cache
    processed = set()
    header_exists = os.path.exists(OUTPUT_MAPPING_PATH)
    if header_exists:
        print(f"Loading existing NLP cache from {OUTPUT_MAPPING_PATH} ...")
        existing = pd.read_csv(OUTPUT_MAPPING_PATH)
        if "ingredient_name" in existing.columns:
            processed = set(existing["ingredient_name"].astype(str).tolist())
        print(f"Already processed ingredients in cache: {len(processed)}")
    else:
        print("No existing NLP cache found; starting fresh.")

    remaining = [x for x in unmatched_all if x not in processed]
    if not remaining:
        print("Nothing left to process. ✅")
        return

    print(f"Remaining unmatched ingredients to process with NLP: {len(remaining)}")
    if MAX_NEW_INGREDIENTS is not None and len(remaining) > MAX_NEW_INGREDIENTS:
        remaining = remaining[:MAX_NEW_INGREDIENTS]
        print(f"Limiting this run to first {MAX_NEW_INGREDIENTS} ingredients.")

    # nutrition file
    print(f"Loading nutrition data from {NUTRITION_PATH} ...")
    nutrition = pd.read_csv(NUTRITION_PATH)
    if "food" not in nutrition.columns:
        raise ValueError("nutrition CSV must have a 'food' column.")

    print("Preparing normalized nutrition candidates for fuzzy search...")
    norm_list_all, norm_series = build_nutrition_candidates(nutrition)

    # open output
    out_f = open(OUTPUT_MAPPING_PATH, "a", newline="", encoding="utf-8")
    writer = csv.writer(out_f)
    if not header_exists:
        writer.writerow([
            "ingredient_name",
            "ingredient_name_normalized",
            "decision",
            "nutrition_food",
            "nutrition_norm",
            "canonical_guess",
            "confidence",
            "explanation",
        ])
        out_f.flush()

    auto_match_count = 0
    llm_count = 0
    llm_items = []
    auto_rows = []

    print("Precomputing fuzzy candidates and auto-MATCH decisions...")
    for raw_name in tqdm(remaining, desc="Precompute", unit="ingredient"):
        norm_name, candidates = get_top_k_candidates(
            raw_name,
            nutrition,
            norm_list_all,
            norm_series,
            TOP_K_CANDIDATES,
        )

        if not candidates:
            llm_items.append({
                "ingredient_name": raw_name,
                "ingredient_name_normalized": norm_name,
                "candidates": [],
            })
            continue

        best = candidates[0]
        best_score = best["score"]

        if best_score >= AUTO_MATCH_THRESHOLD:
            canonical = generalize_head_noun(
                best["food_normalized"] or best["food"]
            )
            auto_rows.append([
                raw_name,
                norm_name,
                "MATCH",
                best["food"],
                best["food_normalized"],
                canonical,
                f"{1.0:.4f}",
                f"Auto-MATCH via fuzzy score {best_score:.1f}.",
            ])
            auto_match_count += 1
            continue

        llm_items.append({
            "ingredient_name": raw_name,
            "ingredient_name_normalized": norm_name,
            "candidates": candidates,
        })

    for row in auto_rows:
        writer.writerow(row)
    out_f.flush()

    print(f"\nAuto-MATCH count: {auto_match_count}")
    print(f"To LLM           : {len(llm_items)}")

    if llm_items:
        print("Sending ambiguous ingredients to LLM in batches...")
        for batch in tqdm(list(batched(llm_items, BATCH_SIZE)), desc="LLM batches", unit="batch"):
            results = call_llm_batch(batch)
            llm_count += len(results)
            for res in results:
                writer.writerow([
                    res["ingredient_name"],
                    res["ingredient_name_normalized"],
                    res["decision"],
                    res["nutrition_food"] or "",
                    res["nutrition_norm"] or "",
                    res["canonical_guess"] or "",
                    f"{float(res['confidence']):.4f}",
                    res["explanation"],
                ])
            out_f.flush()

    out_f.close()
    print("\nRun summary:")
    print(f"  Auto-MATCH rows written : {auto_match_count}")
    print(f"  LLM-decided rows written: {llm_count}")
    print(f"\nNLP mapping cache saved to {OUTPUT_MAPPING_PATH}. "
          "Re-running this script will skip already-processed ingredients.")

if __name__ == "__main__":
    main()
