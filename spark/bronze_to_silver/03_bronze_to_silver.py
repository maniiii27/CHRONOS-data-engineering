
from pyspark.sql import SparkSession
from pyspark.sql import functions as F
from pyspark.sql.types import (
    StructType,
    StructField,
    StringType
)

BASE = "hdfs://master-node:9000/chronos"

BRONZE = BASE + "/bronze/un/*.csv"
REFERENCE = BASE + "/reference/dim_country.csv"

SILVER = BASE + "/silver/economy/observations"
QUALITY = BASE + "/silver/economy/data_quality"

spark = (
    SparkSession.builder
    .appName("CHRONOS-Bronze-to-Silver")
    .config("spark.sql.shuffle.partitions", "8")
    .config("spark.sql.session.timeZone", "UTC")
    .config("spark.sql.ansi.enabled", "false")
    .config("spark.hadoop.dfs.replication", "3")
    .getOrCreate()
)

spark.sparkContext.setLogLevel("WARN")

raw_columns = [
    "country_name",
    "year",
    "unit",
    "value",
    "indicator",
    "series_id",
    "source",
    "source_url",
    "scraped_at"
]

schema = StructType([
    StructField(c, StringType(), True)
    for c in raw_columns
])

try:

    # ---------------------------------
    # 1. READ BRONZE DATA
    # ---------------------------------

    raw = (
        spark.read
        .option("header", "true")
        .option("enforceSchema", "false")
        .option("mode", "FAILFAST")
        .schema(schema)
        .csv(BRONZE)
        .withColumn(
            "source_file",
            F.input_file_name()
        )
    )

    raw_count = raw.count()

    print("Bronze records:", raw_count)

    raw = (
        raw
        .withColumnRenamed(
            "country_name", "source_country_name"
        )
        .withColumnRenamed("value", "value_raw")
        .withColumnRenamed("unit", "unit_raw")
        .withColumnRenamed("year", "year_raw")
        .withColumnRenamed("scraped_at", "scraped_at_raw")
    )

    # ---------------------------------
    # 2. READ COUNTRY DIMENSION
    # ---------------------------------

    countries = (
        spark.read
        .option("header", "true")
        .option("inferSchema", "false")
        .csv(REFERENCE)
        .withColumn(
            "include_in_country_ranking",
            F.col("include_in_country_ranking")
            .cast("boolean")
        )
    )

    dimension_count = countries.count()

    print("Dimension records:", dimension_count)

    assert dimension_count == 250

    assert (
        countries.select("entity_id").distinct().count()
        == dimension_count
    ), "Duplicate dimension entity IDs"

    assert (
        countries.select("source_country_name")
        .distinct().count() == dimension_count
    ), "Duplicate dimension join keys"

    # ---------------------------------
    # 3. BROADCAST JOIN
    # ---------------------------------

    df = raw.join(
        F.broadcast(countries),
        on="source_country_name",
        how="left"
    )

    # ---------------------------------
    # 4. STANDARDIZE VALUES
    # ---------------------------------

    expected_unit = (
        F.when(
            F.col("indicator") == "population",
            F.lit("Persons")
        )
        .when(
            F.col("indicator") == "gdp_growth_pct",
            F.lit("Percentage")
        )
        .when(
            F.col("indicator").isin(
                "gdp_current_usd",
                "gdp_constant_2020_usd",
                "gdp_per_capita_usd",
                "gdp_per_capita_constant_2020_usd"
            ),
            F.lit("US$")
        )
    )

    df = (
        df
        .withColumn(
            "year",
            F.col("year_raw").cast("int")
        )
        .withColumn(
            "value",
            F.regexp_replace(
                F.trim(F.col("value_raw")),
                ",",
                ""
            ).cast("double")
        )
        .withColumn(
            "expected_unit",
            expected_unit
        )
        .withColumn(
            "unit",
            F.when(
                F.col("unit_raw") == "US$", "USD"
            )
            .when(
                F.col("unit_raw") == "Percentage", "PCT"
            )
            .when(
                F.col("unit_raw") == "Persons", "PERSONS"
            )
        )
        .withColumn(
            "scraped_at",
            F.to_timestamp("scraped_at_raw")
        )
        .withColumn(
            "processed_at",
            F.current_timestamp()
        )
        .withColumn(
            "in_chronos_period",
            F.col("year").between(1990, 2024)
        )
    )

    # ---------------------------------
    # 5. DATA QUALITY CLASSIFICATION
    # ---------------------------------

    df = df.withColumn(
        "quality_status",

        F.when(
            F.col("entity_id").isNull(),
            "UNMAPPED_ENTITY"
        )
        .when(
            F.col("year").isNull() |
            (~F.col("year").between(1970, 2024)),
            "INVALID_YEAR"
        )
        .when(
            F.col("expected_unit").isNull(),
            "UNKNOWN_INDICATOR"
        )
        .when(
            F.col("scraped_at").isNull(),
            "INVALID_TIMESTAMP"
        )
        .when(
            F.col("value_raw").isNull() |
            F.trim(F.col("value_raw")).isin("", "..."),
            "MISSING_VALUE"
        )
        .when(
            F.col("value").isNull() |
            F.isnan("value") |
            (F.abs(F.col("value")) == float("inf")),
            "INVALID_NUMERIC"
        )
        .when(
            F.col("unit_raw").isNull() |
            (F.col("unit_raw") != F.col("expected_unit")),
            "INVALID_UNIT"
        )
        .when(
            (F.col("indicator") != "gdp_growth_pct") &
            (F.col("value") < 0),
            "INVALID_NEGATIVE_VALUE"
        )
        .when(
            (F.col("indicator") == "population") &
            (
                (F.col("value") <= 0) |
                (F.col("value") != F.floor("value"))
            ),
            "INVALID_POPULATION"
        )
        .otherwise("VALID")
    )

    df = df.cache()

    # ---------------------------------
    # 6. VALIDATE TRANSFORMATION
    # ---------------------------------

    silver_count = df.count()

    print("\n===== RECORD RECONCILIATION =====")

    print("Bronze records:", raw_count)
    print("Silver records:", silver_count)

    assert raw_count == silver_count, \
        "Record count changed after transformation"

    unmapped = df.filter(
        F.col("entity_id").isNull()
    ).count()

    print("Unmapped entities:", unmapped)

    assert unmapped == 0, \
        "Unmapped geographical entities detected"

    duplicates = (
        df.groupBy(
            "entity_id",
            "year",
            "indicator"
        )
        .count()
        .filter(F.col("count") > 1)
    )

    duplicate_count = duplicates.count()

    print("Duplicate key groups:", duplicate_count)

    assert duplicate_count == 0, \
        "Duplicate observations detected"

    print("\n===== DATA QUALITY STATUS =====")

    df.groupBy("quality_status") \
        .count() \
        .show(truncate=False)

    print("\n===== ENTITY CLASSIFICATION =====")

    df.groupBy("entity_type") \
        .count() \
        .orderBy("entity_type") \
        .show(truncate=False)

    # ---------------------------------
    # 7. BUILD QUALITY REPORT
    # ---------------------------------

    quality = (
        df.groupBy("indicator")
        .agg(
            F.count("*").alias("total_records"),

            F.sum(
                F.when(
                    F.col("quality_status") == "VALID",
                    1
                ).otherwise(0)
            ).alias("valid_records"),

            F.sum(
                F.when(
                    F.col("quality_status") != "VALID",
                    1
                ).otherwise(0)
            ).alias("flagged_records"),

            F.countDistinct("entity_id")
            .alias("geographical_entities")
        )
        .withColumn(
            "completeness_pct",
            F.round(
                F.col("valid_records") /
                F.col("total_records") * 100,
                2
            )
        )
    )

    print("\n===== DATA QUALITY REPORT =====")

    quality.orderBy("indicator").show(
        truncate=False
    )

    # ---------------------------------
    # 8. WRITE SILVER PARQUET
    # ---------------------------------

    silver = df.select(
        "entity_id",
        "source_country_name",
        "country_name",
        "iso_alpha2",
        "iso_alpha3",
        "m49_code",
        "entity_type",
        "include_in_country_ranking",
        "year",
        "indicator",
        "series_id",
        "value",
        "unit",
        "value_raw",
        "unit_raw",
        "year_raw",
        "quality_status",
        "in_chronos_period",
        "source",
        "source_url",
        "source_file",
        "scraped_at",
        "scraped_at_raw",
        "processed_at"
    )

    print("\nWriting Silver observations...")

    (
        silver
        .repartition("indicator")
        .write
        .mode("errorifexists")
        .option("compression", "snappy")
        .partitionBy("indicator")
        .parquet(SILVER)
    )

    print("Writing data quality report...")

    (
        quality
        .coalesce(1)
        .write
        .mode("errorifexists")
        .parquet(QUALITY)
    )

    # ---------------------------------
    # 9. VERIFY WRITTEN DATA
    # ---------------------------------

    saved = spark.read.parquet(SILVER)

    saved_count = saved.count()

    print("\n===== SILVER VERIFICATION =====")
    print("Saved records:", saved_count)

    assert saved_count == raw_count, \
        "Silver output count mismatch"

    print("\n===== ANALYSIS-READY OBSERVATIONS =====")

    analytical = saved.filter(
        (F.col("quality_status") == "VALID") &
        F.col("include_in_country_ranking") &
        F.col("in_chronos_period")
    )

    analytical.groupBy("indicator") \
        .count() \
        .orderBy("indicator") \
        .show(truncate=False)

    print("\nTotal analysis-ready records:",
          analytical.count())

    print("\n===== ETL COMPLETED SUCCESSFULLY =====")

    df.unpersist()

finally:
    spark.stop()
