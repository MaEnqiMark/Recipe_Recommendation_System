import re, math, json, ast
from fractions import Fraction
from pathlib import Path
import pandas as pd
from tqdm.auto import tqdm

# ---------- unit maps ----------
VOL_TO_ML = {
    "teaspoon": 4.92892, "tsp": 4.92892,
    "tablespoon": 14.7868, "tbsp": 14.7868, "tbs": 14.7868,
    "cup": 236.588, "c": 236.588,
    "fluid_ounce": 29.5735, "fl_oz": 29.5735,
    "pint": 473.176, "pt": 473.176,
    "quart": 946.353, "qt": 946.353,
    "gallon": 3785.41, "gal": 3785.41,
    "milliliter": 1.0, "ml": 1.0,
    "liter": 1000.0, "l": 1000.0,
}
MASS_TO_G = {
    "ounce": 28.3495, "oz": 28.3495,
    "pound": 453.592, "lb": 453.592, "lbs": 453.592,
    "gram": 1.0, "g": 1.0,
    "kilogram": 1000.0, "kg": 1000.0,
}

# ---------- helpers ----------
UNICODE_FRAC = {"½":"1/2","¼":"1/4","¾":"3/4","⅓":"1/3","⅔":"2/3","⅛":"1/8","⅜":"3/8","⅝":"5/8","⅞":"7/8"}

def norm_text(s: str) -> str:
    s = s.lower().strip()
    for k,v in UNICODE_FRAC.items():
        s = s.replace(k, v)
    s = re.sub(r"\s+", " ", s)
    return s

def parse_number(tok: str) -> float:
    tok = tok.strip()
    if " " in tok:  # "1 1/2"
        a,b = tok.split(" ",1)
        return float(Fraction(a)) + float(Fraction(b))
    try:
        return float(Fraction(tok))
    except Exception:
        try:
            return float(tok)
        except:
            return math.nan

# Restrict range detection to the *start* of the string to avoid "5–8 minutes" in instructions
RANGE_START = re.compile(r"^\s*(\d+(?:\s+\d+\/\d+|\/\d+|\.\d+)?)(?:\s*(?:-|to)\s*)(\d+(?:\s+\d+\/\d+|\/\d+|\.\d+)?)\b")
SINGLE_START = re.compile(r"^\s*(\d+(?:\s+\d+\/\d+|\/\d+|\.\d+)?)\b")

def parse_qty_range(s: str):
    m = RANGE_START.match(s)
    if m:
        return parse_number(m.group(1)), parse_number(m.group(2)), True
    m = SINGLE_START.match(s)
    if m:
        v = parse_number(m.group(1))
        return v, v, False
    return math.nan, math.nan, False

# Allow decimal and fractional amounts inside parentheses, e.g. "(17 1/4 ounce)", "(8 fl oz)"
PAREN_QTY_UNIT = re.compile(
    r"\((\d+(?:\s+\d+\/\d+|\/\d+|\.\d+)?)\s*(fluid ounce|fl oz|ounce|oz|g|gram|grams|ml|milliliter|l|liter)s?\)"
)

def canon_unit(u: str):
    u = u.replace(".", "").replace("-", " ").strip()
    aliases = {
        "tsp":"teaspoon","tsps":"teaspoon","teaspoons":"teaspoon",
        "tbsp":"tablespoon","tbs":"tablespoon","tbsps":"tablespoon","tablespoons":"tablespoon",
        "c":"cup","cups":"cup",
        "fl oz":"fluid_ounce","fluid ounce":"fluid_ounce","fluid ounces":"fluid_ounce",
        "oz":"ounce","ounces":"ounce",
        "lb":"pound","lbs":"pound","pounds":"pound",
        "g":"gram","grams":"gram",
        "kg":"kilogram","kilograms":"kilogram",
        "ml":"milliliter","milliliters":"milliliter",
        "l":"liter","liters":"liter",
        "clove":"clove","cloves":"clove",
        "can":"can","bottle":"bottle",
        "chip":"chip","chips":"chip",
        "pinch":"pinch","pinches":"pinch","dash":"dash","sprig":"sprig","sprigs":"sprig",
        "leaf":"leaf","leaves":"leaf","slice":"slice","slices":"slice","stick":"stick","sticks":"stick",
        "head":"head","heads":"head","bunch":"bunch","bunches":"bunch","piece":"piece","pieces":"piece"
    }
    return aliases.get(u, u)

