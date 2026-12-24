"""Read-only NSE auction snapshots and locally retained public issues."""
import datetime as dt,json,time,threading,requests,math
from feeds import cache,save
locks={k:threading.Lock() for k in ('auction','issues','upcoming')}
urls={'auction':'market-data-pre-open?key=ALL','issues':'ipo-current-issue','upcoming':'all-upcoming-issues'}
zone=dt.timezone(dt.timedelta(hours=5.5))

def number(x):
 try:
  n=float(str(x).replace(',',''))
  if math.isfinite(n):return n
 except ValueError:pass

def auction(d):
 rows=[]
 for item in d['data']:
  m=item['metadata']
  a=item.get('detail',{}).get('preOpenMarket') or {}
  prev=number(m.get('previousClose'))
  price=number(a.get('finalPrice')) or number(a.get('IEP')) or number(m.get('iep'))
  buy,sell=[number(a.get(k)) for k in ('totalBuyQuantity','totalSellQuantity')]
  imbalance=round(100*(buy-sell)/(buy+sell),2) if buy!=None and sell!=None and buy+sell>0 else None
  gap=round(100*(price/prev-1),2) if prev and price and price>0 else None
  rows.append([m['symbol'],m.get('series'),prev,price,gap,number(m.get('finalQuantity')),number(m.get('totalTurnover')),buy,sell,imbalance,a.get('lastUpdateTime')])
 return dict(rows=rows,asof=d.get('timestamp'))

def issues(items,old,upcoming=False):
 if isinstance(items,dict) and upcoming:
  items=[r for k,v in items.items() if 'ipo' in k.lower() and isinstance(v,list) for r in v]
 if not isinstance(items,list):raise ValueError()
 rows={} if upcoming else {(r[1],r[3]):r for r in old}
 for x in items:
  name=x.get('companyName') or x.get('company')
  if not name or not x.get('issueStartDate'):continue
  rows[name,x['issueStartDate']]=[x.get('symbol'),name,x.get('series') or x.get('segment'),x['issueStartDate'],x.get('issueEndDate'),x.get('issuePrice'),number(x.get('issueSize')),number(x.get('noOfTime')),number(x.get('noOfTotalMeantcons')),x.get('status') or 'Upcoming',x.get('issueType')]
 return dict(rows=list(rows.values()))

def pulse(k):
 with locks[k]:
  name='pulse_'+k+'.json'
  f=cache/name
  saved=json.loads(f.read_bytes()) if f.exists() else {}
  t=dt.datetime.now(zone)
  ttl=45 if k=='auction' and t.hour==9 and t.minute<16 else 600
  if time.time()-saved.get('timestamp',0)<ttl:return saved
  try:
   res=requests.get('https://www.nseindia.com/api/'+urls[k],headers={'User-Agent':'Mozilla/5.0'},timeout=15)
   res.raise_for_status()
   raw=res.json()
   data=auction(raw) if k=='auction' else issues(raw,saved.get('rows',[]),k=='upcoming')
   if k=='auction' and not data['rows']:raise ValueError()
   data['timestamp']=time.time()
   save(name,data)
   return data
  except Exception:
   if saved:return dict(saved,stale=True)
   raise
