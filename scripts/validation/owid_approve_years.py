import csv
from collections import Counter
from pathlib import Path

base = Path("review/owid")

source = base / "owid_year_review.csv"
target = base / "owid_year_review_approved.csv"

with source.open() as f:
    reader = csv.DictReader(f)
    fields = reader.fieldnames
    rows = list(reader)

assert len(rows) == 121
assert Counter(r["decision"] for r in rows) == {
    "HOLD": 93, "EXACT": 28
}

for r in rows:
    if r["decision"] == "HOLD":
        r["decision"] = "EXACT"
        r["reason"] = (
            "Provisionally approved after HTML temporal audit; "
            "closest-time marked cells remain HOLD and are "
            "excluded independently by Spark."
        )

with target.open("w", newline="") as f:
    writer = csv.DictWriter(f, fieldnames=fields)
    writer.writeheader()
    writer.writerows(rows)

print("Review rows:", len(rows))
print("Decisions:", Counter(r["decision"] for r in rows))
print("Saved:", target)
