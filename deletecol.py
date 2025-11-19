import argparse, sys, shutil, tempfile
from pathlib import Path
import pandas as pd
from tqdm.auto import tqdm

def process_stream(in_path: Path, out_path: Path, chunksize: int = 100_000):
    # Peek header to decide if we need to drop the column
    header_df = pd.read_csv(in_path, nrows=0)
    cols = list(header_df.columns)
    drop_col = "ingredients_parsed"
    keep_cols = [c for c in cols if c != drop_col]
    drop_exists = (drop_col in cols)

    # Stream read/write with progress bar (indeterminate total)
    first = True
    rows = 0
    for chunk in tqdm(pd.read_csv(in_path, chunksize=chunksize, low_memory=True),
                      desc="Dropping 'ingredients_parsed'", unit="rows"):
        if drop_exists and drop_col in chunk.columns:
            chunk = chunk.drop(columns=[drop_col], errors="ignore")
        # Ensure column order matches the original (minus the drop)
        if drop_exists:
            chunk = chunk.reindex(columns=keep_cols)
        chunk.to_csv(out_path, mode="a", index=False, header=first)
        first = False
        rows += len(chunk)
    return rows, drop_exists

def main():
    ap = argparse.ArgumentParser(description="Erase the 'ingredients_parsed' column from a CSV (with progress bar).")
    ap.add_argument("--csv", default="recipes_w_search_terms.processed.with_g.csv", help="Input CSV path")
    ap.add_argument("--out", help="Output CSV path (omit if using --inplace)")
    ap.add_argument("--inplace", action="store_true", help="Overwrite input file (writes a .bak backup)")
    ap.add_argument("--chunksize", type=int, default=100_000, help="Rows per chunk (default: 100k)")
    args = ap.parse_args()

    in_path = Path(args.csv)
    if not in_path.exists():
        print(f"[ERR] File not found: {in_path}", file=sys.stderr)
        sys.exit(1)

    if args.inplace and args.out:
        print("[ERR] Use either --inplace or --out, not both.", file=sys.stderr)
        sys.exit(1)

    if not args.inplace and not args.out:
        out_path = in_path.with_name(in_path.stem + ".no_parsed.csv")
    elif args.out:
        out_path = Path(args.out)
    else:
        # inplace: write to temp then replace
        out_path = Path(tempfile.mkstemp(prefix=in_path.stem + "_", suffix=".tmp.csv", dir=str(in_path.parent))[1])

    # Truncate output file if it exists
    if out_path.exists():
        out_path.unlink()

    rows, dropped = process_stream(in_path, out_path, chunksize=args.chunksize)

    if args.inplace:
        backup = in_path.with_suffix(in_path.suffix + ".bak")
        shutil.copy2(in_path, backup)
        shutil.move(out_path, in_path)
        print(f"✅ In-place updated: {in_path}  (backup at {backup})  | rows processed: {rows} | dropped: {dropped}")
    else:
        print(f"✅ Wrote: {out_path}  | rows processed: {rows} | dropped: {dropped}")

if __name__ == "__main__":
    main()
