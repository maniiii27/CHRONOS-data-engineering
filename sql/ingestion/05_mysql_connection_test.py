
from pathlib import Path
from pyspark.sql import SparkSession

CONFIG = Path("/opt/chronos/config/mysql.env")

credentials = {}

for line in CONFIG.read_text().splitlines():
    line = line.strip()

    if not line or line.startswith("#"):
        continue

    key, value = line.split("=", 1)
    credentials[key] = value

HOST = credentials["MYSQL_HOST"]
PORT = credentials["MYSQL_PORT"]
DATABASE = credentials["MYSQL_DATABASE"]

URL = (
    f"jdbc:mysql://{HOST}:{PORT}/{DATABASE}"
    "?sslMode=REQUIRED"
    "&connectionTimeZone=UTC"
    "&connectTimeout=10000"
    "&socketTimeout=60000"
)

spark = (
    SparkSession.builder
    .appName("CHRONOS-MySQL-Connection-Test")
    .config("spark.sql.session.timeZone", "UTC")
    .getOrCreate()
)

spark.sparkContext.setLogLevel("WARN")

def read_query(query):
    return (
        spark.read
        .format("jdbc")
        .option("url", URL)
        .option("driver", "com.mysql.cj.jdbc.Driver")
        .option("user", credentials["MYSQL_USER"])
        .option("password", credentials["MYSQL_PASSWORD"])
        .option("query", query)
        .load()
    )

try:

    print("\n===== MYSQL CONNECTION TEST =====")

    connection = read_query("""
        SELECT
            VERSION() AS mysql_version,
            DATABASE() AS database_name,
            CURRENT_USER() AS authenticated_user
    """)

    connection.show(truncate=False)

    print("\n===== AVAILABLE TABLES =====")

    tables = read_query("""
        SELECT
            TABLE_NAME AS table_name,
            ENGINE AS storage_engine
        FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = 'chronos'
        AND TABLE_TYPE = 'BASE TABLE'
    """)

    tables.show(truncate=False)

    assert tables.count() == 5, \
        "Expected exactly five relational tables"

    print("\n===== INITIAL TABLE COUNTS =====")

    table_names = [
        "countries",
        "indicators",
        "sources",
        "observations",
        "country_rankings"
    ]

    for table in table_names:

        result = read_query(
            f"SELECT COUNT(*) AS records FROM {table}"
        )

        count = result.first()["records"]

        print(f"{table}: {count}")

    print("\n===== JDBC TEST SUCCESSFUL =====")

finally:
    spark.stop()
