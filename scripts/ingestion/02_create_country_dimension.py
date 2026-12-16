
import csv
import pycountry

from pathlib import Path
from collections import Counter

ROOT = Path.home() / "chronos/config"

INPUT = ROOT / "un_country_names.txt"
OUTPUT = ROOT / "dim_country.csv"

# Explicit mappings for UN naming conventions.
ALIASES = {
    "Bolivia (Plurinational State of)": "BOL",
    "China (mainland)": "CHN",
    "China, Hong Kong SAR": "HKG",
    "China, Macao Special Administrative Region": "MAC",
    "Democratic People's Republic of Korea": "PRK",
    "Democratic Republic of the Congo": "COD",
    "Iran, Islamic Republic of": "IRN",
    "Kingdom of Eswatini": "SWZ",
    "Lao People's Democratic Republic": "LAO",
    "Micronesia (Federated States of)": "FSM",
    "Republic of Korea": "KOR",
    "Republic of Moldova": "MDA",
    "Republic of North Macedonia": "MKD",
    "Russian Federation": "RUS",
    "State of Palestine": "PSE",
    "United Kingdom of Great Britain and Northern Ireland": "GBR",
    "Venezuela (Bolivarian Republic of)": "VEN",
    "Türkiye": "TUR",
}

REGIONS = {
    "Africa": "002",
    "Americas": "019",
    "Asia": "142",
    "Australia and New Zealand": "053",
    "Caribbean": "029",
    "Central America": "013",
    "Central Asia": "143",
    "Eastern Africa": "014",
    "Eastern Asia": "030",
    "Eastern Europe": "151",
    "Europe": "150",
    "Latin America and the Caribbean": "419",
    "Melanesia": "054",
    "Micronesia": "057",
    "Middle Africa": "017",
    "Northern Africa": "015",
    "Northern America": "021",
    "Northern Europe": "154",
    "Oceania": "009",
    "Polynesia": "061",
    "South America": "005",
    "South-Eastern Asia": "035",
    "Southern Africa": "018",
    "Southern Asia": "034",
    "Southern Europe": "039",
    "Sub-Saharan Africa": "202",
    "Western Africa": "011",
    "Western Asia": "145",
    "Western Europe": "155",
}

HISTORICAL = {
    "Former Czechoslovakia": "HIST_CSK",
    "Former Ethiopia": "HIST_ETH",
    "Former Netherlands Antilles": "HIST_ANT",
    "Former Sudan": "HIST_SDN",
    "Former USSR": "HIST_USSR",
    "Former Yugoslavia": "HIST_YUG",
    "Yemen: Former Democratic Yemen": "HIST_YMD",
    "Yemen: Former Yemen Arab Republic": "HIST_YAR",
}

TERRITORIES = {
    "AIA", "ABW", "VGB", "BMU",
    "CYM", "HKG", "MAC", "CUW",
    "PYF", "GRL", "MSR", "NCL",
    "PRI", "SXM", "TCA"
}

SPECIAL_AREAS = {"COK"}

DISPLAY_NAMES = {
    "CHN": "China (mainland)",
    "HKG": "Hong Kong SAR",
    "MAC": "Macao SAR",
    "USA": "United States",
    "GBR": "United Kingdom",
    "RUS": "Russia",
    "KOR": "South Korea",
    "PRK": "North Korea",
    "IRN": "Iran",
    "BOL": "Bolivia",
    "VEN": "Venezuela",
    "VNM": "Vietnam",
    "LAO": "Laos",
    "MDA": "Moldova",
    "MKD": "North Macedonia",
    "SWZ": "Eswatini",
    "TUR": "Türkiye",
    "FSM": "Federated States of Micronesia",
}

FIELDS = [
    "entity_id",
    "source_country_name",
    "country_name",
    "iso_alpha2",
    "iso_alpha3",
    "m49_code",
    "entity_type",
    "include_in_country_ranking",
]

names = INPUT.read_text(
    encoding="utf-8"
).splitlines()

names = sorted({
    name.strip()
    for name in names
    if name.strip()
})

records = []
unmapped = []

for name in names:

    row = dict.fromkeys(FIELDS, "")

    row["source_country_name"] = name
    row["country_name"] = name
    row["include_in_country_ranking"] = "false"

    if name == "World":

        row["entity_id"] = "GLOBAL_001"
        row["m49_code"] = "001"
        row["entity_type"] = "global"

    elif name in REGIONS:

        row["entity_id"] = "REG_" + REGIONS[name]
        row["m49_code"] = REGIONS[name]
        row["entity_type"] = "region"

    elif name in HISTORICAL:

        row["entity_id"] = HISTORICAL[name]
        row["entity_type"] = "historical"

    elif name == "Kosovo":

        row["entity_id"] = "AREA_KOSOVO"
        row["entity_type"] = "special_area"

    elif name == "United Republic of Tanzania: Mainland":

        row["entity_id"] = "TZA_MAINLAND"
        row["country_name"] = "Tanzania Mainland"
        row["entity_type"] = "subnational"

    elif name == "United Republic of Tanzania: Zanzibar":

        row["entity_id"] = "TZA_ZANZIBAR"
        row["country_name"] = "Zanzibar"
        row["entity_type"] = "subnational"

    else:

        try:
            if name in ALIASES:
                country = pycountry.countries.get(
                    alpha_3=ALIASES[name]
                )
            else:
                country = pycountry.countries.lookup(name)

        except LookupError:
            country = None

        if country is None:

            unmapped.append(name)
            continue

        code = country.alpha_3

        row["entity_id"] = code
        row["iso_alpha2"] = country.alpha_2
        row["iso_alpha3"] = code
        row["m49_code"] = country.numeric

        row["country_name"] = DISPLAY_NAMES.get(
            code, name
        )

        if code in TERRITORIES:
            row["entity_type"] = "territory"

        elif code in SPECIAL_AREAS:
            row["entity_type"] = "special_area"

        else:
            row["entity_type"] = "country"
            row["include_in_country_ranking"] = "true"

    records.append(row)

if unmapped:

    print("UNMAPPED ENTITIES:")

    for name in unmapped:
        print(" -", name)

    raise SystemExit(
        "Mapping incomplete. Review unmapped entities."
    )

assert len(records) == len(names)

assert len({
    r["entity_id"] for r in records
}) == len(records), "Duplicate entity IDs detected"

with OUTPUT.open(
    "w", newline="", encoding="utf-8"
) as f:

    writer = csv.DictWriter(
        f, fieldnames=FIELDS
    )

    writer.writeheader()
    writer.writerows(records)

print("\n===== CHRONOS COUNTRY DIMENSION =====")

print("Source entities:", len(names))
print("Mapped entities:", len(records))
print("Unmapped entities:", len(unmapped))

print("\nEntity classification:")

counts = Counter(
    r["entity_type"] for r in records
)

for category, count in sorted(counts.items()):
    print(f"{category:20s}: {count}")

print("\nEligible for country rankings:",
      sum(
          r["include_in_country_ranking"] == "true"
          for r in records
      ))

print("\nUnique entity IDs:",
      len({r["entity_id"] for r in records}))

print("Output:", OUTPUT)
