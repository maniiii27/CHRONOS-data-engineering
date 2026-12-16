
from pyspark.sql import SparkSession
from pyspark.sql import functions as F
from pyspark.sql.types import (
    StructType,
    StructField,
    StringType
)

BRONZE = "hdfs://master-node:9000/chronos/bronze/un/*.csv"

spark = (
    SparkSession.builder
    .appName("CHRONOS-UN-Data-Profiling")
    .config("spark.sql.shuffle.partitions", "8")
    .getOrCreate()
)

spark.sparkContext.setLogLevel("WARN")

schema = StructType([
    StructField("country_name", StringType(), True),
    StructField("year", StringType(), True),
    StructField("unit", StringType(), True),
    StructField("value", StringType(), True),
    StructField("indicator", StringType(), True),
    StructField("series_id", StringType(), True),
    StructField("source", StringType(), True),
    StructField("source_url", StringType(), True),
    StructField("scraped_at", StringType(), True)
])

try:
    raw = (
        spark.read
        .option("header", "true")
        .option("enforceSchema", "false")
        .option("mode", "FAILFAST")
        .schema(schema)
        .csv(BRONZE)
    )

    df = (
        raw
        .withColumn(
            "year_numeric",
            F.col("year").cast("int")
        )
        .withColumn(
            "value_numeric",
            F.regexp_replace(
                F.trim(F.col("value")),
                ",",
                ""
            ).cast("double")
        )
    ).cache()

    print("\n===== CHRONOS RAW DATA SCHEMA =====")
    df.printSchema()

    print("\n===== SAMPLE RECORDS =====")
    df.show(10, truncate=False)

    print("\n===== TOTAL RAW RECORDS =====")
    print(df.count())

    print("\n===== DATA QUALITY BY INDICATOR =====")

    profile = (
        df.groupBy("indicator")
        .agg(
            F.count("*").alias("total_records"),

            F.count("value_numeric")
            .alias("valid_values"),

            F.sum(
                F.when(
                    F.col("value_numeric").isNull(), 1
                ).otherwise(0)
            ).alias("missing_values"),

            F.countDistinct("country_name")
            .alias("countries_areas"),

            F.min("year_numeric").alias("first_year"),

            F.max("year_numeric").alias("last_year")
        )
        .withColumn(
            "completeness_pct",
            F.round(
                F.col("valid_values") /
                F.col("total_records") * 100,
                2
            )
        )
        .orderBy("indicator")
    )

    profile.show(truncate=False)

    print("\n===== DUPLICATE COUNTRY-YEAR-INDICATORS =====")

    duplicates = (
        df.groupBy(
            "country_name",
            "year_numeric",
            "indicator"
        )
        .count()
        .filter(F.col("count") > 1)
    )

    print("Duplicate key groups:", duplicates.count())

    print("\n===== CHRONOS PERIOD: 1990-2024 =====")

    period = df.filter(
        F.col("year_numeric").between(1990, 2024)
    )

    period.agg(
        F.count("*").alias("total_records"),
        F.count("value_numeric").alias("valid_values")
    ).show()

    print("\n===== DATASET PARTITIONS =====")
    print(df.rdd.getNumPartitions())

    print("\n===== UNIT DISTRIBUTION =====")

    df.groupBy("indicator", "unit") \
        .count() \
        .orderBy("indicator", "unit") \
        .show(50, truncate=False)

    df.unpersist()

    print("\n===== PROFILING COMPLETED =====")

finally:
    spark.stop()
