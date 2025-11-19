import argparse, sqlite3, json, re, sys
from pathlib import Path

def canonical_key(name: str) -> str:
    n = (name or "").lower().strip()
    n = re.sub(r"\b(chopped|minced|shredded|diced|grated|fresh|coarse|fine|ground|sifted|packed|large|medium|small)\b", "", n)
    n = re.sub(r"[^a-z0-9\s\-]+", "", n)
    n = re.sub(r"\s+", " ", n)
    return n.strip() or "(unknown)"

def main():
    ap = argparse.ArgumentParser(description="Check if an ingredient has a cached factor in ingredient_cache.sqlite")
    ap.add_argument("--db", default="ingredient_cache.sqlite", help="Path to cache DB")
    ap.add_argument("--name", required=True, help='Ingredient name to check (e.g., "uncooked old fashion grits")')
    ap.add_argument("--raw-like", action="store_true",
                    help="Also show any payload rows whose JSON contains the raw (non-canonical) name (debug)")
    args = ap.parse_args()

    db = Path(args.db)
    if not db.exists():
        print(f"[ERR] DB not found: {db}", file=sys.stderr)
        sys.exit(1)

    key = canonical_key(args.name)
    print(f"Canonical key: {key!r}")

    conn = sqlite3.connect(str(db))
    try:
        # Primary exact match: scan for exact JSON key match
        # (payload is JSON text; we match the `"key":"<key>"` substring)
        like_pat = f'%\"key\": \"{key}\"%'
        cur = conn.execute("SELECT payload FROM cache WHERE payload LIKE ?", (like_pat,))
        rows = cur.fetchall()

        if rows:
            print(f"Found {len(rows)} cached entr{'y' if len(rows)==1 else 'ies'} for this key:\n")
            for i,(payload,) in enumerate(rows,1):
                try:
                    obj = json.loads(payload)
                except Exception:
                    print(f"  [{i}] (invalid JSON payload)")
                    continue
                ut = (obj.get("unit_type") or "unknown")
                val = obj.get("value")
                src = obj.get("source","")
                print(f"  [{i}] unit_type={ut}  value={val}  source={src}")
            return

        print("No exact key match in cache.")
        if args.raw_like:
            print("\nTrying a raw-name LIKE search (debug):")
            raw_like = f'%{args.name.lower()}%'
            cur2 = conn.execute("SELECT payload FROM cache WHERE lower(payload) LIKE ?", (raw_like,))
            rows2 = cur2.fetchall()
            if rows2:
                print(f"  Found {len(rows2)} payload(s) containing the raw name:")
                for i,(payload,) in enumerate(rows2,1):
                    try:
                        obj = json.loads(payload); k2 = obj.get("key")
                        print(f"   - [{i}] key={k2!r}")
                    except Exception:
                        print(f"   - [{i}] (invalid JSON)")
            else:
                print("  (no payloads contained the raw name either)")
    finally:
        conn.close()

if __name__ == "__main__":
    main()
