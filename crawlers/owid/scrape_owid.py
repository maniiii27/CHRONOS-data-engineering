import argparse, csv, json, re, time
from pathlib import Path
from datetime import datetime, timezone

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.support.ui import WebDriverWait

SLUGS = [
    'annual-patent-applications',
    'patent-applications-per-million',
    'research-spending-gdp',
    'scientific-publications-per-million'
]

p = argparse.ArgumentParser()
p.add_argument('--batch', required=True)
p.add_argument('--slugs', nargs='+', choices=SLUGS, default=SLUGS)
p.add_argument('--start', type=int, default=1990)
p.add_argument('--end', type=int, default=2024)
a = p.parse_args()

assert re.fullmatch(r'[A-Za-z0-9_-]+', a.batch)
assert 1990 <= a.start <= a.end <= 2024

# Keep output inside the existing CHRONOS project.
root = Path.cwd() / 'raw/owid' / a.batch
root.mkdir(parents=True, exist_ok=False)
evidence = root / 'evidence'
evidence.mkdir()

opts = Options()
opts.binary_location = '/usr/bin/google-chrome'
opts.add_argument('--headless=new')
opts.add_argument('--window-size=1920,1080')
opts.add_argument('--disable-dev-shm-usage')

d = webdriver.Chrome(options=opts)
d.set_page_load_timeout(90)

fields = [
    'country_name', 'requested_year', 'header_year', 'value_raw',
    'cell_html', 'cell_annotations', 'indicator_slug', 'source',
    'source_url', 'scraped_at'
]

js = """
const t = document.querySelector('table');
if (!t) return null;
return {
  headers: Array.from(t.querySelectorAll('thead th')).map(x => x.innerText.trim()),
  rows: Array.from(t.querySelectorAll('tbody tr')).map(r =>
    Array.from(r.cells).map(c => ({
      text: c.innerText.trim(),
      html: c.outerHTML,
      annotations: Array.from(
        c.querySelectorAll('[title],[aria-label],[data-year],time')
      ).concat([c]).map(x => [
        x.getAttribute('title'),
        x.getAttribute('aria-label'),
        x.getAttribute('data-year'),
        x.getAttribute('datetime')
      ])
    }))
  ),
  page: document.title
};
"""

manifest = []

try:
    d.get('https://ourworldindata.org/robots.txt')
    policy = d.find_element('tag name', 'body').text
    (evidence / 'robots.txt').write_text(policy, encoding='utf-8')

    if re.search(r'^\s*Disallow\s*:\s*\S+', policy, re.M | re.I):
        raise RuntimeError('Policy changed; review before proceeding')

    with (root / 'observations.csv').open(
        'w', newline='', encoding='utf-8'
    ) as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()

        for slug in a.slugs:
            for year in range(a.start, a.end + 1):
                url = (
                    f'https://ourworldindata.org/grapher/{slug}'
                    f'?tab=table&time={year}'
                )
                tag = f'{slug}_{year}'
                report = {'slug': slug, 'year': year, 'url': url}

                try:
                    d.get(url)

                    def ready(_):
                        x = d.execute_script(js)
                        if not x or not x['rows'] or not x['headers']:
                            return False
                        if not any(
                            re.fullmatch(r'\d{4}', h) for h in x['headers']
                        ):
                            return False
                        return x

                    x = WebDriverWait(d, 45).until(ready)

                    stable = False
                    for attempt in range(10):
                        time.sleep(1.5)
                        y = d.execute_script(js)
                        if y == x:
                            stable = True
                            break
                        x = y

                    if not stable or not x:
                        raise RuntimeError('Unstable rendered table')

                    headers = x['headers']
                    report['headers'] = headers

                    (evidence / f'{tag}.html').write_text(
                        d.page_source, encoding='utf-8'
                    )
                    d.save_screenshot(str(evidence / f'{tag}.png'))

                    if str(year) not in headers:
                        report['status'] = 'YEAR_NOT_RENDERED'
                        report['rows'] = 0
                    else:
                        i = headers.index(str(year))
                        n = 0
                        seen = set()

                        if not headers[0].lower().startswith('country'):
                            raise RuntimeError('Unexpected label column')

                        for row in x['rows']:
                            if len(row) <= i or not row[0]['text']:
                                raise RuntimeError('Unexpected row shape')

                            name = row[0]['text']
                            cell = row[i]

                            if name in seen:
                                raise RuntimeError(
                                    'Duplicate row label ' + name
                                )
                            seen.add(name)

                            w.writerow({
                                'country_name': name,
                                'requested_year': year,
                                'header_year': headers[i],
                                'value_raw': cell['text'],
                                'cell_html': cell['html'],
                                'cell_annotations': json.dumps(
                                    cell['annotations'], ensure_ascii=False
                                ),
                                'indicator_slug': slug,
                                'source': 'OWID',
                                'source_url': url,
                                'scraped_at': datetime.now(
                                    timezone.utc
                                ).isoformat()
                            })
                            n += 1

                        report.update(status='CAPTURED', rows=n)

                    f.flush()

                except Exception as e:
                    report.update(status='ERROR', error=str(e))
                    manifest.append(report)
                    (evidence / 'manifest.json').write_text(
                        json.dumps(manifest, indent=2), encoding='utf-8'
                    )
                    raise

                manifest.append(report)
                (evidence / 'manifest.json').write_text(
                    json.dumps(manifest, indent=2), encoding='utf-8'
                )

                print(report, flush=True)
                time.sleep(2)

    print('CAPTURE COMPLETE', root, flush=True)

finally:
    d.quit()
