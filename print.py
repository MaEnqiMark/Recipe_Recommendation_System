# pretty_print_json_col.py
import argparse, sys, csv, json, random, ast
from pathlib import Path

def parse_json_maybe(s: str):
    # First try JSON
    try:
        return json.loads(s)
    except Exception:
        pass
    # Fallback: sometimes data is Python-literal-ish; try ast then normalize to JSON
    try:
        return ast.literal_eval(s)
    except Exception:
        return None

def sample_rows_stream(path: Path, n: int, skip_header=True):
    """Reservoir-sample n data rows (lists of strings) from a CSV, streaming."""
    with path.open("r", encoding="utf-8", newline="") as f:
        rdr = csv.reader(f)
        if skip_header:
            next(rdr, None)
        res, seen = [], 0
        for row in rdr:
            seen += 1
            if len(res) < n:
                res.append(row)
            else:
                j = random.randint(1, seen)
                if j <= n:
                    res[j-1] = row
    return res

def main():
    ap = argparse.ArgumentParser(description="Pretty-print normal JSON from a JSON-like CSV column.")
    ap.add_argument("--csv", default="recipes_w_search_terms.processed.with_g.csv", help="Path to CSV")
    ap.add_argument("--col", default="ingredients_parsed_with_amount_g", help="Column name containing JSON")
    ap.add_argument("--n", type=int, default=1, help="How many random rows to print")
    ap.add_argument("--mode", choices=["head","random"], default="random", help="Pick first N or random N")
    ap.add_argument("--seed", type=int, help="Random seed for reproducibility")
    args = ap.parse_args()

    p = Path(args.csv)
    if not p.exists():
        print(f"[ERR] CSV not found: {p}", file=sys.stderr)
        sys.exit(1)

    # Find column index
    with p.open("r", encoding="utf-8", newline="") as f:
        rdr = csv.reader(f)
        header = next(rdr, None)
        if not header:
            print("[ERR] Empty CSV.", file=sys.stderr); sys.exit(1)
        try:
            col_idx = header.index(args.col)
        except ValueError:
            print(f"[ERR] Column '{args.col}' not found.", file=sys.stderr); sys.exit(1)

    if args.seed is not None:
        random.seed(args.seed)

    rows = []
    if args.mode == "head":
        with p.open("r", encoding="utf-8", newline="") as f:
            rdr = csv.reader(f)
            next(rdr, None)  # skip header
            for i, row in enumerate(rdr):
                if i >= args.n: break
                rows.append(row)
    else:
        rows = sample_rows_stream(p, args.n, skip_header=True)

    # Pretty-print the selected cells as real JSON
    first = True
    for row in rows:
        cell = row[col_idx] if col_idx < len(row) else ""
        obj = parse_json_maybe(cell)
        if obj is None:
            # print empty array to keep valid JSON if parsing failed
            obj = []
        # Separate outputs cleanly if printing multiple
        if not first:
            print()  # blank line between samples
        first = False
        print(json.dumps(obj, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
