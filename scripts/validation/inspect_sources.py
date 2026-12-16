from pyspark.sql import SparkSession
from pyspark.sql import functions as F

spark = (
    SparkSession.builder
    .appName("CHRONOS Analytics Schema Preflight")
    .getOrCreate()
)

spark.sparkContext.setLogLevel("WARN")

BASE = "hdfs://master-node:9000/chronos"

paths = {
    "UN": (
        BASE + "/silver/economy/observations"
    ),
    "UNCTAD": (
        BASE + "/silver/trade/"
        "mani_20261214T182843Z/observations"
    ),
    "OWID": (
        BASE + "/silver/innovation/"
        "owid_20261215T123738Z_v2/observations"
    )
}

for source, path in paths.items():

    print("\n" + "=" * 70)
    print("SOURCE:", source)
    print("PATH:", path)
    print("=" * 70)

    df = spark.read.parquet(path)

    print("\nSCHEMA:")
    df.printSchema()

    print("\nTOTAL ROWS:", df.count())

    columns = [
        c for c in [
            "entity_id",
            "indicator",
            "indicator_id",
            "year",
            "value",
            "unit",
            "unit_raw",
            "quality_status",
            "map_decision",
            "source_id",
            "include_in_country_ranking"
        ]
        if c in df.columns
    ]

    print("\nSAMPLE RECORDS:")

    df.select(*columns).show(5, truncate=False)

    indicator_col = (
        "indicator_id"
        if "indicator_id" in df.columns
        else "indicator"
    )

    groups = [
        c for c in [
            indicator_col,
            "unit",
            "quality_status",
            "map_decision"
        ]
        if c in df.columns
    ]

    print("\nINDICATOR AND QUALITY PROFILE:")

    df.groupBy(*groups).count().orderBy(
        *groups
    ).show(100, truncate=False)

    if "quality_status" in df.columns:

        print("\nVALID OBSERVATION SAMPLES:")

        df.filter(
            F.col("quality_status") == "VALID"
        ).select(*columns).show(5, truncate=False)

spark.stop()

print("\nSCHEMA INSPECTION COMPLETE")
