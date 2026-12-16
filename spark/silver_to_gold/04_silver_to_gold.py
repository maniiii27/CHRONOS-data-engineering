
from pyspark.sql import SparkSession
from pyspark.sql import functions as F
from pyspark.sql.window import Window

BASE = "hdfs://master-node:9000/chronos"

SILVER = BASE + "/silver/economy/observations"
GOLD = BASE + "/gold/rankings/economy"

spark = (
    SparkSession.builder
    .appName("CHRONOS-Silver-to-Gold-Rankings")
    .config("spark.sql.shuffle.partitions", "8")
    .config("spark.sql.session.timeZone", "UTC")
    .config("spark.hadoop.dfs.replication", "3")
    .getOrCreate()
)

spark.sparkContext.setLogLevel("WARN")

try:

    # 1. Read validated Silver observations

    silver = spark.read.parquet(SILVER)

    df = silver.filter(
        (F.col("quality_status") == "VALID") &
        F.col("include_in_country_ranking") &
        F.col("year").between(1990, 2024)
    )

    df = df.select(
        "entity_id",
        "country_name",
        "iso_alpha2",
        "iso_alpha3",
        "year",
        "indicator",
        "value",
        "unit",
        "source"
    ).cache()

    input_count = df.count()

    print("Analysis-ready records:", input_count)

    # 2. Generate annual rankings

    rank_window = (
        Window
        .partitionBy("year", "indicator")
        .orderBy(F.col("value").desc())
    )

    deterministic_window = (
        Window
        .partitionBy("year", "indicator")
        .orderBy(
            F.col("value").desc(),
            F.col("entity_id").asc()
        )
    )

    rankings = (
        df
        .withColumn(
            "rank",
            F.rank().over(rank_window)
        )
        .withColumn(
            "display_position",
            F.row_number().over(deterministic_window)
        )
    )

    # 3. Calculate changes in rank

    history_window = (
        Window
        .partitionBy("entity_id", "indicator")
        .orderBy("year")
    )

    rankings = (
        rankings
        .withColumn(
            "previous_rank",
            F.lag("rank").over(history_window)
        )
        .withColumn(
            "previous_year",
            F.lag("year").over(history_window)
        )
        .withColumn(
            "rank_change",
            F.when(
                F.col("year") == F.col("previous_year") + 1,
                F.col("previous_rank") - F.col("rank")
            )
        )
        .withColumn(
            "processed_at",
            F.current_timestamp()
        )
    ).cache()

    # 4. Display initial business insights

    print("\n===== TOP 10 ECONOMIES: 1990 =====")

    rankings.filter(
        (F.col("indicator") == "gdp_current_usd") &
        (F.col("year") == 1990) &
        (F.col("display_position") <= 10)
    ).select(
        "rank", "country_name", "value"
    ).orderBy("display_position").show(truncate=False)

    print("\n===== TOP 10 ECONOMIES: 2024 =====")

    rankings.filter(
        (F.col("indicator") == "gdp_current_usd") &
        (F.col("year") == 2024) &
        (F.col("display_position") <= 10)
    ).select(
        "rank", "country_name", "value"
    ).orderBy("display_position").show(truncate=False)

    print("\n===== TOP GDP PER CAPITA: 2024 =====")

    rankings.filter(
        (F.col("indicator") == "gdp_per_capita_usd") &
        (F.col("year") == 2024) &
        (F.col("display_position") <= 10)
    ).select(
        "rank", "country_name", "value"
    ).orderBy("display_position").show(truncate=False)

    print("\n===== FASTEST GDP GROWTH: 2024 =====")

    rankings.filter(
        (F.col("indicator") == "gdp_growth_pct") &
        (F.col("year") == 2024) &
        (F.col("display_position") <= 10)
    ).select(
        "rank", "country_name", "value"
    ).orderBy("display_position").show(truncate=False)

    # 5. Compare economic leadership

    print("\n===== GDP RANK HISTORY =====")

    rankings.filter(
        (F.col("indicator") == "gdp_current_usd") &
        F.col("entity_id").isin(
            "USA", "CHN", "IND", "DEU", "JPN"
        ) &
        F.col("year").isin(
            1990, 2000, 2010, 2020, 2024
        )
    ).select(
        "year", "country_name", "rank", "value"
    ).orderBy("year", "rank").show(30, truncate=False)

    # 6. Cross-indicator consistency check

    wide = (
        df.groupBy("entity_id", "country_name", "year")
        .pivot("indicator", [
            "gdp_current_usd",
            "gdp_per_capita_usd",
            "population"
        ])
        .agg(F.first("value"))
    )

    consistency = (
        wide.filter(
            (F.col("population") > 0) &
            (F.col("gdp_current_usd") > 0) &
            (F.col("gdp_per_capita_usd") > 0)
        )
        .withColumn(
            "calculated_gdp_per_capita",
            F.col("gdp_current_usd") /
            F.col("population")
        )
        .withColumn(
            "relative_error_pct",
            F.abs(
                F.col("calculated_gdp_per_capita") -
                F.col("gdp_per_capita_usd")
            ) / F.col("gdp_per_capita_usd") * 100
        )
    )

    print("\n===== GDP CONSISTENCY CHECK =====")

    consistency.agg(
        F.count("*").alias("comparable_records"),
        F.avg("relative_error_pct").alias("mean_error_pct"),
        F.expr(
            "percentile_approx(relative_error_pct, 0.5)"
        ).alias("median_error_pct"),
        F.max("relative_error_pct").alias("max_error_pct")
    ).show(truncate=False)

    print("\n===== LARGEST CONSISTENCY DIFFERENCES =====")

    consistency.select(
        "country_name",
        "year",
        "gdp_per_capita_usd",
        "calculated_gdp_per_capita",
        "relative_error_pct"
    ).orderBy(
        F.col("relative_error_pct").desc()
    ).show(10, truncate=False)

    # 7. Validate and write Gold rankings

    output_count = rankings.count()

    assert output_count == input_count, \
        "Ranking record count mismatch"

    (
        rankings
        .repartition("indicator")
        .write
        .mode("errorifexists")
        .option("compression", "snappy")
        .partitionBy("indicator")
        .parquet(GOLD)
    )

    saved_count = spark.read.parquet(GOLD).count()

    assert saved_count == input_count, \
        "Gold storage verification failed"

    print("\n===== GOLD VERIFICATION =====")
    print("Input records:", input_count)
    print("Saved records:", saved_count)
    print("Output:", GOLD)
    print("GOLD RANKINGS COMPLETED SUCCESSFULLY")

    rankings.unpersist()
    df.unpersist()

finally:
    spark.stop()
