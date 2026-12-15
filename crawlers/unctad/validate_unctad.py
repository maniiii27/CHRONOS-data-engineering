import os, pandas as pd, re
from pathlib import Path

keys = ['country_name', 'year', 'indicator']
sets = {}

for flow, env in [('exports', 'EXPORT_CSV'), ('imports', 'IMPORT_CSV')]:
    p = Path(os.environ[env])
    assert '.partial.' not in p.name

    d = pd.read_csv(p, dtype=str, keep_default_na=False)

    assert set(d.flow) == {flow}
    assert set(d.indicator) == {f'merchandise_{flow}_usd'}
    assert set(d.source) == {'UNCTAD'}
    assert set(d.unit) == {'Millions of US$ at current prices'}

    assert not d.duplicated(['source_row_index', 'year']).any()

    assert d.groupby('source_row_index').year.apply(
        lambda x: set(x) == set(map(str, range(1990, 2026)))
    ).all()

    assert d.groupby(keys).value.nunique().max() == 1, 'Conflicting business keys'

    print(flow, 'raw', len(d), 'duplicates', d.duplicated(keys).sum())

    d = d.drop_duplicates(keys).copy()
    d['normalized'] = d.value.str.replace(
        r'^\s*(?:\(\d+\)\s*)+', '', regex=True
    ).str.replace(r'\s+', '', regex=True)

    d['numeric'] = pd.to_numeric(d.normalized, errors='coerce')

    print(
        'unique', len(d),
        'numeric', d.numeric.notna().sum(),
        'non-numeric',
        d.loc[d.numeric.isna(), 'value'].value_counts().to_dict()
    )

    assert d.loc[d.numeric.isna(), 'normalized'].isin(['_', '..']).all(), \
        'Unknown value format; review'

    sets[flow] = d

pair = sets['exports'].merge(
    sets['imports'],
    on=['country_name', 'year'],
    how='outer',
    indicator=True,
    validate='one_to_one'
)

print(pair['_merge'].value_counts().to_string())

assert pair['_merge'].eq('both').all(), \
    'Different geographical/year coverage; review'

print(
    'Numeric paired records:',
    (pair.numeric_x.notna() & pair.numeric_y.notna()).sum()
)

print('LOCAL VALIDATION PASSED; official comparison still required')
