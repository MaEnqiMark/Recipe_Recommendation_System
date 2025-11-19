import argparse, sqlite3, json, sys, csv
from pathlib import Path
from collections import Counter

SCHEMA_FIELDS = ["key","representative_name","unit_type","value","confidence","source","notes"]

def open_db(db_path: Path) -> sqlite3.Connection:
    if not db_path.exists():
        print(f"[ERR] DB not found: {db_path}")
        sys.exit(1)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    return conn

def iter_payload(conn, like=None, unit_type=None, limit=None):
    q = "SELECT payload FROM cache"
    params = []
    clauses = []
    # simple LIKE filter on JSON text for convenience
    if like:
        clauses.append("payload LIKE ?")
        params.append(f"%{like.lower()}%")
    if clauses:
        q += " WHERE " + " AND ".join(clauses)
    q += " ORDER BY rowid"
    if limit:
        q += f" LIMIT {int(limit)}"

    for row in conn.execute(q, params):
        try:
            obj = json.loads(row["payload"])
            # normalize to a flat record
            rec = {k: obj.get(k) for k in SCHEMA_FIELDS}
            # optional filter post-parse
            if unit_type and (rec.get("unit_type") or "").lower() != unit_type.lower():
                continue
            yield rec
        except Exception:
            # skip malformed rows
            continue

def summarize(conn):
    total = 0
    by_unit = Counter()
    by_conf = Counter()
    missing_value = 0
    unknown_unit = 0

    for rec in iter_payload(conn):
        total += 1
        ut = (rec.get("unit_type") or "unknown").lower()
        cf = (rec.get("confidence") or "unknown").lower()
        by_unit[ut] += 1
        by_conf[cf] += 1
        if rec.get("value") in (None, "", "null"):
            missing_value += 1
        if ut == "unknown":
            unknown_unit += 1

    print("=== SUMMARY ===")
    print(f"Total cached rows: {total}")
    print("By unit_type:")
    for k,v in by_unit.most_common():
        print(f"  - {k}: {v}")
    print("By confidence:")
    for k,v in by_conf.most_common():
        print(f"  - {k}: {v}")
    print(f"Rows with missing value: {missing_value}")
    print(f"Rows with unit_type=unknown: {unknown_unit}")
    print()

def show_samples(conn, like=None, unit_type=None, n=10):
    print(f"=== SAMPLES (n={n}, like={like!r}, unit_type={unit_type!r}) ===")
    count = 0
    for rec in iter_payload(conn, like=like, unit_type=unit_type, limit=n):
        count += 1
        key = rec.get("key")
        rep = rec.get("representative_name")
        ut  = rec.get("unit_type")
        val = rec.get("value")
        conf= rec.get("confidence")
        src = rec.get("source")
        print(f"- key={key!r}  rep={rep!r}\n  unit_type={ut}  value={val}  confidence={conf}\n  source={src}\n")
    if count == 0:
        print("(no rows)\n")

def export_csv(conn, out_path: Path, like=None, unit_type=None):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=SCHEMA_FIELDS)
        w.writeheader()
        rows = 0
        for rec in iter_payload(conn, like=like, unit_type=unit_type):
            w.writerow({k: rec.get(k) for k in SCHEMA_FIELDS})
            rows += 1
    print(f"✅ Exported {rows} rows to CSV: {out_path}")

def export_json(conn, out_path: Path, like=None, unit_type=None, limit=None):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    rows = []
    for i, rec in enumerate(iter_payload(conn, like=like, unit_type=unit_type, limit=limit), 1):
        rows.append(rec)
    with out_path.open("w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=2)
    print(f"✅ Exported {len(rows)} rows to JSON: {out_path}")

def compute_coverage(conn, candidates_csv: Path):
    """
    Compare cache keys vs missing_factors_candidates.csv keys.
    Uses:
      - key
      - occurrences_missing (from collect_missing_factors.py)
    """
    if not candidates_csv.exists():
        print(f"[COVERAGE] Candidates CSV not found: {candidates_csv}")
        return

    # 1) All keys present in cache
    cache_keys = set()
    for rec in iter_payload(conn):
        k = rec.get("key")
        if k not in (None, "", "null"):
            cache_keys.add(str(k))

    # 2) Read candidates CSV: key + occurrences_missing
    total_rows = 0
    covered_rows = 0
    total_occ = 0
    covered_occ = 0

    with candidates_csv.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        if "key" not in reader.fieldnames:
            print(f"[COVERAGE] 'key' column not found in {candidates_csv}. Columns: {reader.fieldnames}")
            return
        if "occurrences_missing" not in reader.fieldnames:
            print(f"[COVERAGE] 'occurrences_missing' column not found in {candidates_csv}. Columns: {reader.fieldnames}")
            return

        for row in reader:
            total_rows += 1
            key = str(row.get("key") or "")
            try:
                occ = int(row.get("occurrences_missing") or 0)
            except ValueError:
                occ = 0

            total_occ += occ

            if key in cache_keys:
                covered_rows += 1
                covered_occ += occ

    if total_rows == 0:
        print("[COVERAGE] No rows in candidates CSV; skipping.")
        return

    unique_cov = covered_rows / total_rows * 100.0
    occ_cov = (covered_occ / total_occ * 100.0) if total_occ > 0 else 0.0

    print("=== COVERAGE vs missing_factors_candidates ===")
    print(f"Candidates CSV:               {candidates_csv}")
    print(f"Total unique missing keys:    {total_rows}")
    print(f"Keys with cached factors:     {covered_rows}")
    print(f"Unique-key coverage:          {unique_cov:.2f}%")
    print()
    print(f"Total missing occurrences:    {total_occ}")
    print(f"Occurrences now covered:      {covered_occ}")
    print(f"Occurrence-weighted coverage: {occ_cov:.2f}%")
    print()

def main():
    ap = argparse.ArgumentParser(description="Inspect ingredient_cache.sqlite")
    ap.add_argument("--db", default="ingredient_cache.sqlite", help="Path to sqlite cache file")
    ap.add_argument("--like", help="Substring filter (case-insensitive) applied to JSON payload")
    ap.add_argument("--unit-type", help="Filter by unit_type (g_per_ml|g_per_cup|g_per_unit|per_container_g|unknown)")
    ap.add_argument("--samples", type=int, default=10, help="How many samples to print")
    ap.add_argument("--export-csv", type=Path, help="Export filtered rows to CSV")
    ap.add_argument("--export-json", type=Path, help="Export filtered rows to JSON")
    ap.add_argument("--export-limit", type=int, help="Limit rows in JSON export")
    ap.add_argument(
        "--candidates-csv",
        type=Path,
        help="Path to missing_factors_candidates.csv for coverage stats (if omitted, will try ./missing_factors_candidates.csv)"
    )
    args = ap.parse_args()

    conn = open_db(Path(args.db))
    summarize(conn)
    show_samples(conn, like=args.like, unit_type=args.unit_type, n=args.samples)

    # Coverage computation
    if args.candidates_csv:
        compute_coverage(conn, args.candidates_csv)
    else:
        default_candidates = Path("missing_factors_candidates.csv")
        if default_candidates.exists():
            compute_coverage(conn, default_candidates)

    if args.export_csv:
        export_csv(conn, args.export_csv, like=args.like, unit_type=args.unit_type)
    if args.export_json:
        export_json(conn, args.export_json, like=args.like, unit_type=args.unit_type, limit=args.export_limit)

if __name__ == "__main__":
    main()