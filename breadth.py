import csv,time,requests,datetime as dt,threading
from feeds import cache
from market import master
from functools import lru_cache
from urllib.parse import quote
import concurrent.futures

def extra(b):
 o,h,l,c,vol,prev,delivery=b[-1]
 past=b[-21:-1]
 avg=sum(x[6] for x in past)/20 if len(past)==20 and all(x[6]!=None for x in past) else None
 top=max(x[1] for x in b[-56:-1]) if len(b)>=56 else None
 upper=max(x[1] for x in b[-252:]) if len(b)>=252 else None
 lower=min(x[2] for x in b[-252:]) if len(b)>=252 else None
 return [round(avg,2) if avg!=None else None,top,upper,lower,h,l,round(100*(c/b[-253][3]-1),2) if len(b)>252 and b[-253][3] else None,round(100*(c/b[-127][3]-1),2) if len(b)>126 and b[-127][3] else None]

@lru_cache(maxsize=1)
def membership(day):
 out={}
 for index in ['500','50','bank']:
  name='ind_nifty'+index+'list.csv'
  f=cache/name
  if not f.exists() or time.time()-f.stat().st_mtime>86400:
   try:
    r=requests.get('https://www.niftyindices.com/IndexConstituent/'+name,headers={'User-Agent':'Mozilla/5.0'},timeout=10)
    if b'Industry' in r.content[:100]:f.write_bytes(r.content)
   except requests.RequestException:pass
  if f.exists():
   with f.open(encoding='utf-8-sig') as src:
    for x in csv.DictReader(src):
     out.setdefault(x['Symbol'],[x['Industry']]).append(index)
 return out

def directory():
 m=master()
 eq={x['symbol'][:-3] for x in m if x['exch_seg']=='NSE' and x['symbol'].endswith('-EQ')}
 fo=sorted({x['name'] for x in m if x['exch_seg']=='NFO' and x['instrumenttype']=='OPTSTK' and x['name'] in eq})
 return dict(members=membership(dt.date.today()),fo=fo)

@lru_cache(maxsize=40)
def cue(name,s,hour):
 try:
  r=requests.get('https://query1.finance.yahoo.com/v8/finance/chart/'+quote(s,safe=''),params={'range':'5d','interval':'1d'},headers={'User-Agent':'Mozilla/5.0'},timeout=8)
  d=r.json()['chart']['result'][0]
  prices=[(t,p) for t,p in zip(d['timestamp'],d['indicators']['quote'][0]['close']) if p]
  t,c=prices[-1]
  date=dt.datetime.fromtimestamp(t,dt.timezone.utc)+dt.timedelta(seconds=d['meta']['gmtoffset'])
  return [name,str(date.date()),round(c,2),round(100*(c/prices[-2][1]-1),2)]
 except Exception:return [name,None,None,None]

def global_markets():
 pairs=[('Nifty 50','^NSEI'),('India VIX','^INDIAVIX'),('S&P 500','^GSPC'),('Nasdaq','^IXIC'),('Nikkei','^N225'),('Hang Seng','^HSI'),('Brent','BZ=F'),('USD/INR','INR=X')]
 with concurrent.futures.ThreadPoolExecutor(4) as p:return list(p.map(lambda x:cue(*x,int(time.time()/1800)),pairs))

def pain(strikes):
 if not strikes or not sum(sum(x) for x in strikes.values()):return None
 return min(sorted(strikes),key=lambda s:sum(max(0,s-k)*a+max(0,k-s)*b for k,(a,b) in strikes.items()))
