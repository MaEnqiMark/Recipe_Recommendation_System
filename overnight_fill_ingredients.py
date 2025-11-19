# overnight_fill_ingredients_verbose.py
# Verbose, resumable filler for ingredient conversion factors (web search + OpenAI).
# Writes rolling shards and uses a SQLite cache for idempotence.

import os, csv, json, time, hashlib, argparse, sqlite3, sys
from pathlib import Path
from typing import List, Dict, Any, Optional

import pandas as pd
import requests
from tenacity import retry, wait_exponential, stop_after_attempt, retry_if_exception_type

# -------------------- CONFIG --------------------
DEFAULT_INPUT = "missing_factors_candidates.csv"   # override with --input
OUTPUT_DIR = "out"
SHARD_SIZE = 10_000
BATCH_SIZE = 100
TOP_SNIPPETS = 6
CACHE_DB = "ingredient_cache.sqlite"
CSV_SCHEMA = ["key","representative_name","unit_type","value","confidence","source","notes"]

# Tweak for your rate limits
SEARCH_DELAY_S = 0.25
OPENAI_DELAY_S = 0.35

# -------------------- ENV --------------------
def require_env(name: str) -> str:
    val = os.getenv(name)
    if not val:
        print(f"[FATAL] Missing environment variable: {name}")
        print("  macOS/Linux:  export NAME=VALUE")
        print("  Windows PS:   setx NAME VALUE  (then open new terminal)")
        sys.exit(1)
    return val

# Optional: load .env if present
try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

OPENAI_API_KEY = require_env("OPENAI_API_KEY")
SERPER_API_KEY = require_env("SERPER_API_KEY")
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")  # override via env if you want

# -------------------- OPENAI CLIENT --------------------
try:
    from openai import OpenAI
    openai_client = OpenAI(api_key=OPENAI_API_KEY)
except Exception:
    print("[FATAL] Failed to import OpenAI SDK. Run: pip install openai")
    raise

# -------------------- UTIL --------------------
def norm(s: str) -> str:
    return " ".join((s or "").strip().lower().split())

def sha16(s: str) -> str:
    return hashlib.sha1(s.encode("utf-8")).hexdigest()[:16]

def ensure_dir(p: Path):
    p.mkdir(parents=True, exist_ok=True)

# -------------------- CACHE --------------------
def init_cache(db_path: Path):
    conn = sqlite3.connect(db_path)
    conn.execute("""
    CREATE TABLE IF NOT EXISTS cache (
        ckey TEXT PRIMARY KEY,
        payload TEXT NOT NULL
    )
    """)
    conn.commit()
    return conn

def cache_get(conn, ckey: str) -> Optional[dict]:
    cur = conn.execute("SELECT payload FROM cache WHERE ckey=?", (ckey,))
    row = cur.fetchone()
    if row:
        try:
            return json.loads(row[0])
        except Exception:
            return None
    return None

def cache_set(conn, ckey: str, obj: dict):
    conn.execute(
        "INSERT OR REPLACE INTO cache(ckey, payload) VALUES (?,?)",
        (ckey, json.dumps(obj, ensure_ascii=False))
    )
    conn.commit()

# -------------------- SEARCH (Serper) --------------------
@retry(wait=wait_exponential(multiplier=1, min=1, max=20),
       stop=stop_after_attempt(6),
       retry=retry_if_exception_type(Exception))
def serper_search(query: str, verbose=False) -> List[Dict[str, str]]:
    url = "https://google.serper.dev/search"
    headers = {"X-API-KEY": SERPER_API_KEY, "Content-Type": "application/json"}
    payload = {"q": query, "num": TOP_SNIPPETS}
    if verbose:
        print(f"    [search] {query}")
    resp = requests.post(url, headers=headers, json=payload, timeout=40)
    resp.raise_for_status()
    data = resp.json()
    out = []
    for item in data.get("organic", [])[:TOP_SNIPPETS]:
        out.append({
            "title": item.get("title", ""),
            "snippet": item.get("snippet", ""),
            "link": item.get("link", "")
        })
    return out

def make_queries(ingredient: str, need_hint: str, units_seen: str) -> List[str]:
    ing = ingredient or ""
    need = norm(need_hint)
    units = norm(units_seen)
    q = []

    if "g_per_ml" in need or any(u in units for u in ["ml","teaspoon","tsp","tbsp","tablespoon","cup","pint","quart","gallon","fl oz"]):
        q += [f"{ing} grams per milliliter", f"{ing} density g/ml", f"{ing} g/ml site:usda.gov"]
    if "g_per_cup" in need or "cup" in units:
        q += [f"{ing} grams per cup", f"1 cup {ing} grams", f"{ing} grams per cup site:usda.gov"]
    if "g_per_unit" in need or any(u in units for u in ["clove","slice","stick","head","bunch","piece","pinch","sprig","egg"]):
        q += [f"{ing} average weight grams", f"{ing} grams each", f"1 {ing} grams"]
    if not q:
        q = [f"{ing} grams per cup", f"{ing} density g/ml", f"{ing} average weight grams"]

    seen=set(); out=[]
    for x in q:
        if x.strip() and x not in seen:
            out.append(x); seen.add(x)
    return out[:5]

