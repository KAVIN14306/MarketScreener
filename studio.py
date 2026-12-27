import re, time, datetime as dt, math, json, requests, threading
from urllib.parse import quote
from feeds import cache
benchmarks={'NIFTY50':('^NSEI','99926000'),'BANKNIFTY':('^NSEBANK','99926009'),'INDIAVIX':('^INDIAVIX','99926017')}
guard=threading.Lock()
def prices(symbol):
 if not re.fullmatch('[A-Z0-9&-]{1,25}',symbol):raise ValueError()
 file=cache/('studio_'+symbol+'.json')
 with guard:
  if file.exists() and time.time()-file.stat().st_mtime<3600:return json.loads(file.read_bytes())
  r=requests.get('https://query1.finance.yahoo.com/v8/finance/chart/'+quote(benchmarks.get(symbol,(symbol+'.NS',))[0],safe=''),params={'range':'10y','interval':'1d'},headers={'User-Agent':'Mozilla/5.0'},timeout=20)
  r.raise_for_status()
  data=r.json()['chart']['result'][0]
  q=data['indicators']['quote'][0]
  rows=[]
  for i,t in enumerate(data['timestamp']):
   vals=[q[k][i] for k in ('open','high','low','close','volume')]
   if any(v is None or not math.isfinite(v) for v in vals) or min(vals[:4])<=0:continue
   day=dt.datetime.fromtimestamp(t,dt.timezone(dt.timedelta(hours=5.5))).date()
   rows.append([str(day),*vals])
  if len(rows)<2:raise ValueError()
  file.write_text(json.dumps(rows))
  return rows

def seasons(rows):
 months={}
 for d,o,h,l,c,v in rows:months[d[:7]]=c
 out={}
 for m,p in months.items():
  y,k=map(int,m.split('-'))
  prev=months.get(f'{y-int(k==1)}-{k-1 or 12:02}')
  if prev:out.setdefault(y,[None]*12)[k-1]=100*(p/prev-1)
 return out
import talib,numpy as np
from talib import abstract
library={}
for group,names in talib.get_function_groups().items():
 if group.startswith('Math'):continue
 for name in names:
  if name=='MAVP':continue
  f=abstract.Function(name)
  library[name]=[group,f.info['display_name'],f.parameters.get('timeperiod')]

def studies(rows,names):
 inputs={k:np.array([r[i] for r in rows],dtype=float) for i,k in enumerate(['date','open','high','low','close','volume']) if i}
 result=[]
 for spec in names:
  name,_,period=spec.partition(':')
  if name not in library:raise ValueError()
  f=abstract.Function(name)
  if period:
   if library[name][2] is None or not 2<=int(period)<=250:raise ValueError()
   f.set_parameters({'timeperiod':int(period)})
  if f.lookback>=len(rows):raise ValueError('Insufficient history')
  outputs=f(inputs)
  if not isinstance(outputs,(list,tuple)):outputs=[outputs]
  for label,values in zip(f.output_names,outputs):
   result.append([spec+(' '+label if len(outputs)>1 else ''),library[name][0] in ('Overlap Studies','Price Transform') and name!='HT_TRENDMODE',[round(float(x),6) if np.isfinite(x) else None for x in values]])
 return result
def studio(symbol,query,frame=0):
 names=query.split(',') if query else []
 if len(names)>5:raise ValueError()
 if symbol.startswith('INDEX/'):
  if frame:raise ValueError()
  from nse_indices import chart
  bars=chart(symbol[6:])
  results=[];skipped=[]
  for name in names:
   try:results.extend(studies(bars,[name]))
   except (TypeError,ValueError):skipped.append(name)
  return dict(rows=bars,library=library,studies=results,seasons=seasons(bars),skipped=skipped)
 if frame:
  rows,stamp=intraday(symbol,frame)
  out=[];skipped=[]
  for name in names:
   try:out.extend(studies(rows,[name]))
   except ValueError:skipped.append(name)
  return dict(rows=rows,library=library,studies=out,stamp=stamp,skipped=skipped)
 rows=prices(symbol)
 return dict(rows=rows,library=library,studies=studies(rows,names),seasons=seasons(rows))

intraday_cache={}
intraday_lock=threading.Lock()
ist=dt.timezone(dt.timedelta(hours=5.5))

def aggregate(rows,minutes):
 if minutes not in (5,15,30,60):raise ValueError()
 bars=[]
 for date,o,h,l,c,v in rows:
  t=dt.datetime.fromisoformat(date)
  minute=t.hour*60+t.minute-555
  if not 0<=minute<375:continue
  start=(t-dt.timedelta(minutes=minute%minutes)).strftime('%Y-%m-%d %H:%M')
  if not bars or bars[-1][0]!=start:bars.append([start,o,h,l,c,v])
  else:
   a=bars[-1]
   a[2]=max(h,a[2]);a[3]=min(l,a[3]);a[4]=c
   a[5]=None if v is None or a[5] is None else a[5]+v
 return bars

def intraday(symbol,minutes):
 from market import master
 from feeds import angel
 from stream import ticks
 if not re.fullmatch('[A-Z0-9&-]{1,25}',symbol) or minutes not in (5,15,30,60):raise ValueError()
 now=dt.datetime.now(ist)
 with intraday_lock:
  updated,rows=intraday_cache.get(symbol,(0,[]))
  if time.time()-updated>90:
   token=benchmarks[symbol][1] if symbol in benchmarks else next(x['token'] for x in master() if x['exch_seg']=='NSE' and x['symbol']==symbol+'-EQ')
   raw=angel.call('get_candle_data',exchange='NSE',symboltoken=token,interval='FIVE_MINUTE',fromdate=str(now.date()-dt.timedelta(days=16))+' 09:15',todate=now.strftime('%Y-%m-%d %H:%M')).get('data')
   if raw:
    rows=sorted([[x[0][:16].replace('T',' '),*x[1:6]] for x in raw if '09:15'<=x[0][11:16]<'15:30'])
    updated=time.time()
   if not rows:raise ValueError()
  tick=ticks([symbol])['ticks'].get(symbol)
  stamp=None
  if tick and 0<=time.time()-tick[1]/1000<45:
   p,ts=tick
   t=dt.datetime.fromtimestamp(ts/1000,ist)
   start=(t-dt.timedelta(minutes=t.minute%5)).strftime('%Y-%m-%d %H:%M')
   if '09:15'<=start[11:]<'15:30' and start>=rows[-1][0]:
    stamp=t.strftime('%H:%M:%S')
    if start>rows[-1][0]:rows.append([start,p,p,p,p,None])
    else:
     a=rows[-1]
     a[2]=max(a[2],p);a[3]=min(a[3],p);a[4]=p
  intraday_cache[symbol]=(updated,rows)
  return aggregate(rows,minutes),stamp
