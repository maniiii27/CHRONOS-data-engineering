import pandas as pd
import sys
from pathlib import Path

d = pd.read_csv(
    'review/dim_country.csv',
    dtype=str,
    keep_default_na=False
)

u = pd.read_csv(
    Path('raw/owid') / sys.argv[1] / 'observations.csv',
    dtype=str,
    keep_default_na=False
)

assert d.entity_id.is_unique
assert d.source_country_name.is_unique

exact = d.set_index('source_country_name').entity_id.to_dict()

rows = [
    {
        'country_name': name,
        'entity_id': exact.get(name, ''),
        'decision': 'REVIEW',
        'reason': 'Verify geographic identity'
    }
    for name in sorted(u.country_name.unique())
]

pd.DataFrame(rows).to_csv(
    'review/owid_crosswalk.csv',
    index=False,
    mode='x'
)

print(f'Generated {len(rows)} country labels for review.')
