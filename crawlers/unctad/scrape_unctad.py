
import argparse
import csv
import json
import re
import time
from datetime import datetime, timezone
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.support.ui import WebDriverWait

BASE = Path.home() / 'Data-Engineer-1/CHRONOS_Setup/scraping'
RAW, LOGS = BASE / 'raw/unctad', BASE / 'logs'

RAW.mkdir(parents=True, exist_ok=True)
LOGS.mkdir(parents=True, exist_ok=True)

ROOT = 'https://unctadstat.unctad.org/datacentre/dataviewer/shared-report/'

URLS = {
    'exports': ROOT + 'd21de63f-a477-4606-82ce-4376ea2e2dc2',
    'imports': ROOT + '96a01fb8-7180-4efa-8275-4616f1175e5f'
}

p = argparse.ArgumentParser()
p.add_argument('--flow', choices=URLS, required=True)
p.add_argument('--url')
a = p.parse_args()

flow = a.flow
url = a.url or URLS[flow]

if not re.fullmatch(re.escape(ROOT) + r'[0-9a-fA-F-]{36}', url):
    p.error('Invalid shared-report URL')

unit = 'Millions of US$ at current prices'
years = set(range(1990, 2026))

stamp = datetime.now(timezone.utc)
ts = stamp.strftime('%Y%m%dT%H%M%SZ')

out = RAW / f'unctad_{flow}_{ts}.csv'
partial = out.with_suffix('.partial.csv')

fields = (
    'country_name economy_code year unit value indicator '
    'series_id flow source source_url scraped_at source_row_index'
).split()

records = {}
labels = {}
conflicts = []

H = '.ag-body-horizontal-scroll-viewport'
V = '.ag-body-vertical-scroll-viewport'

opts = Options()
opts.binary_location = '/usr/bin/google-chrome'

for flag in [
    '--headless=new',
    '--window-size=1920,1080',
    '--disable-dev-shm-usage'
]:
    opts.add_argument(flag)

driver = webdriver.Chrome(options=opts)
wait = WebDriverWait(driver, 120)

CAPTURE = """
const g = document.querySelector('ag-grid-angular');
const rows = {};

if (!g) return rows;

g.querySelectorAll('.ag-row').forEach(r => {
    const i = r.getAttribute('row-index');
    if (i === null) return;

    rows[i] ??= {};

    r.querySelectorAll('.ag-cell').forEach(c => {
        const k = c.getAttribute('col-id');
        const v = c.innerText.trim();

        if (k && (v || !(k in rows[i]))) {
            rows[i][k] = v;
        }
    });
});

return rows;
"""


def config():
    return driver.execute_script("""
    const g = document.querySelector(
        'ag-grid-angular [role="grid"]'
    );

    return {
        flow: document.querySelector('#Flow')?.value,
        unit: document.querySelector(
            '#IndicatorFormControl'
        )?.value,
        rows: Number(g?.getAttribute('aria-rowcount')),
        columns: Number(g?.getAttribute('aria-colcount'))
    };
    """)


def ready(d):
    c = config()

    return (
        c['flow'] == flow.capitalize()
        and c['unit'] == unit
        and c['columns'] == 37
        and any(
            r.get('Economy')
            and re.search(r'\d', r.get('M0100/1990', ''))
            for r in d.execute_script(CAPTURE).values()
        )
    )


def dimensions(s, axis):
    return driver.execute_script("""
    const e = document.querySelector(arguments[0]);

    return arguments[1] === 'x'
        ? [e.scrollWidth, e.clientWidth]
        : [e.scrollHeight, e.clientHeight];
    """, s, axis)


def positions(total, visible):
    if visible <= 0:
        raise RuntimeError('Invalid viewport')

    maximum = max(0, total - visible)

    result = list(
        range(0, maximum + 1, max(1, int(visible * 0.75)))
    )

    if result[-1] != maximum:
        result.append(maximum)

    return result


def scroll(s, axis, n):
    driver.execute_script("""
    const e = document.querySelector(arguments[0]);
    e[arguments[1]] = arguments[2];
    """, s, axis, n)

    wait.until(
        lambda d: abs(
            d.execute_script(
                'return document.querySelector(arguments[0])[arguments[1]]',
                s, axis
            ) - n
        ) < 3
    )


