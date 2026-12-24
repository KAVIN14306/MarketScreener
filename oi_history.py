"""Daily exchange OI snapshots, including untraded options with outstanding OI."""
import csv,datetime as dt,io,json,re,time,zipfile,threading
from collections import defaultdict
from research import today,daily,cache
from feeds import save

lock=threading.Lock()

def aggregate(rows,day):
 out=defaultdict(lambda:defaultdict(lambda:[0,0,0,0]))
 for r in rows:
  if r['TradDt']!=str(day):raise ValueError()
  if r['OptnTp'] not in ('CE','PE'):continue
  side=int(r['OptnTp']=='PE')
  v=out[r['TckrSymb']][r['XpryDt']]
  v[side]+=int(r['OpnIntrst'])
  v[side+2]+=int(r['ChngInOpnIntrst'])
 if not out:raise ValueError()
 return out

def snapshot(day):
 name=day.strftime('oi_%Y%m%d.json')
 with lock:
  if (cache/name).exists():return
  f=cache/day.strftime('%Y%m%d')
  if not f.exists():daily(day)
  if not f.exists():return
  with zipfile.ZipFile(f) as z,z.open(z.namelist()[0]) as raw:
   data=aggregate(csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig')),day)
  save(name,data)

def update(days):
 for i in range(days):
  day=today()-dt.timedelta(days=i)
  if day.weekday()>4 and not (cache/day.strftime('%Y%m%d')).exists():continue
  if (cache/day.strftime('oi_%Y%m%d.json')).exists():continue
  try:snapshot(day)
  except Exception as e:
   print(day,type(e).__name__,flush=True)
   if getattr(getattr(e,'response',None),'status_code',0) in (403,429):break
  time.sleep(1)

def run():
 while True:
  update(45)
  time.sleep(3600)

def series(symbol,expiry=''):
 if not re.fullmatch('[A-Z0-9&-]{1,25}',symbol):raise ValueError()
 if expiry and expiry!='front':dt.date.fromisoformat(expiry)
 rows=[];dates=set();expiries=set()
 for f in sorted(cache.glob('oi_????????.json')):
  day=dt.datetime.strptime(f.stem[3:],'%Y%m%d').date()
  data=json.loads(f.read_bytes()).get(symbol,{})
  if not data:continue
  dates.add(day)
  expiries.update(data)
  key=min(data) if expiry=='front' else expiry
  if key and key not in data:continue
  c,p,dc,dp=data[key] if key else map(sum,zip(*data.values()))
  rows.append([str(day),key or 'All',c,p,dc,dp,round(p/c,3) if c else None])
 gaps=[]
 if dates:
  for i in range((max(dates)-min(dates)).days+1):
   d=min(dates)+dt.timedelta(days=i)
   if d.weekday()<5 and d not in dates:gaps.append(str(d))
 return dict(rows=rows,expiries=sorted(expiries),gaps=gaps)

if __name__=='__main__':
 update(45)
 print(len(series('NIFTY')['rows']))

intraday_lock=threading.Lock()
def intraday(symbol,expiry,date,strike,kind,frame):
 from feeds import angel
 day=dt.date.fromisoformat(date)
 if not dt.date(2024,7,8)<=day<=dt.date.fromisoformat(expiry)<today() or kind not in ('CE','PE') or frame not in ('1','5'):raise ValueError()
 with intraday_lock:
  f=cache/day.strftime('%Y%m%d')
  with zipfile.ZipFile(f) as z,z.open(z.namelist()[0]) as raw:
   token=next(r['FinInstrmId'] for r in csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig')) if r['TradDt']==date and r['TckrSymb']==symbol and r['XpryDt']==expiry and r['OptnTp']==kind and float(r['StrkPric'])==float(strike))
  if not token.isdigit():raise ValueError()
  name='contractoi_'+date+'_'+token+'_'+frame+'.json'
  if (cache/name).exists():return json.loads((cache/name).read_bytes())
  d=angel.call('get_oi_data',exchange='NFO',symboltoken=token,interval='ONE_MINUTE' if frame=='1' else 'FIVE_MINUTE',fromdate=date+' 09:15',todate=date+' 15:30')
  rows={}
  for x in d.get('data') or []:
   t=dt.datetime.fromisoformat(x['time'])
   if t.tzinfo:t=t.astimezone(dt.timezone(dt.timedelta(hours=5.5)))
   stamp=t.strftime('%H:%M')
   if t.date()!=day or not '09:15'<=stamp<'15:30':continue
   if stamp in rows or t.minute%int(frame) or int(x['oi'])<0:raise ValueError()
   rows[stamp]=int(x['oi'])
  if not rows:raise ValueError()
  result=sorted(rows.items())
  save(name,result)
  return result
