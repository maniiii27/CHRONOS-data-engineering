
from pathlib import Path
from pyspark.sql import SparkSession
from pyspark.sql import functions as F

# ==========================================
# 1. CONFIGURATION
# ==========================================

BASE = "hdfs://master-node:9000/chronos"

REFERENCE = BASE + "/reference/dim_country.csv"
SILVER = BASE + "/silver/economy/observations"
GOLD = BASE + "/gold/rankings/economy"

CONFIG = Path("/opt/chronos/config/mysql.env")

credentials = {}

for line in CONFIG.read_text().splitlines():
    line = line.strip()

    if not line or line.startswith("#"):
        continue

    key, value = line.split("=", 1)
    credentials[key] = value

URL = (
    f"jdbc:mysql://{credentials['MYSQL_HOST']}:"
    f"{credentials['MYSQL_PORT']}/"
    f"{credentials['MYSQL_DATABASE']}"
    "?sslMode=REQUIRED"
    "&connectionTimeZone=UTC"
    "&forceConnectionTimeZoneToSession=true"
    "&rewriteBatchedStatements=true"
    "&connectTimeout=10000"
    "&socketTimeout=120000"
)

spark = (
    SparkSession.builder
    .appName("CHRONOS-MySQL-Ingestion")
    .config("spark.sql.session.timeZone", "UTC")
    .config("spark.sql.shuffle.partitions", "8")
    .config("spark.speculation", "false")
    .getOrCreate()
)

spark.sparkContext.setLogLevel("WARN")

OPTIONS = {
    "url": URL,
    "driver": "com.mysql.cj.jdbc.Driver",
    "user": credentials["MYSQL_USER"],
    "password": credentials["MYSQL_PASSWORD"]
}

EXPECTED = {
    "countries": 250,
    "indicators": 6,
    "sources": 1,
    "observations": 80850,
    "country_rankings": 40286
}


# ==========================================
# 2. REUSABLE JDBC FUNCTIONS
# ==========================================

def read_query(query):

    return (
        spark.read
        .format("jdbc")
        .options(**OPTIONS)
        .option("query", query)
        .load()
    )


def mysql_count(table):

    return int(
        read_query(
            f"SELECT COUNT(*) AS records FROM {table}"
        ).first()["records"]
    )


def write_table(df, table, partitions=1):

    print(f"\n===== LOADING {table.upper()} =====")

    input_count = df.count()

    print("Input records:", input_count)

    assert input_count == EXPECTED[table], (
        f"Unexpected input count for {table}"
    )

    assert mysql_count(table) == 0, (
        f"Target table {table} is not empty"
    )

    (
        df.coalesce(partitions)
        .write
        .format("jdbc")
        .options(**OPTIONS)
        .option("dbtable", table)
        .option("batchsize", "1000")
        .option("numPartitions", str(partitions))
        .option("isolationLevel", "READ_COMMITTED")
        .mode("append")
        .save()
    )

    saved_count = mysql_count(table)

    print("MySQL records:", saved_count)

    assert saved_count == input_count, (
        f"Record count mismatch for {table}"
    )

    print(f"SUCCESS: {table}")