def stable():
    time.sleep(1.5)

    previous = None
    repeats = 0
    deadline = time.monotonic() + 30

    while time.monotonic() < deadline:
        rows = driver.execute_script(CAPTURE)

        populated = any(
            r.get('Economy')
            and any('/' in k and v for k, v in r.items())
            for r in rows.values()
        )

        signature = json.dumps(
            rows, sort_keys=True, ensure_ascii=False
        )

        repeats = repeats + 1 if populated and signature == previous else 0

        if repeats >= 2:
            return rows

        previous = signature
        time.sleep(0.75)

    raise RuntimeError(
        'Viewport did not stabilize; partial file retained'
    )


def merge(rows):
    for i, cells in rows.items():
        name = cells.get('Economy', '').strip()

        if not name:
            continue

        if i in labels and labels[i] != name:
            conflicts.append(['label', i, labels[i], name])
            continue

        labels[i] = name

        for column, raw in cells.items():
            m = re.fullmatch(r'M0100/(\d{4})', column)
            raw = raw.strip()

            if not m or int(m[1]) not in years or not raw:
                continue

            y = int(m[1])
            key = (i, y)

            if key in records:
                if records[key]['value'] != raw:
                    conflicts.append([
                        'value', i, y,
                        records[key]['value'], raw
                    ])
                continue

            records[key] = dict(zip(fields, [
                name,
                '',
                y,
                unit,
                raw,
                f'merchandise_{flow}_usd',
                'M0100',
                flow,
                'UNCTAD',
                url,
                stamp.isoformat(),
                i
            ]))


def save(path):
    tmp = path.with_suffix(path.suffix + '.tmp')

    with tmp.open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()

        w.writerows(
            records[k]
            for k in sorted(
                records,
                key=lambda k: (int(k[0]), k[1])
            )
        )

    tmp.replace(path)


try:
    print('Opening report:', url, flush=True)

    driver.get(url)
    wait.until(ready)

    c = config()
    print('Configuration:', c, flush=True)

    driver.save_screenshot(
        str(LOGS / f'unctad_{flow}_{ts}_start.png')
    )

    scroll(H, 'scrollLeft', 0)
    scroll(V, 'scrollTop', 0)

    xs = positions(*dimensions(H, 'x'))
    ys = positions(*dimensions(V, 'y'))

    print('Viewports:', len(xs) * len(ys), flush=True)

    for i, y in enumerate(ys):
        scroll(V, 'scrollTop', y)

        for x in (xs if i % 2 == 0 else reversed(xs)):
            scroll(H, 'scrollLeft', x)
            merge(stable())

        save(partial)

        print(
            f'Band {i+1}/{len(ys)} '
            f'rows={len(labels)} '
            f'records={len(records)} '
            f'conflicts={len(conflicts)}',
            flush=True
        )

    expected = set(range(c['rows'] - 2))
    actual = {int(i) for i in labels}

    incomplete = {
        i: sorted(years - {
            y for j, y in records if j == i
        })
        for i in labels
    }

    incomplete = {
        i: y for i, y in incomplete.items() if y
    }

    report = {
        'configuration': c,
        'flow': flow,
        'url': url,
        'captured_rows': len(labels),
        'captured_records': len(records),
        'unique_labels': len(set(labels.values())),
        'missing_row_indices': sorted(expected - actual),
        'unexpected_row_indices': sorted(actual - expected),
        'incomplete_rows': incomplete,
        'conflicts': conflicts,
        'official_export_reconciled': False,
        'scraped_at': stamp.isoformat()
    }

    out.with_suffix('.json').write_text(
        json.dumps(report, indent=2, ensure_ascii=False),
        encoding='utf-8'
    )

    print(json.dumps(report, indent=2, ensure_ascii=False))

    if not records or expected != actual or incomplete or conflicts:
        raise RuntimeError('Coverage review required')

    save(out)
    partial.unlink(missing_ok=True)

    driver.save_screenshot(
        str(LOGS / f'unctad_{flow}_{ts}_end.png')
    )

    print('PRELIMINARY COVERAGE PASSED:', out)

except Exception:
    if records:
        save(partial)

    driver.save_screenshot(
        str(LOGS / f'unctad_{flow}_{ts}_error.png')
    )

    raise

finally:
    driver.quit()
