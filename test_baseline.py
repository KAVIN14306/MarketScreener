import datetime as dt
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import insights

with TemporaryDirectory() as tmp:
    root=Path(tmp)
    for i in range(1,17):
        (root/f'sec_bhavdata_full_{i:02d}122026.csv').write_text(f'SYMBOL,SERIES,DATE1\nABC,EQ,{i:02d}-Dec-2026\n')
    def data(f):
        n=int(f.stem[-8:-6])
        return {'ABC':(1,n+1,n-1,n,n*10,1,None)}
    with patch.object(insights,'cache',root), patch.object(insights,'session',data):
        d=insights.day_baseline('2026-12-16')
        assert d['date']=='2026-12-15'
        assert d['rows']['ABC'][:3]==[16,14,80]
        assert insights.day_baseline('2026-12-15')['rows']['ABC'][2] is None
        assert not insights.day_baseline('2026-12-01')['rows']
print('Prior-day and volume baseline tests passed')