try:

    # ======================================
    # 3. PREFLIGHT DATABASE CHECK
    # ======================================

    print("\n===== MYSQL PREFLIGHT CHECK =====")

    for table in EXPECTED:

        count = mysql_count(table)

        print(f"{table}: {count}")

        if count != 0:
            raise RuntimeError(
                f"Table {table} is not empty. "
                "Stopping to prevent duplicate ingestion."
            )

    # ======================================
    # 4. PREPARE COUNTRY DIMENSION
    # ======================================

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

    # ======================================
    # 5. PREPARE INDICATOR DIMENSION
    # ======================================

    indicator_records = [

        (
            "gdp_current_usd",
            "Nominal GDP",
            "economy",
            "USD",
            "GDP measured at current US dollar prices"
        ),

        (
            "gdp_constant_2020_usd",
            "Real GDP",
            "economy",
            "USD",
            "GDP measured at constant 2020 US dollar prices"
        ),

        (
            "gdp_per_capita_usd",
            "Nominal GDP per capita",
            "economy",
            "USD",
            "GDP per person at current US dollar prices"
        ),

        (
            "gdp_per_capita_constant_2020_usd",
            "Real GDP per capita",
            "economy",
            "USD",
            "GDP per person at constant 2020 US dollar prices"
        ),

        (
            "gdp_growth_pct",
            "Annual GDP growth",
            "economy",
            "PCT",
            "Annual GDP growth rate expressed as a percentage"
        ),

        (
            "population",
            "Population",
            "demography",
            "PERSONS",
            "Total population measured in persons"
        )

    ]

    indicators = spark.createDataFrame(
        indicator_records,
        [
            "indicator_id",
            "indicator_name",
            "category",
            "unit",
            "description"
        ]
    )

    # ======================================
    # 6. PREPARE SOURCE DIMENSION
    # ======================================

    sources = spark.createDataFrame(
        [
            (
                "UN",
                "United Nations National Accounts "
                "Main Aggregates Database",
                "https://unstats.un.org/unsd/snaama/basic",
                "Selenium web scraping"
            )
        ],
        [
            "source_id",
            "source_name",
            "source_url",
            "collection_method"
        ]
    )

    # ======================================
    # 7. PREPARE SILVER OBSERVATIONS
    # ======================================

    silver = spark.read.parquet(SILVER)

    observations = silver.select(

        "entity_id",

        F.col("indicator").alias("indicator_id"),

        F.col("year").cast("short").alias("year"),

        F.col("source").alias("source_id"),

        F.col("value").cast("double").alias("value"),

        "unit",
        "value_raw",
        "unit_raw",
        "quality_status",
        "source_file",
        "scraped_at",
        "processed_at"
    )

    # ======================================
    # 8. PREPARE GOLD RANKINGS
    # ======================================

    gold = spark.read.parquet(GOLD)

    rankings = gold.select(

        "entity_id",

        F.col("indicator").alias("indicator_id"),

        F.col("year").cast("short").alias("year"),

        F.col("source").alias("source_id"),

        F.col("rank").cast("int").alias("ranking"),

        "display_position",
        "previous_rank",
        "previous_year",
        "rank_change",
        "processed_at"
    )

    # ======================================
    # 9. PRE-INGESTION VALIDATION
    # ======================================

    datasets = {
        "countries": countries,
        "indicators": indicators,
        "sources": sources,
        "observations": observations,
        "country_rankings": rankings
    }

    print("\n===== HDFS INPUT VALIDATION =====")

    for table, dataset in datasets.items():

        count = dataset.count()

        print(f"{table}: {count}")

        assert count == EXPECTED[table], (
            f"Incorrect input count: {table}"
        )

    key_columns = [
        "entity_id",
        "indicator_id",
        "year",
        "source_id"
    ]

    orphan_rankings = (
        rankings.join(
            observations.select(*key_columns),
            on=key_columns,
            how="left_anti"
        ).count()
    )

    assert orphan_rankings == 0, (
        "Rankings without matching observations"
    )

    print("Orphan ranking records:", orphan_rankings)

    # ======================================
    # 10. LOAD IN FOREIGN KEY ORDER
    # ======================================

    write_table(countries, "countries")

    write_table(indicators, "indicators")

    write_table(sources, "sources")

    write_table(
        observations,
        "observations",
        partitions=2
    )

    write_table(
        rankings,
        "country_rankings",
        partitions=2
    )

    # ======================================
    # 11. FINAL RECORD RECONCILIATION
    # ======================================

    print("\n===== FINAL MYSQL RECONCILIATION =====")

    total_expected = 0
    total_actual = 0

    for table, expected in EXPECTED.items():

        actual = mysql_count(table)

        print(
            f"{table}: "
            f"expected={expected}, actual={actual}"
        )

        assert actual == expected

        total_expected += expected
        total_actual += actual

    print("\nTotal expected records:", total_expected)
    print("Total actual records:", total_actual)

    # ======================================
    # 12. SQL QUALITY VERIFICATION
    # ======================================

    print("\n===== MYSQL DATA QUALITY =====")

    read_query("""
        SELECT
            quality_status,
            COUNT(*) AS records
        FROM observations
        GROUP BY quality_status
    """).show(truncate=False)

    print("\n===== MYSQL BUSINESS QUERY TEST =====")

    read_query("""
        SELECT
            r.ranking,
            c.country_name,
            ROUND(o.value / 1000000000000, 3)
                AS gdp_trillion_usd
        FROM country_rankings r

        JOIN countries c
            ON r.entity_id = c.entity_id

        JOIN observations o
            ON r.entity_id = o.entity_id
            AND r.indicator_id = o.indicator_id
            AND r.year = o.year
            AND r.source_id = o.source_id

        WHERE r.indicator_id = 'gdp_current_usd'
        AND r.year = 2024
        AND r.display_position <= 10

        ORDER BY r.display_position
    """).orderBy("ranking").show(
        truncate=False
    )

    print("\n===== MYSQL INGESTION SUCCESSFUL =====")

finally:

    spark.stop()
