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
    for i in range(6):
        for symbol,price in [('UP',104),('DOWN',89),('FLAT',100),('GAP',107)]:
            if symbol=='GAP' and i==2:continue
            m.record(symbol,t+i*60000,100 if i<5 else price)
    m.flush()
    now=dt.datetime(2026,12,24,9,21,tzinfo=m.zone)
    scan=m.opening_range('',5,now)
    assert {r[0]:r[1] for r in scan['rows']}=={'UP':'Above','DOWN':'Below','FLAT':'Inside'}
    assert scan['excluded']==2
    assert not m.opening_range('',5,now-dt.timedelta(minutes=1))['rows']
    print('Breakouts, gaps, in-progress candle exclusion passed')
