
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.common.by import By

from datetime import datetime, timezone
from pathlib import Path
import json
import time
import logging

# WIPO indicator pages
SOURCES = {
    "wipo_total_applications": (
        "https://www3.wipo.int/ipstats/key-search/"
        "search-result?type=KEY&key=201"
    ),
}

# Browser configuration
options = Options()
options.add_argument("--headless=new")
options.add_argument("--disable-dev-shm-usage")

# Use Selenium Manager to find a compatible ChromeDriver
driver = webdriver.Chrome(options=options)
driver.set_page_load_timeout(90)

# Output folders
Path("raw").mkdir(exist_ok=True)
Path("logs").mkdir(exist_ok=True)

# Logging configuration
logging.basicConfig(
    filename="logs/wipo_crawler.log",
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)

try:
    for indicator, url in SOURCES.items():

        try:
            print(f"\nCrawling WIPO indicator: {indicator}")
            logging.info(f"Starting crawl: {indicator}")

            driver.get(url)

            WebDriverWait(driver, 30).until(
                lambda d: d.execute_script(
                    "return document.readyState"
                ) == "complete"
            )

            # Wait for the statistical table to render
            WebDriverWait(driver, 30).until(
                lambda d: d.find_element(
                    By.ID, "pr_id_1-table"
                )
            )

            time.sleep(3)

            table = driver.find_element(
                By.ID, "pr_id_1-table"
            )

            headers = [
                th.text.strip()
                for th in table.find_elements(
                    By.CSS_SELECTOR, "thead th"
                )
            ]

            records = []

            for row in table.find_elements(
                By.CSS_SELECTOR, "tbody tr"
            ):
                values = [
                    cell.text.strip()
                    for cell in row.find_elements(
                        By.CSS_SELECTOR, "td"
                    )
                ]

                if values:
                    records.append(values)

            # Save extracted records
            output = {
                "source": "WIPO IP Statistics Data Center",
                "indicator": indicator,
                "source_url": url,
                "resolved_url": driver.current_url,
                "page_title": driver.title,
                "scraped_at": datetime.now(
                    timezone.utc
                ).isoformat(),
                "headers": headers,
                "records": records,
                "record_count": len(records)
            }

            # Save raw HTML
            Path(f"raw/{indicator}.html").write_text(
                driver.page_source,
                encoding="utf-8"
            )

            # Save metadata and extracted records
            Path(f"raw/{indicator}_metadata.json").write_text(
                json.dumps(output, indent=4),
                encoding="utf-8"
            )

            # Save table as CSV
            import pandas as pd

            df = pd.DataFrame(records, columns=headers)
            df.to_csv(
                f"raw/{indicator}.csv",
                index=False
            )

            # Save screenshot
            driver.save_screenshot(
                f"logs/{indicator}.png"
            )

            print(f"Completed: {indicator}")
            print(f"Records extracted: {len(records)}")

            logging.info(
                f"Completed {indicator}: "
                f"{len(records)} records"
            )

        except Exception as error:
            print(f"Failed: {indicator} - {error}")
            logging.exception(
                f"Failed to crawl {indicator}"
            )

        time.sleep(5)

finally:
    driver.quit()
    print("\nWIPO crawling process finished.")
