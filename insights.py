from history_cache import cash_files
import csv, datetime as dt, io, zipfile, threading, time
from collections import defaultdict
from research import cache, pull, base, today
from history_cache import cash
from breadth import extra,pain

def change(a,b):
 if b>0:return round(100*(a/b-1),2)

def signals(bars):
 o,h,l,c,vol,prev,delivery=bars[-1]
 prices=[b[3] for b in bars]
 n=len(prices)
 def mean(k):return sum(prices[-k:])/k
 def ret(k):return change(c,prices[-1-k]) if n>k else None
 volume=sum(b[4] for b in bars[-51:-1])
 spike=round(vol*50/volume,2) if n>50 and volume else None
 rsi=stage=pattern=None
 if n>=15:
  diff=[y-x for x,y in zip(prices[-15:],prices[-14:])]
  total=sum(map(abs,diff))
  if total:rsi=round(100*sum(max(0,x) for x in diff)/total,1)
 if n>=222:
  stage=c>mean(50)>mean(150)>mean(200)>sum(prices[-222:-22])/200
 if n>=56:
  prior=bars[-56:-1]
  pattern='Breakout' if c>max(b[1] for b in prior) else 'Breakdown' if c<min(b[2] for b in prior) else 'Range'
 candle='Doji' if abs(c-o)<=.1*(h-l) else 'Hammer' if min(o,c)-l>=2*abs(c-o) and h-max(o,c)<=abs(c-o) else 'Bull' if c>o else 'Bear'
 return [c,change(c,prev),delivery,vol,spike,ret(5),ret(21),ret(63),None,rsi,pattern,candle,None if stage is None else ('Yes' if stage else 'No'),n]

from functools import lru_cache

@lru_cache(maxsize=265)
def session(f):
 rows={}
 with f.open(encoding='utf-8-sig',newline='') as src:
  for r in csv.reader(src):
   if len(r)<15 or r[1].strip() not in ('EQ','BE','BZ'):continue
   s=r[0].strip()
   if s in rows:continue
   try:rows[s]=tuple(float(r[i]) for i in (4,5,6,8,10,3))+(None if r[14].strip() in ('-','') else float(r[14]),)
   except ValueError:continue
 return rows

def stage_run(bars,dates):
 if len(bars)<222:return None
 closes=[r[3] for r in bars]
 start=len(closes)
 for i in range(len(closes),221,-1):
  if not (closes[i-1]>sum(closes[i-50:i])/50>sum(closes[i-150:i])/150>
          sum(closes[i-200:i])/200>sum(closes[i-222:i-22])/200):break
  start=i-1
 if start==len(closes):return None
 run=closes[start:]
 return [dates[start],len(run),start>221,run[0],change(run[-1],run[0]),change(max(run),run[0]),change(min(run),run[0])]

def stage_entries(symbol,bars,dates,sessions):
 if len(bars)<223:return []
 c=[b[3] for b in bars]
 previous=None
 events=[]
 positions={day:i for i,day in enumerate(dates)}
 for i in range(222,len(c)+1):
  active=c[i-1]>sum(c[i-50:i])/50>sum(c[i-150:i])/150>sum(c[i-200:i])/200>sum(c[i-222:i-22])/200
  day=dates[i-1]
  if active and previous is False and c[i-1]>0 and sessions.get(day,0)==sessions.get(dates[i-2],-2)+1:
   base=c[i-1]
   forward=c[i-1:]
   idx=positions.get(sessions.get(sessions[day]+21))
   events.append([symbol,day,base,dates[-1],change(c[-1],base),change(max(forward),base),change(min(forward),base),change(c[idx],base) if idx is not None else None])
  previous=active
 return events

def candle_setup(bars,row,consecutive):
 if row[13]!='Yes':return
 o,h,l,c=bars[-1][:4]
 if not 0<l<h or not l<=min(o,c)<=max(o,c)<=h:return
 patterns=[]
 if row[11]=='Breakout':patterns.append('Breakout')
 if row[12]=='Hammer':patterns.append('Hammer')
 if consecutive and len(bars)>1:
  po,_,_,pc=bars[-2][:4]
  if po>pc>0 and c>o and o<=pc and c>=po and (o<pc or c>po):
   patterns.append('Bullish engulfing')
 if patterns:return [patterns,h,l,round(h-l,2),round(100*(h-l)/h,2),round(h+2*(h-l),2)]

def week_ends(window):
 weeks={}
 for day in window:
  date=dt.date.fromisoformat(day)
  weeks[date-dt.timedelta(days=date.weekday())]=day
 keys=list(weeks)[-52:]
 if len(keys)!=52 or (keys[-1]-keys[0]).days!=357:return []
 return [weeks[k] for k in keys]