LEADING_RANGE_RE  = re.compile(r"^\s*\d+(?:\s+\d+\/\d+|\/\d+|\.\d+)?\s*(?:-|to)\s*\d+(?:\s+\d+\/\d+|\/\d+|\.\d+)?\s*")
LEADING_SINGLE_RE = re.compile(r"^\s*\d+(?:\s+\d+\/\d+|\/\d+|\.\d+)?\s*")

PIECE_TOKENS = {
    "clove","leaf","slice","stick","head","bunch","piece",
    "pinch","dash","sprig","chip"
}
# include plurals via canon_unit

SIZE_TOKENS = {"small","medium","large"}
CONTAINER_TOKENS = {"can","bottle","bottles","pack","package","packages","bag","bags"}

DESCRIPTORS = {"chopped","minced","shredded","diced","grated","fresh","coarse","fine","ground","finely","coarsely","sifted"}

def _strip_punct(word: str) -> str:
    return re.sub(r"[^\w\s]", "", word)

def find_unit(s: str):
    tokens = norm_text(s).split()

    # two-word units first (e.g., "fluid ounce") with punctuation stripped
    for i in range(len(tokens)-1):
        t1, t2 = _strip_punct(tokens[i]), _strip_punct(tokens[i+1])
        cand = canon_unit((t1 + " " + t2).strip())
        if cand in VOL_TO_ML or cand in MASS_TO_G:
            return cand

    # one-word units / containers / pieces
    for t in tokens:
        cu = canon_unit(_strip_punct(t))
        if cu in VOL_TO_ML or cu in MASS_TO_G or cu in CONTAINER_TOKENS or cu in PIECE_TOKENS:
            return cu
    return None

def clean_name_tokens(s: str, unit: str = None) -> str:
    # remove explicit unit phrase (singular/plural)
    if unit:
        unit_pat = re.escape(unit.replace("_", " "))
        s = re.sub(rf"\b{unit_pat}s?\b", "", s)

    # token-level cleaning
    kept = []
    for t in s.split():
        cu = canon_unit(_strip_punct(t))
        if (
            cu not in PIECE_TOKENS and
            cu not in SIZE_TOKENS and
            cu not in DESCRIPTORS and
            (unit is None or cu != unit)  # remove aliases like "g" when unit=="gram"
        ):
            kept.append(t)

    s = " ".join(kept)
    s = re.sub(r",.*$", "", s)         # drop trailing comma phrases
    s = re.sub(r"^[\-\–—]+\s*", "", s) # leading hyphens
    s = re.sub(r"\s+", " ", s).strip()
    return s

