# clear_unknown_from_cache.py
# Remove all rows whose JSON payload has unit_type == "unknown"

import sqlite3
import json
from pathlib import Path
import shutil
import sys

def main(db_path_str="ingredient_cache.sqlite"):
    db_path = Path(db_path_str)
    if not db_path.exists():
        print(f"[ERR] DB not found: {db_path}")
        sys.exit(1)

    # --- backup first ---
    backup_path = db_path.with_suffix(db_path.suffix + ".bak_json")
    shutil.copy2(db_path, backup_path)
    print(f"[INFO] Backup created at: {backup_path}")

    conn = sqlite3.connect(str(db_path))
    cur = conn.cursor()

    # Make sure table exists
    cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='cache'")
    if not cur.fetchone():
        print("[ERR] Table 'cache' not found in DB.")
        conn.close()
        return

    # Count total rows before
    cur.execute("SELECT COUNT(*) FROM cache")
    (total_before,) = cur.fetchone()
    print(f"[INFO] Total rows before: {total_before}")

    # Load all keys + payloads
    cur.execute("SELECT ckey, payload FROM cache")
    rows = cur.fetchall()

    to_delete = []
    for ckey, payload in rows:
        try:
            obj = json.loads(payload)
        except Exception:
            # If JSON is corrupt, keep it (or choose to delete – here we keep)
            continue

        # obj is the dict we stored in cache_set(..)
        # e.g. {"key": "...", "unit_type": "g_per_ml", ...}
        if obj.get("unit_type") == "unknown":
            to_delete.append((ckey,))

    print(f"[INFO] Found {len(to_delete)} rows with unit_type='unknown'")

    if to_delete:
        cur.executemany("DELETE FROM cache WHERE ckey = ?", to_delete)
        conn.commit()

    # Count after
    cur.execute("SELECT COUNT(*) FROM cache")
    (total_after,) = cur.fetchone()
    print(f"[INFO] Total rows after delete: {total_after}")

    print("[INFO] Running VACUUM ...")
    conn.execute("VACUUM")
    conn.close()
    print("✅ Done.")

if __name__ == "__main__":
    # Allow: python clear_unknown_from_cache.py mydb.sqlite
    if len(sys.argv) > 1:
        main(sys.argv[1])
    else:
        main()
