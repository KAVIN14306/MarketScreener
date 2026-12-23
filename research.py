from feeds import cache,save
import datetime as dt,csv,io,zipfile,json,time,requests,threading,math,re
from functools import lru_cache
zone=dt.timezone(dt.timedelta(hours=5.5))
base='https://nsearchives.nseindia.com/'
guard=threading.Lock()
def today():return dt.datetime.now(zone).date()
def pull(url):
 r=requests.get(url,headers={'User-Agent':'Mozilla/5.0'},timeout=20)
 r.raise_for_status()
 return r.content
def read_report(k):
 if k in ('ASM','GSM'):
  raw=json.loads(pull('https://www.nseindia.com/api/report'+k))
  data=raw if k=='GSM' else raw['longterm']['data']+raw['shortterm']['data']
  return [[x['symbol'],x['companyName'],x['survCode'],x['survDesc'],x[k.lower()+'Time']] for x in data]
 for i in range(8):
  d=today()-dt.timedelta(days=i)
  if d.weekday()>4:continue
  try:
   if k=='Ban':
    raw=pull(base+d.strftime('archives/fo/sec_ban/fo_secban_%d%m%Y.csv')).decode('utf-8-sig').splitlines()
    if d.strftime('%d-%b-%Y').upper() not in raw[0].upper():continue
    symbols=[a[1].strip() for a in csv.reader(raw[1:]) if len(a)>1 and a[0].strip().isdigit()]
    if not symbols and 'NIL' not in str(raw).upper():continue
    return {'date':str(d),'symbols':symbols}
   raw=pull(base+d.strftime('content/equities/peDetail/PE_%d%m%y.csv')).decode('utf-8-sig')
   def number(v):
    try:
     n=float(v)
     return n if math.isfinite(n) and n>0 else None
    except ValueError:return None
   rows=[[r[0].strip(),number(r[1]),number(r[2])] for r in list(csv.reader(io.StringIO(raw)))[1:] if len(r)>=3]
   if len(rows)>100:return {'date':str(d),'rows':rows}
  except (requests.RequestException,ValueError,IndexError):continue
 raise ValueError()
def report_data(k):
 if k not in ('Ban','ASM','GSM','PE'):raise ValueError()
 f=cache/('nse_'+k+'.json')
 if not f.exists() or time.time()-f.stat().st_mtime>3600:
  try:
   data=read_report(k)
   with guard:save(f.name,dict(data=data,ts=time.time()))
  except Exception:
   if not f.exists():raise
 return json.loads(f.read_bytes())
@lru_cache(maxsize=24)
def daily(date):
 name=date.strftime('%Y%m%d')
 p=cache/name
 if not p.exists():
  try:raw=pull(base+'content/fo/BhavCopy_NSE_FO_0_0_0_'+name+'_F_0000.csv.zip')
  except requests.HTTPError as e:
   if e.response.status_code==404:return {}
   raise
  with zipfile.ZipFile(io.BytesIO(raw)) as z:
   if z.testzip():raise ValueError()
  with guard:p.write_bytes(raw)
 data={}
 with zipfile.ZipFile(p) as z:
  with io.TextIOWrapper(z.open(z.namelist()[0]),encoding='utf-8-sig') as f:
   for r in csv.DictReader(f):
    if r['OptnTp'] not in ('CE','PE') or r['TradDt']!=str(date) or float(r['TtlTradgVol'])<=0:continue
    try:
     k=(r['TckrSymb'],r['XpryDt'],float(r['StrkPric']),r['OptnTp'])
     data[k]=[float(r[v]) for v in ['OpnPric','ClsPric','SttlmPric','UndrlygPric','NewBrdLotQty','TtlTradgVol']]
    except ValueError:continue
 return data
def expired(symbol,expiry,days):
 end=dt.date.fromisoformat(expiry)
 if not re.fullmatch('[A-Z0-9&-]{1,25}',symbol) or not dt.date(2024,7,8)<=end<today() or not 2<=days<=15:raise ValueError()
 keys=[k for k in daily(end) if k[:2]==(symbol,expiry)]
 if not keys:return []
 contracts={k:[] for k in keys}
 for i in range(days-1,-1,-1):
  d=end-dt.timedelta(days=i)
  if d.weekday()>4:continue
  data=daily(d)
  for k in keys:
   if k in data:contracts[k].append([str(d),*data[k]])
 return [[k[2],k[3],contracts[k]] for k in sorted(keys) if len(contracts[k])>=2]
if __name__=='__main__':
 import concurrent.futures
 def check(k):
  d=report_data(k)['data']
  print(k,len(d) if isinstance(d,list) else (d['date'],len(d.get('rows',d.get('symbols')))),flush=True)
 with concurrent.futures.ThreadPoolExecutor(4) as pool:list(pool.map(check,['PE','ASM','GSM','Ban']))
 z=expired('NIFTY','2026-12-15',7)
 print(len(z),next(c for c in z if c[:2]==[25500,'CE']))
