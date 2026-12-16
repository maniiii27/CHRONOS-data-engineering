
import argparse
import csv
import shutil
import tempfile

from datetime import datetime, timezone
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC


URL = "https://unstats.un.org/unsd/snaama/basic"

INDICATORS = {
    "2": ("gdp_current_usd",
          "GDP, at current prices - US Dollars"),

    "4": ("gdp_constant_2020_usd",
          "GDP, at constant 2020 prices - US Dollars"),

    "5": ("gdp_per_capita_usd",
          "GDP, Per Capita GDP - US Dollars"),

    "8": ("gdp_growth_pct",
          "GDP, Annual Rate of Growth - Percentage"),

    "43": ("gdp_per_capita_constant_2020_usd",
           "GDP, Per Capita GDP at constant 2020 prices - US Dollars"),

    "42": ("population", "Population"),
}

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw" / "un"
LOGS = ROOT / "logs"

RAW.mkdir(parents=True, exist_ok=True)
LOGS.mkdir(parents=True, exist_ok=True)

parser = argparse.ArgumentParser()
parser.add_argument("--indicator", choices=INDICATORS, default="5")
args = parser.parse_args()

series_id = args.indicator
indicator, expected_header = INDICATORS[series_id]

options = webdriver.ChromeOptions()
options.add_argument("--headless=new")
options.add_argument("--disable-dev-shm-usage")
options.add_argument("--window-size=1920,1080")
options.add_argument("--remote-debugging-pipe")

snap_chromium = Path("/snap/bin/chromium")
snap_driver = Path("/snap/bin/chromium.chromedriver")

profile_root = None

if snap_chromium.exists() and snap_driver.exists():
    options.binary_location = str(snap_chromium)

    profile_root = Path.home() / "snap/chromium/common/chronos"
    profile_root.mkdir(parents=True, exist_ok=True)

    service = Service(
        executable_path=str(snap_driver),
        log_output=str(LOGS / "chromedriver.log")
    )
else:
    binary = (
        shutil.which("google-chrome")
        or shutil.which("chromium")
    )

    if binary:
        options.binary_location = binary

    service = Service(
        log_output=str(LOGS / "chromedriver.log")
    )

with tempfile.TemporaryDirectory(dir=profile_root) as profile:

    options.add_argument(f"--user-data-dir={profile}")

    driver = webdriver.Chrome(
        service=service,
        options=options
    )

    wait = WebDriverWait(driver, 180)

    try:
        print("Opening UN database...", flush=True)
        driver.get(URL)

        for element_id in [
            "selectCountry",
            "selectYear",
            "selectSerie"
        ]:
            wait.until(
                EC.presence_of_element_located(
                    (By.ID, element_id)
                )
            )

        wait.until(lambda d: d.execute_script("""
            return ["selectCountry", "selectYear", "selectSerie"]
                .every(id =>
                    document.getElementById(id).options.length > 1
                );
        """))

        # Select countries, years and the requested series.
        selection = driver.execute_script("""
            const series = arguments[0];

            function selectOptions(id, value = null) {
                const element = document.getElementById(id);

                for (const option of element.options) {
                    option.selected =
                        !option.disabled &&
                        option.value !== "" &&
                        (value === null || option.value === value);
                }

                element.dispatchEvent(
                    new Event("change", {bubbles: true})
                );

                if (window.jQuery &&
                    jQuery.fn.multiselect &&
                    jQuery(element).data("multiselect")) {
                    jQuery(element).multiselect("refresh");
                }

                return Array.from(element.selectedOptions)
                    .map(o => o.value);
            }

            return {
                countries: selectOptions("selectCountry"),
                years: selectOptions("selectYear"),
                series: selectOptions("selectSerie", series)
            };
        """, series_id)

        print("Countries:", len(selection["countries"]))
        print("Years:", len(selection["years"]))
        print("Series:", selection["series"])

        if len(selection["countries"]) != 250:
            raise RuntimeError("Unexpected country count")

        if len(selection["years"]) != 55:
            raise RuntimeError("Unexpected year count")

        if selection["series"] != [series_id]:
            raise RuntimeError("Incorrect indicator selected")

        print("Submitting request...", flush=True)

        submit = wait.until(
            EC.element_to_be_clickable((
                By.XPATH,
                "//button[normalize-space()='Send request']"
            ))
        )
        submit.click()

        # Wait until the requested statistical table appears.
        wait.until(lambda d: d.execute_script("""
            const table = document.querySelector("#Results");

            return table &&
                table.querySelector("thead") &&
                table.querySelector("thead")
                    .textContent.includes(arguments[0]) &&
                table.querySelectorAll("tbody tr").length
                    >= arguments[1];
        """, expected_header,
            len(selection["countries"]) * len(selection["years"])
        ))

        print("Extracting table...", flush=True)

        # Extract the entire table in one browser operation.
        data = driver.execute_script("""
            const table = document.querySelector("#Results");

            return {
                headers: Array.from(
                    table.querySelectorAll("thead th")
                ).map(cell => cell.textContent.trim()),

                rows: Array.from(
                    table.querySelectorAll("tbody tr")
                ).map(row =>
                    Array.from(row.cells)
                        .map(cell => cell.textContent.trim())
                )
            };
        """)

        headers = data["headers"]
        rows = data["rows"]

        print("Headers:", headers)
        print("Extracted rows:", len(rows))

        if len(headers) != 4 or headers[-1] != expected_header:
            raise RuntimeError(
                f"Unexpected table schema: {headers}"
            )

        if any(len(row) != 4 for row in rows):
            raise RuntimeError("Unexpected row structure")

        timestamp = datetime.now(timezone.utc)
        run_id = timestamp.strftime("%Y%m%dT%H%M%SZ")

        output = RAW / f"un_{indicator}_{run_id}.csv"

        with output.open(
            "w", newline="", encoding="utf-8"
        ) as file:

            writer = csv.writer(file)

            writer.writerow([
                "country_name",
                "year",
                "unit",
                "value",
                "indicator",
                "series_id",
                "source",
                "source_url",
                "scraped_at"
            ])

            for country, year, unit, value in rows:
                writer.writerow([
                    country,
                    year,
                    unit,
                    value,
                    indicator,
                    series_id,
                    "UN",
                    URL,
                    timestamp.isoformat()
                ])

        driver.save_screenshot(
            str(LOGS / f"un_{indicator}_{run_id}.png")
        )

        print("CSV saved:", output)
        print("Total records:", len(rows))
        print("Extraction completed successfully.")

    except Exception:
        driver.save_screenshot(
            str(LOGS / "un_error.png")
        )

        (LOGS / "un_error.html").write_text(
            driver.page_source,
            encoding="utf-8"
        )

        raise

    finally:
        driver.quit()