# -------------------- OPENAI (Chat Completions JSON mode) --------------------
SYSTEM_PROMPT = (
    "You are a culinary conversions assistant. Using the provided web search snippets, "
    "map the ingredient to exactly ONE unit_type with a numeric value when possible:\n"
    "- g_per_ml: liquids/sauces/juices/oils (density)\n"
    "- g_per_cup: bulk dry goods (flour, sugar, oats, rice, powders) [assume US cup=240 ml]\n"
    "- g_per_unit: discrete pieces (garlic clove, egg, onion, lemon, etc.)\n"
    "- per_container_g: only when a fixed container size is standard\n"
    "- unknown: when you truly cannot estimate\n"
    "Prefer authoritative sources (USDA, verified cooking references). If multiple values appear, pick a representative common value and mark confidence. "
    "Return **JSON only** that matches the schema: "
    '{"items":[{"key": "...","representative_name":"...",'
    '"unit_type":"g_per_ml|g_per_cup|g_per_unit|per_container_g|unknown",'
    '"value": number|null,"confidence":"low|medium|high|unknown",'
    '"source":"...", "notes":"..."}]}'
)

USER_TMPL = (
    "Web snippets:\n{snippets}\n\n"
    "Row:\n{row_json}\n"
    "Return JSON only per the schema."
)

def _build_chat_messages(row_payload, snippets):
    snip_text = "\n".join(
        f"- {s.get('title','')} :: {s.get('snippet','')} ({s.get('link','')})" for s in snippets
    )
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": USER_TMPL.format(
            snippets=snip_text,
            row_json=json.dumps(row_payload, ensure_ascii=False)
        )},
    ]

@retry(wait=wait_exponential(multiplier=1, min=1, max=20),
       stop=stop_after_attempt(6),
       retry=retry_if_exception_type((Exception, TypeError)))
def call_openai(row_payload: dict, snippets: list, verbose=False) -> dict:
    msgs = _build_chat_messages(row_payload, snippets)
    if verbose:
        print(f"    [openai] model={OPENAI_MODEL}, messages={len(msgs)}")

    resp = openai_client.chat.completions.create(
        model=OPENAI_MODEL,
        messages=msgs,
        temperature=0.1,
        response_format={"type": "json_object"},
    )

    try:
        raw = resp.choices[0].message.content
    except Exception as e:
        print("    [openai] unexpected response shape:", getattr(resp, "__dict__", str(resp))[:1000])
        raise

    if verbose:
        print("    [openai] raw json:", raw[:200] + ("..." if len(raw) > 200 else ""))

    try:
        parsed = json.loads(raw)
    except Exception as e:
        print("    [openai] JSON parse error:", e, "| raw head:", raw[:200])
        raise

    items = parsed.get("items") or []
    if not items:
        return {
            "key": row_payload.get("key",""),
            "representative_name": row_payload.get("representative_name",""),
            "unit_type": "unknown",
            "value": None,
            "confidence": "unknown",
            "source": "",
            "notes": "no items in JSON"
        }
    it = items[0]
    for k in ("key","representative_name","unit_type","value","confidence","source","notes"):
        it.setdefault(k, "" if k != "value" else None)
    return it

# -------------------- I/O HELPERS --------------------
def shard_path(out_dir: Path, shard_idx: int) -> Path:
    return out_dir / f"filled_{shard_idx:05d}.csv"

def write_header_if_needed(path: Path):
    if not path.exists():
        with path.open("w", newline="", encoding="utf-8") as f:
            w = csv.writer(f); w.writerow(CSV_SCHEMA)

