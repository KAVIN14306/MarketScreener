from insights import stage_run
def run(values):
 return stage_run([(0,0,0,x) for x in values],list(range(len(values))))
assert run(list(range(1,261)))[:3]==[221,39,False]
assert run([100]*222+[105,103])==[222,2,True,105,-1.9,0.0,-1.9]
assert run([100]*222+[105,90]) is None
assert run([50]*200) is None
print('Stage windows passed')
from insights import stage_entries
values=[100]*222+[105,90]+[100]*20
ds=list(map(str,range(len(values))))
calendar={day:i for i,day in enumerate(ds)}
calendar.update(enumerate(ds))
def events(n):
 return stage_entries('ABC',[(0,0,0,x) for x in values[:n]],ds[:n],calendar)
assert not events(222)
assert events(223)[0][7] is None
assert events(244)[0]==['ABC','222',105,'243',-4.76,0,-14.29,-4.76]
calendar['221']=219
assert not events(223)
from insights import candle_setup
bars=[(105,106,99,100),(99,110,98,108)]
row=[None]*11+['Breakout','Bull','Yes']
assert candle_setup(bars,row,True)==[['Breakout','Bullish engulfing'],110,98,12,10.91,134]
assert candle_setup(bars,row,False)[0]==['Breakout']
row[11]='Range'
assert not candle_setup(bars,row,False)
row[13]='No'
assert not candle_setup(bars,row,True)
from history_cache import matches_day
import datetime as dt
from insights import week_ends
mondays=[str(dt.date(2025,12,1)+dt.timedelta(weeks=i)) for i in range(53)]
assert week_ends(mondays)==mondays[1:]
assert not week_ends(mondays[:51])
assert not week_ends(mondays[:30]+mondays[31:])
assert week_ends(mondays+['2026-12-02'])[-1]=='2026-12-02'
assert not matches_day(b'SYMBOL,SERIES,DATE1\nABC,EQ,24-Dec-2026',dt.date(2026,12,25))
