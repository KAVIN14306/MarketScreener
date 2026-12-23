"""Daily cache of fiscal-year metrics. No account data is used."""
import datetime as dt,json,math,time,threading,re,queue
from pathlib import Path
from urllib.parse import quote
import requests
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
 r=requests.get(url,params=dict(symbol=ticker,type=','.join('annual'+k for k in fields),period1=end-5*366*86400,period2=end),headers={'User-Agent':'Mozilla/5.0'},timeout=16)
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
results={}
pending=set()
lock=threading.Lock()
message='Preparing annual statements'
def filename(s):return folder/('eq_'+s+'.json')
def read():
 pe=report_data('PE')['data']['rows']
 primary='RELIANCE TCS SUZLON HDFCBANK INFY ITC SBIN MARUTI LT ICICIBANK BHARTIARTL SUNPHARMA TITAN WIPRO'.split()
 names=list(dict.fromkeys(primary+[x[0] for x in pe]))
 known.update(s for s in names if re.fullmatch('[A-Z0-9&-]{1,25}',s))
 for s in names:
  if s not in known:continue
  file=filename(s)
  if file.exists():
   try:
    with lock:results[s]=json.loads(file.read_bytes())
    if time.time()-file.stat().st_mtime<86400:continue
   except ValueError:pass
  yield s
def update():
 global message
 while True:
  try:
   todo=list(read())
   while todo or not priority.empty():
    s=priority.get() if not priority.empty() else todo.pop(0)
    pending.discard(s)
    file=filename(s)
    if file.exists() and time.time()-file.stat().st_mtime<86400:continue
    try:
     data=fetch(s)
     tmp=file.with_suffix('.tmp')
     tmp.write_text(json.dumps(data));tmp.replace(file)
     with lock:results[s]=data
     message='Loading annual results'
    except requests.HTTPError as exc:
     if exc.response.status_code==429:
      message='Provider rate limit · waiting five minutes';todo.insert(0,s);time.sleep(300)
    except Exception:pass
    time.sleep(.65)
   message='Cached annual results'
   for _ in range(1800):
    if not priority.empty():break
    time.sleep(2)
  except Exception:
   message='Retrying annual data';time.sleep(60)
def snapshot(s):
 with lock:
  if s in known and s not in results and s not in pending:
   pending.add(s);priority.put(s)
  return json.dumps(dict(rows={k:[v['date'],*v['metrics']] for k,v in results.items() if v},detail=results.get(s),processed=len(results),total=len(known),status=message)).encode()
if __name__=='__main__':
 for s in ('RELIANCE','TCS','HDFCBANK','SUZLON'):
  d=fetch(s);print(s,d['date'],d['metrics'],flush=True)
  filename(s).write_text(json.dumps(d))
