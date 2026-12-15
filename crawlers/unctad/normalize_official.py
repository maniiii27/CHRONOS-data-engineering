import pandas as pd
from pathlib import Path

CONFIG = {
    "exports": "review/official_exports/US.TradeMerchTotal_20261214_141515.csv",
    "imports": "review/official_imports/US.TradeMerchTotal_20261214_141548.csv",
}

VALUE_SUFFIX = "_Millions_of_US_at_current_prices_Value"
EXPECTED_YEARS = set(range(1990, 2026))

for flow, source in CONFIG.items():
    source = Path(source)
    output = Path(f"review/official_{flow}_long.csv")

    df = pd.read_csv(source, dtype=str, keep_default_na=False)

    assert "Economy_Label" in df.columns, "Missing Economy_Label"

    value_columns = [
        c for c in df.columns if c.endswith(VALUE_SUFFIX)
    ]

    year_map = {
        c: int(c.split("_", 1)[0])
        for c in value_columns
    }

    assert set(year_map.values()) == EXPECTED_YEARS, (
        f"{flow}: Unexpected year coverage"
    )

    long_df = df.melt(
        id_vars=["Economy_Label"],
        value_vars=value_columns,
        var_name="year_column",
        value_name="value"
    )

    long_df["year"] = long_df["year_column"].map(year_map)
    long_df = long_df.rename(
        columns={"Economy_Label": "country_name"}
    )

    long_df = long_df[["country_name", "year", "value"]]
    long_df = long_df.sort_values(
        ["country_name", "year"]
    ).reset_index(drop=True)

    assert not long_df.duplicated(
        ["country_name", "year"]
    ).any()

    assert len(long_df) == len(df) * 36

    long_df.to_csv(output, index=False)

    print(f"\n{flow.upper()}")
    print("Source:", source)
    print("Output:", output)
    print("Geographies:", df["Economy_Label"].nunique())
    print("Rows:", len(long_df))
    print("Years:", long_df["year"].min(), "-", long_df["year"].max())
    print("Blank values:", (long_df["value"] == "").sum())
    print("Sample:")
    print(long_df.head(5).to_string(index=False))

print("\nOFFICIAL NORMALIZATION COMPLETE")
