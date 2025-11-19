# split_large_missing_factors.py
import pandas as pd
from pathlib import Path
import math

def main():
    src = Path("missing_factors_candidates.csv")
    df = pd.read_csv(src)
    n = len(df)
    chunk_size = 1000  # adjust if needed
    total_chunks = math.ceil(n / chunk_size)

    out_dir = src.parent / "missing_chunks"
    out_dir.mkdir(exist_ok=True)
    print(f"Splitting {n:,} rows into {total_chunks} files of ~{chunk_size:,} rows each...")

    for i in range(total_chunks):
        start, end = i * chunk_size, min((i + 1) * chunk_size, n)
        part = df.iloc[start:end]
        part_path = out_dir / f"missing_factors_part_{i+1:03d}.csv"
        part.to_csv(part_path, index=False)
        print(f"✅ Wrote {part_path} ({len(part)} rows)")

    print("\nAll chunks saved in:", out_dir)

if __name__ == "__main__":
    main()
