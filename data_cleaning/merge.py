# merge_mg_csvs.py
from pathlib import Path
import pandas as pd

def merge_csvs(src_dir: Path, out_name: str = "FOOD-DATA-GROUP.all.normalized_mg.csv"):
    src_dir = src_dir.resolve()
    files = sorted(src_dir.glob("*.csv"))
    if not files:
        raise SystemExit(f"No CSVs found in: {src_dir}")

    # Read all CSVs; align by the union of columns to avoid misalignment
    frames = []
    all_cols = set()
    for f in files:
        df = pd.read_csv(f)
        frames.append((f.name, df))
        all_cols.update(df.columns)

    all_cols = list(all_cols)
    # Reindex each frame to the union of columns (missing -> NaN), then concat
    aligned = []
    for name, df in frames:
        aligned.append(df.reindex(columns=all_cols))

    merged = pd.concat(aligned, ignore_index=True)

    # Optional: drop exact duplicate rows (comment out if you want raw append)
    merged = merged.drop_duplicates()

    out_path = src_dir / out_name
    merged.to_csv(out_path, index=False)
    print(f"✅ Merged {len(files)} files")
    for f in files:
        print(f"  - {f.name}")
    print(f"📄 Output: {out_path} (rows={len(merged):,}, cols={len(merged.columns)})")

if __name__ == "__main__":
    # Change this if the script sits elsewhere
    merge_csvs(Path("mg_normalized"))
