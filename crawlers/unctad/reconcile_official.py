import os, pandas as pd
from pathlib import Path
from decimal import Decimal, InvalidOperation

def norm(v):
    import re
    v=re.sub(r'^\s*(?:\(\d+\)\s*)+','',str(v))
    v=re.sub(r'\s+','',v)
    if v == '': return ''
    if v in ('_','..'): return v
    return str(Decimal(v).normalize())

for flow,env in [('exports','EXPORT_CSV'),('imports','IMPORT_CSV')]:
    a=pd.read_csv(os.environ[env],dtype=str,keep_default_na=False)
    b=pd.read_csv(f'review/official_{flow}_long.csv',dtype=str,keep_default_na=False)
    keys=['country_name','year']
    for d in (a,b):
        d['comparison']=d.value.map(norm)
        assert d.groupby(keys).comparison.nunique().max()==1
    j=a.drop_duplicates(keys)[keys+['comparison']].merge(
        b.drop_duplicates(keys)[keys+['comparison']],
        on=keys,how='outer',suffixes=('_scraped','_official'),
        indicator=True,validate='one_to_one'
    )
    bad=j[
        (j['_merge']!='both') |
        (j.comparison_scraped!=j.comparison_official)
    ]
    bad.to_csv(f'review/{flow}_discrepancies.csv',index=False)
    print(flow,'matched keys',len(j)-len(bad),'discrepancies',len(bad))
    assert bad.empty, 'Review discrepancies before publishing'

print('OFFICIAL VALUE RECONCILIATION PASSED (footnote meanings still require review)')
