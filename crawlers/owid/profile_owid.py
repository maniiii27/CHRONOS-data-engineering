import csv, json, sys
from pathlib import Path
import pandas as pd

b = Path('raw/owid') / sys.argv[1]
d = pd.read_csv(b/'observations.csv', dtype=str, keep_default_na=False)
m = json.loads((b/'evidence/manifest.json').read_text())

assert len(m) == 140 and not any(x['status'] == 'ERROR' for x in m)
assert len(d) == sum(x['rows'] for x in m if x['status'] == 'CAPTURED')
assert not d.duplicated(['country_name','requested_year','indicator_slug']).any()
assert d.requested_year.eq(d.header_year).all()

print(d.groupby('indicator_slug').agg(
    rows=('country_name','size'),
    entities=('country_name','nunique'),
    first=('requested_year','min'),
    last=('requested_year','max')
))
print('Skipped years:', [
    (x['slug'], x['year']) for x in m if x['status'] != 'CAPTURED'
])
print('Sample raw formats:', d.value_raw.value_counts().head(30))

r = Path('review')
path = r/'owid_year_review.csv'

with path.open('x', newline='') as f:
    w = csv.writer(f)
    w.writerow(['indicator_slug','requested_year','decision','reason'])
    for x in m:
        if x['status'] == 'CAPTURED':
            w.writerow([
                x['slug'], x['year'], 'HOLD',
                'Inspect rendered metadata and cell annotations'
            ])

with (r/'owid_cell_review.csv').open('x', newline='') as f:
    csv.writer(f).writerow([
        'indicator_slug','requested_year','country_name','decision','reason'
    ])

print('Review files created; HOLD values will not enter numerical analytics.')
