from insights import stage_run
def run(values):
 return stage_run([(0,0,0,x) for x in values],list(range(len(values))))
assert run(list(range(1,261)))[:3]==[221,39,False]
assert run([100]*222+[105,103])==[222,2,True,105,-1.9,0.0,-1.9]
assert run([100]*222+[105,90]) is None
assert run([50]*200) is None
print('Stage windows passed')
from history_cache import matches_day
import datetime as dt
assert not matches_day(b'SYMBOL,SERIES,DATE1\nABC,EQ,24-Dec-2026',dt.date(2026,12,25))