def parse_ingredient(raw: str):
    s = norm_text(raw)

    # 1) capture and remove unit-bearing parentheses like "(8 oz)"
    m_par = PAREN_QTY_UNIT.search(s)
    par_val = par_unit = None
    if m_par:
        par_val = parse_number(m_par.group(1))
        par_unit = canon_unit(m_par.group(2))
        s = PAREN_QTY_UNIT.sub("", s).strip()

    # 1b) remove non-numeric, non-unit parentheses like "(gel)" from the remainder
    s = re.sub(r"\((?:(?!\d)(?!oz|ounce|g|gram|ml|milliliter|l|liter|fl|fluid)[^)]*)\)", "", s).strip()

    # 2) quantities (from the start only)
    qlo, qhi, is_range = parse_qty_range(s)
    qty_mean = (qlo + qhi)/2 if (not math.isnan(qlo) and not math.isnan(qhi)) else math.nan

    # 3) detect unit from remaining string (mass/vol/container/piece)
    unit = find_unit(s)
    if unit is None and par_unit:
        unit = par_unit  # fallback to parenthetical unit if no explicit unit

    # 4) build name: strip leading qty range/single, then generic clean
    name_src = s
    name_src2 = LEADING_RANGE_RE.sub("", name_src)
    if name_src2 == name_src:
        name_src2 = LEADING_SINGLE_RE.sub("", name_src2)
    s_name = clean_name_tokens(name_src2, unit)

    # 5) compute qty_g / qty_ml
    qty_g = qty_ml = math.nan
    is_container = unit in CONTAINER_TOKENS
    count = 1.0 if math.isnan(qty_mean) else qty_mean

    # prefer parenthetical for containers, or if par_unit itself is mass/vol
    if par_val is not None and (is_container or par_unit in MASS_TO_G or par_unit in VOL_TO_ML):
        if par_unit in MASS_TO_G:
            qty_g = count * par_val * MASS_TO_G[par_unit]
        elif par_unit in VOL_TO_ML:
            qty_ml = count * par_val * VOL_TO_ML[par_unit]
    else:
        if unit in MASS_TO_G and not math.isnan(qty_mean):
            qty_g = qty_mean * MASS_TO_G[unit]
        elif unit in VOL_TO_ML and not math.isnan(qty_mean):
            qty_ml = qty_mean * VOL_TO_ML[unit]
        # piece units left for density/lookup later

    return {
        "raw": raw,
        "name": s_name,
        "qty_low": None if math.isnan(qlo) else qlo,
        "qty_high": None if math.isnan(qhi) else qhi,
        "qty_mean": None if math.isnan(qty_mean) else qty_mean,
        "unit_raw": unit,
        "qty_g": None if math.isnan(qty_g) else qty_g,
        "qty_ml": None if math.isnan(qty_ml) else qty_ml,
        "has_range": is_range,
        "paren_value": par_val, "paren_unit": par_unit,
    }

def parse_serving_size(s: str):
    if not isinstance(s, str):
        return None, None
    s = norm_text(s)
    m = re.search(r"\((\d+(?:\.\d+)?)\s*(g|gram|grams|ml|milliliter)\)", s)
    if not m:
        return None, None
    val = float(m.group(1))
    unit = canon_unit(m.group(2))
    if unit in MASS_TO_G:
        return val * MASS_TO_G[unit], "g"
    if unit in VOL_TO_ML:
        return val * VOL_TO_ML[unit], "ml"
    return None, None

# ---------- main ----------
def main():
    curr_path = Path.cwd()
    csv_path = curr_path / "recipes_w_search_terms.csv"   # adjust if needed
    df = pd.read_csv(csv_path)

    # >>> set N=None for all rows, or e.g. N=2 for top-2
    N = None
    if N is not None:
        df = df.head(N)

    parsed_json_col = []
    serving_values = []
    serving_units = []

    # tqdm 进度条
    for _, row in tqdm(df.iterrows(), total=len(df), desc="Parsing recipes"):
        # parse ingredients list (stringified Python list → list[str])
        try:
            ingredients_list = row.get("ingredients_raw_str", "")
            if isinstance(ingredients_list, str):
                ingredients_list = ast.literal_eval(ingredients_list)
            if not isinstance(ingredients_list, list):
                ingredients_list = []
        except Exception:
            ingredients_list = []

        # parse each ingredient
        parsed_ings = [parse_ingredient(x) for x in ingredients_list]

        # parse serving size like "1 (155 g)" or "1 (366 g)"
        s_val, s_unit = parse_serving_size(row.get("serving_size", ""))

        parsed_json_col.append(json.dumps(parsed_ings, ensure_ascii=False))
        serving_values.append(s_val)
        serving_units.append(s_unit)

    # add columns
    df["ingredients_parsed"] = parsed_json_col
    df["serving_size_value"] = serving_values
    df["serving_size_unit"] = serving_units

    # save processed CSV
    out_path = csv_path.with_name(csv_path.stem + ".processed.csv")
    df.to_csv(out_path, index=False)
    print(f"✅ Saved: {out_path}")

    # --- print 3 random recipes' new JSON strings ---
    k = min(3, len(df))
    if k > 0:
        print("\n=== Sample of parsed JSON (3 random recipes) ===")
        sample = df.sample(n=k, random_state=42)  # reproducible sample
        for _, r in sample.iterrows():
            rid = r.get("id")
            rname = r.get("name")
            j = r.get("ingredients_parsed", "")
            print(f"\n--- Recipe id={rid}, name={rname} ---")
            print(j)

if __name__ == "__main__":
    main()
