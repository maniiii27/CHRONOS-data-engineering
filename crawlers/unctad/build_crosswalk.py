import os
import pandas as pd

u = pd.read_csv(os.environ['EXPORT_CSV'], dtype=str, keep_default_na=False)
d = pd.read_csv('review/dim_country.csv', dtype=str, keep_default_na=False)

assert d.source_country_name.is_unique
assert d.entity_id.is_unique

exact = d.set_index('source_country_name').entity_id.to_dict()

rows = []
for name in sorted(u.country_name.unique()):
    rows.append({
        'source_country_name': name,
        'entity_id': exact.get(name, ''),
        'decision': 'REVIEW',
        'reason': (
            'Exact-name candidate; verify identity'
            if name in exact
            else 'Needs official code/identity review'
        )
    })

pd.DataFrame(rows).to_csv('review/unctad_crosswalk.csv', index=False)

print('Review all rows: set decision MAP or EXCLUDE, provide reason. No blank decisions.')
print('Rows to review:', len(rows))
