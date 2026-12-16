import csv
import re
from collections import defaultdict, Counter

base = "review/owid/"

with open(base + "observations.csv") as f:
    rows = list(csv.DictReader(f))

with open(base + "owid_cell_review.csv") as f:
    review = list(csv.DictReader(f))

def key(r):
    return (
        r["indicator_slug"],
        r["requested_year"],
        r["country_name"]
    )

held = {
    key(r) for r in review
    if r["decision"] == "HOLD"
}

stats = defaultdict(Counter)
marked = set()
keys = Counter()

for r in rows:
    k = key(r)
    keys[k] += 1
    indicator = r["indicator_slug"]
    c = stats[indicator]

    c["total"] += 1

    value = (r["value_raw"] or "").strip()
    html = r["cell_html"] or ""

    if r["requested_year"] != r["header_year"]:
        c["header_mismatch"] += 1

    if not html:
        c["missing_html"] += 1

    nearest = "closest-time-notice-icon" in html

    if nearest:
        marked.add(k)
        c["nearest_year"] += 1

    if value in ("", "—", "–", "-", "..", "...", "No data"):
        c["missing"] += 1

    elif not re.fullmatch(
        r"(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?%?",
        value
    ):
        c["unparsed"] += 1

    elif not nearest:
        c["numeric_without_marker"] += 1

    if nearest and k not in held:
        c["unreviewed_nearest"] += 1

print("TOTAL RAW ROWS:", len(rows))
print("DUPLICATE KEYS:", sum(v-1 for v in keys.values()))
print("HOLD REVIEW KEYS:", len(held))
print("HTML NEAREST-YEAR KEYS:", len(marked))
print("MARKED BUT NOT HELD:", len(marked - held))
print("HELD WITHOUT MARKER:", len(held - marked))

for indicator, c in sorted(stats.items()):
    print("\n" + "=" * 60)
    print(indicator)

    for name in [
        "total",
        "nearest_year",
        "missing",
        "numeric_without_marker",
        "unparsed",
        "header_mismatch",
        "missing_html",
        "unreviewed_nearest"
    ]:
        print(f"{name:28s}: {c[name]}")

print("\nAUDIT COMPLETE")