def equity(end):
 files=sorted((dt.datetime.strptime(f.stem[-8:],'%d%m%Y').date(),f) for f in cash_files(cache))
 dates=[str(d) for d,f in files]
 series=defaultdict(list)
 seen=defaultdict(list)
 for d,f in [(d,f) for d,f in files if not end or str(d)<=end][-260:]:
  current=session(f)
  for s,bar in current.items():
   series[s].append(bar)
   seen[s].append(str(d))
  date=str(d)
 rows=[[s,*signals(series[s]),*extra(series[s]),*[volume_mean(series[s],n) for n in (21,50)]] for s in sorted(current)]
 ranked=sorted(set(r[8] for r in rows if r[8]!=None))
 scores={v:round(100*i/(len(ranked)-1),1) for i,v in enumerate(ranked)} if len(ranked)>1 else {}
 for r in rows:r[9]=scores.get(r[8])
 runs={r[0]:stage_run(series[r[0]],seen[r[0]]) for r in rows if r[13]=='Yes'}
 window=[x for x in dates if x<=date][-260:]
 sessions={x:i for i,x in enumerate(window)}
 sessions.update(enumerate(window))
 entries=[event for s in series for event in stage_entries(s,series[s],seen[s],sessions)]
 setups={}
 for row in rows:
  s=row[0]
  setup=candle_setup(series[s],row,len(window)>1 and seen[s][-2:]==window[-2:])
  if setup:setups[s]=setup
 weekly={}
 ends=week_ends(window)
 if ends:
  picks=set(ends)
  for s in current:
   closes=[bar[3] for day,bar in zip(seen[s],series[s]) if day in picks]
   if len(closes)==52 and all(x>0 for x in closes):weekly[s]=closes
 return dict(date=date,dates=dates,rows=rows,stageRuns=runs,stageEntries=entries,entryDates=window[222:],candleSetups=setups,weekly=weekly,weekEnds=ends)

def volume_mean(bars,n):
 if len(bars)<=n:return None
 return sum(b[4] for b in bars[-n-1:-1])/n

def derivatives(f):
 futures=[]
 strike_map=defaultdict(dict)
 options=defaultdict(lambda:[0,0])
 with zipfile.ZipFile(f) as z, z.open(z.namelist()[0]) as raw:
  for r in csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig')):
   s,e,k=r['TckrSymb'],r['XpryDt'],r['FinInstrmTp']
   oi=float(r['OpnIntrst'] or 0)
   if k in ('IDO','STO'):
    options[s,e][r['OptnTp']=='PE']+=oi
    strike_map[s,e].setdefault(float(r['StrkPric']),[0,0])[r['OptnTp']=='PE']+=oi
   elif k in ('IDF','STF') and float(r['TtlTradgVol'])>0:
    c=float(r['ClsPric'])
    p=change(c,float(r['PrvsClsgPric']))
    delta=float(r['ChngInOpnIntrst'])
    tag='Neutral' if not p or not delta else (('Long buildup' if p>0 else 'Short buildup') if delta>0 else ('Short covering' if p>0 else 'Long unwinding'))
    futures.append([s,e,c,p,oi,delta,change(oi,oi-delta),tag])
 for row in futures:
  ce,pe=options[tuple(row[:2])]
  row.extend([ce,pe,round(pe/ce,3) if ce else None,pain(strike_map[tuple(row[:2])])])
 return dict(date=r['TradDt'],rows=futures)

lock=threading.Lock()
memo={}
def report(s):
 key,_,end=s.partition(':')
 if key=='index':return rotation(end)
 if key not in ('equity','fo'):raise ValueError()
 with lock:
  now=time.time()
  if now-memo.get(key,0)>900:
   for i in range(10):
    d=today()-dt.timedelta(days=i)
    if d.weekday()>4 or (not i and dt.datetime.now(dt.timezone(dt.timedelta(hours=5.5))).hour<16):continue
    try:
     if key=='equity':cash(d)
     else:
      f=cache/d.strftime('BhavCopy_NSE_FO_0_0_0_%Y%m%d_F_0000.csv.zip')
      if not f.exists():
       data=pull(base+'content/fo/'+f.name)
       if not zipfile.is_zipfile(io.BytesIO(data)):continue
       f.write_bytes(data)
     break
    except Exception:continue
   memo[key]=now
  files=sorted(cache.glob('BhavCopy_NSE_FO_*.zip') if key=='fo' else cash_files(cache))
  if not files:return dict(error='No NSE reports cached')
  if end and end not in [dt.datetime.strptime(f.stem[-8:],'%d%m%Y').date().isoformat() for f in files if key=='equity']:raise ValueError()
  stamp=(end,len(files),files[-1].name)
  if memo.get(key+'stamp')!=stamp:
   memo[key+'data']=equity(end) if key=='equity' else derivatives(files[-1])
   memo[key+'stamp']=stamp
  return memo[key+'data']

indices=['Nifty 50','Nifty Bank','Nifty IT','Nifty Pharma','Nifty Auto','Nifty Metal','Nifty FMCG','Nifty Realty','Nifty Energy','Nifty Media','Nifty PSU Bank','Nifty Financial Services']
index_lock=threading.Lock()
def rotation(name):
 from feeds import bhav
 if name not in indices:raise ValueError()
 with index_lock:
  if time.time()-memo.get(name+'time',0)>3600:
   data=bhav.call('get_index_history',indexName=name,months=12,endDate='today')['data']
   rows=[[x['date'],x['close'],x.get('pe')] for x in data if x.get('close')]
   if not rows:raise ValueError()
   memo[name]=rows
   memo[name+'time']=time.time()
  return memo[name]

def day_baseline(date):
    """Prior sessions only. Exclude symbols without the latest prior-day bar."""
    day = dt.date.fromisoformat(date)
    files = sorted((dt.datetime.strptime(f.stem[-8:], '%d%m%Y').date(), f)
                   for f in cash_files(cache))
    prior = [(d, f) for d, f in files if d < day][-15:]
    if not prior or (day-prior[-1][0]).days > 7:
        return {'date': None, 'rows': {}}
    days = [session(f) for _, f in prior]
    rows = {}
    for symbol, bar in days[-1].items():
        series = [d[symbol] for d in days if symbol in d]
        volume = sum(r[4] for r in series)/15 if len(series)==15 else None
        rows[symbol] = [bar[1], bar[2], volume, [r[3] for r in series],bar[3]]
    return {'date': str(prior[-1][0]), 'rows': rows}
