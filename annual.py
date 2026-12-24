"""Daily cache of fiscal-year metrics. No account data is used."""
import datetime as dt,json,math,time,threading,re,queue
from pathlib import Path
from urllib.parse import quote
import requests,concurrent.futures,csv
local=threading.local()
from feeds import cache
from research import report_data
folder=cache/'annual'
folder.mkdir(exist_ok=True)
fields=['OperatingRevenue','NetIncome','StockholdersEquity','EBIT','TotalAssets','CurrentLiabilities','TotalDebt']
def calculate(years):
 if not years:return None
 date=max(years)
 prev=next((d for d in sorted(years,reverse=True) if 350<=(dt.date.fromisoformat(date)-dt.date.fromisoformat(d)).days<=380),None)
 a,b=years[date],years.get(prev,{})
 def ratio(x,y,factor=100):return factor*x/y if x is not None and y is not None and y>0 else None
 def growth(k):
  n=ratio(a.get(k),b.get(k))
  return n-100 if n is not None else None
 def capital(y):
  if 'TotalAssets' in y and 'CurrentLiabilities' in y:return y['TotalAssets']-y['CurrentLiabilities']
 def mean(x,y):
  if x and y and min(x,y)>0:return (x+y)/2
 eq=a.get('StockholdersEquity')
 metrics=[ratio(a.get('NetIncome'),mean(eq,b.get('StockholdersEquity'))),ratio(a.get('EBIT'),mean(capital(a),capital(b))),ratio(a.get('TotalDebt'),eq,1),growth('OperatingRevenue'),growth('NetIncome')]
 return dict(date=date,prev=prev,metrics=metrics,current=a,previous=b)
def fetch(s):
 ticker=s+'.NS'
 url='https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/'+quote(ticker,safe='')
 end=int(time.time())
 if not hasattr(local,"client"):local.client=requests.Session()
 r=local.client.get(url,params=dict(symbol=ticker,type=','.join('annual'+k for k in fields),period1=end-5*366*86400,period2=end),headers={'User-Agent':'Mozilla/5.0'},timeout=16)
 r.raise_for_status()
 result=r.json()['timeseries']['result']
 years={}
 for item in result:
  if ticker not in item['meta']['symbol']:continue
  for k in fields:
   for obs in item.get('annual'+k,[]) or []:
    if not obs or obs.get('periodType')!='12M' or obs.get('currencyCode')!='INR':continue
    v=obs.get('reportedValue',{}).get('raw')
    if isinstance(v,(float,int)) and math.isfinite(v):years.setdefault(obs['asOfDate'],{})[k]=v
 return calculate(years)
priority=queue.Queue()
known=set()
companies={}
results={}
pending=set()
lock=threading.Lock()
message='Preparing annual statements'
def filename(s):return folder/('eq_'+quote(s,safe='&')+'.json')
def read():
 f=cache/'listed.csv'
 if not f.exists() or time.time()-f.stat().st_mtime>86400:
  from research import pull,base
  try:
   raw=pull(base+'content/equities/EQUITY_L.csv')
   if b'NAME OF COMPANY' in raw[:120] and raw.count(b'\n')>1000:f.write_bytes(raw)
  except Exception:
   if not f.exists():raise
 with f.open(encoding='utf-8-sig') as src:
  listed={r[0].strip():[r[1],r[2].strip()] for r in list(csv.reader(src))[1:] if len(r)>=3}
 primary='RELIANCE TCS SUZLON HDFCBANK INFY ITC SBIN MARUTI LT ICICIBANK BHARTIARTL SUNPHARMA TITAN WIPRO'.split()
 names=list(dict.fromkeys(primary+list(listed)))
 with lock:
  companies.clear();companies.update(listed)
  known.clear();known.update(listed)
 for s in names:
  if s not in known:continue
  file=filename(s)
  if file.exists():
   try:
    with lock:results[s]=json.loads(file.read_bytes())
    if time.time()-file.stat().st_mtime<86400:continue
   except ValueError:pass
  yield s
failures=set()
pause_until=0
def load_one(s):
 global pause_until
 f=filename(s)
 if f.exists() and time.time()-f.stat().st_mtime<86400:return
 try:
  data=fetch(s)
  with lock:
   temp=f.with_suffix('.tmp')
   temp.write_text(json.dumps(data,allow_nan=False));temp.replace(f)
   results[s]=data
   failures.discard(s)
 except requests.HTTPError as exc:
  if exc.response.status_code==429:pause_until=time.time()+300
  failures.add(s)
 except Exception:failures.add(s)
def update():
 global message
 with concurrent.futures.ThreadPoolExecutor(4) as pool:
  while True:
   try:
    todo=list(read())
    active={}
    while todo or active or not priority.empty():
     active={s:f for s,f in active.items() if not f.done()}
     if time.time()<pause_until:
      message='Provider rate limit · paused';time.sleep(5);continue
     message='Loading annual results'
     if len(active)>=4:time.sleep(.15);continue
     if not priority.empty():s=priority.get()
     elif todo:s=todo.pop(0)
     else:time.sleep(.1);continue
     pending.discard(s)
     if s not in active:active[s]=pool.submit(load_one,s)
     time.sleep(.25)
    message='Pass complete'
    for _ in range(300):
     if not priority.empty():break
     time.sleep(2)
   except Exception:
    message='Retrying annual data';time.sleep(30)
def snapshot(s):
 with lock:
  if s in known and s not in results and s not in pending and s not in failures:
   pending.add(s);priority.put(s)
  return json.dumps(dict(rows={k:[v['date'],*v['metrics']] for k,v in results.items() if v and k in known},detail=results.get(s),processed=len(known.intersection(results)),total=len(known),symbols=sorted(known),companies=companies,missing=sum(v is None for k,v in results.items() if k in known),failed=len(known & failures),complete=sum(bool(v) and None not in v['metrics'] for k,v in results.items() if k in known),status=message)).encode()
