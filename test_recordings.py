import datetime as dt
import tempfile
from pathlib import Path
import minute_store as m

with tempfile.TemporaryDirectory() as folder:
    m.db = Path(folder)/'test.db'
    t = int(dt.datetime(2026,12,24,9,15,tzinfo=m.zone).timestamp()*1000)
    for offset, price in [(-1,88),(0,100),(500,110),(600,92)]:
        m.record('ABC',t+offset,price)
    m.flush()
    m.record('ABC',t+1000,101)
    m.record('ABC',t+120000,99)
    m.flush()
    assert m.history('ABC','2026-12-24')['rows']==[('2026-12-24 09:15',100,110,92,101),('2026-12-24 09:17',99,99,99,99)]
    assert not m.history('ABC','2026-12-25')['rows']
    assert not m.history('XYZ','2026-12-24')['rows']
    print('OHLC, reopen, gaps and date isolation passed')