def append_rows(path: Path, rows: List[Dict[str, Any]]):
    if not rows: return
    write_header_if_needed(path)
    with path.open("a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        for it in rows:
            w.writerow([
                it.get("key",""),
                it.get("representative_name",""),
                it.get("unit_type","unknown"),
                it.get("value",""),
                it.get("confidence","unknown"),
                it.get("source",""),
                it.get("notes",""),
            ])

# -------------------- MAIN --------------------
def process(args):
    inp = Path(args.input)
    out_dir = Path(args.output_dir)
    ensure_dir(out_dir)

    print(f"=== START ===")
    print(f"Input:   {inp.resolve()}")
    print(f"Out dir: {out_dir.resolve()}")
    print(f"Cache:   {Path(args.cache_db).resolve()}")
    print(f"Model:   {OPENAI_MODEL}")
    print(f"Batch:   {BATCH_SIZE}   Shard size: {SHARD_SIZE}\n")

    if not inp.exists():
        print(f"[FATAL] Input file not found: {inp}")
        sys.exit(1)

    # load input (force strings, silence dtype warnings)
    df = pd.read_csv(inp, low_memory=False, dtype=str)

    needed_cols = ["key","representative_name","need","units_seen","example_raw_1","example_raw_2","example_raw_3"]
    missing = [c for c in needed_cols if c not in df.columns]
    if missing:
        print(f"[FATAL] Missing required columns: {missing}")
        print(f"Columns in file: {list(df.columns)}")
        sys.exit(1)

    df = df[needed_cols].copy()
    total = len(df)
    print(f"Loaded {total} rows\n")

    conn = init_cache(Path(args.cache_db))

    shard_idx = 0
    shard_count = 0
    current_shard_file = shard_path(out_dir, shard_idx)
    write_header_if_needed(current_shard_file)

    t0 = time.time()

    for start in range(0, total, BATCH_SIZE):
        batch = df.iloc[start:start+BATCH_SIZE]
        results = []

        print(f"[BATCH {start}-{start+len(batch)-1}] ----------------------------")
        for i, (_, r) in enumerate(batch.iterrows(), 1):
            key = str(r.get("key",""))
            rep = str(r.get("representative_name",""))
            need = str(r.get("need",""))
            units = str(r.get("units_seen",""))
            e1, e2, e3 = (str(r.get("example_raw_1","")), str(r.get("example_raw_2","")), str(r.get("example_raw_3","")))

            label = rep or key
            print(f"  [{i:03d}/{len(batch):03d}] {label}   need={need}  units_seen={units}")

            ckey = sha16(json.dumps([norm(key), norm(rep), norm(need), norm(units)], ensure_ascii=False))
            cached = cache_get(conn, ckey)
            if cached:
                print("    [cache] hit")
                results.append(cached)
                continue

            # search snippets
            snippets = []
            for q in make_queries(rep or key, need, units):
                try:
                    snippets.extend(serper_search(q, verbose=args.verbose))
                except Exception as e:
                    print(f"    [warn] search err: {e}")
                time.sleep(SEARCH_DELAY_S)
                if len(snippets) >= TOP_SNIPPETS:
                    snippets = snippets[:TOP_SNIPPETS]
                    break

            row_payload = {"key": key, "representative_name": rep, "need": need, "units_seen": units, "examples": [e1, e2, e3]}

            if args.dry_run:
                print("    [dry-run] skipping OpenAI call")
                item = {
                    "key": key, "representative_name": rep,
                    "unit_type": "unknown","value": None,
                    "confidence": "unknown","source": "",
                    "notes": "dry-run"
                }
            else:
                try:
                    item = call_openai(row_payload, snippets, verbose=args.verbose)
                except Exception as e:
                    print(f"    [warn] openai err type={type(e).__name__}: {e}")
                    item = {
                        "key": key, "representative_name": rep,
                        "unit_type": "unknown","value": None,
                        "confidence": "unknown","source": "",
                        "notes": f"API error: {type(e).__name__}: {e}"
                    }

            cache_set(conn, ckey, item)
            results.append(item)
            time.sleep(OPENAI_DELAY_S)

        append_rows(current_shard_file, results)
        shard_count += len(results)
        print(f"  → wrote {len(results)} rows to {current_shard_file}")

        if shard_count >= SHARD_SIZE:
            shard_idx += 1
            current_shard_file = shard_path(out_dir, shard_idx)
            write_header_if_needed(current_shard_file)
            shard_count = 0
            print(f"  [rotate] new shard: {current_shard_file}")

        done = start + len(batch)
        elapsed = time.time() - t0
        rate = 0 if elapsed <= 0 else done / elapsed
        print(f"[PROGRESS] {done}/{total} rows | {rate:.2f} rows/sec | elapsed {elapsed/60:.1f} min\n")

    print("✅ Done.")

def parse_args():
    p = argparse.ArgumentParser(description="Overnight ingredient factor filler (web search + OpenAI, resumable, verbose).")
    p.add_argument("--input", default=DEFAULT_INPUT, help="Input CSV (e.g., missing_factors_part_001.csv or merged).")
    p.add_argument("--output-dir", default=OUTPUT_DIR, help="Directory for rolling shard CSVs.")
    p.add_argument("--cache-db", default=CACHE_DB, help="SQLite cache filename.")
    p.add_argument("--verbose", action="store_true", help="Print search queries and short model JSON.")
    p.add_argument("--dry-run", action="store_true", help="Skip OpenAI calls (pipeline test).")
    return p.parse_args()

if __name__ == "__main__":
    args = parse_args()
    process(args)
