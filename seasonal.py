import zipfile,calendar,datetime as dt,time,json,csv,io,threading,statistics
from research import today,pull,base,cache
from feeds import save

def months(now):
 last=now.year*12+now.month-2
 for k in range(last,last-121,-1):
  yield dt.date(k//12,k%12+1,calendar.monthrange(k//12,k%12+1)[1])

def legacy(day,name):
 for n in range(8):
  d=day-dt.timedelta(days=n)
  if d.weekday()>4:continue
  code=d.strftime('%d%b%Y').upper()
  time.sleep(1.3)
  try:raw=pull(base+'content/historical/EQUITIES/'+code[-4:]+'/'+code[2:5]+'/cm'+code+'bhav.csv.zip')
  except Exception as e:
   if getattr(getattr(e,'response',None),'status_code',0)==404:continue
   raise
  rows={}
  with zipfile.ZipFile(io.BytesIO(raw)) as z,z.open(z.namelist()[0]) as src:
   for r in csv.DictReader(io.TextIOWrapper(src,encoding='utf-8-sig')):
    if r['SERIES'].strip() not in ('EQ','BE','BZ') or r['TIMESTAMP'].strip().upper()!=d.strftime('%d-%b-%Y').upper():continue
    if float(r['CLOSE'])>0:rows[r['SYMBOL'].strip()]=float(r['CLOSE'])
  if len(rows)>=100:
   if not (cache/name).exists():save(name,dict(date=str(d),rows=rows))
   return

def month_end(day):
 name=day.strftime('season_%Y%m.json')
 if (cache/name).exists():return
 if day.year<2021:return legacy(day,name)
 for n in range(8):
  d=day-dt.timedelta(days=n)
  if d.weekday()>4:continue
  f=cache/d.strftime('sec_bhavdata_full_%d%m%Y.csv')
  if f.exists():raw=f.read_bytes()
  else:
   time.sleep(1.2)
   try:raw=pull(base+'products/content/'+f.name)
   except Exception as e:
    if getattr(getattr(e,'response',None),'status_code',0)==404:continue
    raise
  rows={}
  for r in csv.reader(io.StringIO(raw.decode('utf-8-sig'))):
   if len(r)<10 or r[1].strip() not in ('EQ','BE','BZ'):continue
   if dt.datetime.strptime(r[2].strip(),'%d-%b-%Y').date()!=d:continue
   if float(r[8])>0:rows[r[0].strip()]=float(r[8])
  if len(rows)<100:continue
  save(name,dict(date=str(d),rows=rows))
  return

def load():
 for i,d in enumerate(months(today())):
  try:month_end(d)
  except Exception as e:
   print(d,type(e).__name__,flush=True)
   if getattr(getattr(e,'response',None),'status_code',0) in (403,429) or isinstance(e,ValueError):break
  if i%12==0:print(i,len(list(cache.glob('season_??????.json'))),flush=True)
if __name__=='__main__':load()

from functools import lru_cache
lock=threading.Lock()
def run():
 if any(cache.glob('season_??????.json')):time.sleep(1800)
 while True:
  try:load()
  except Exception:pass
  time.sleep(86400)

def summarize(obs):
 vals=[v for y,v in obs]
 return [len(vals),round(100*sum(v>0 for v in vals)/len(vals),1),round(statistics.mean(vals),2),round(statistics.median(vals),2),round(min(vals),2),round(max(vals),2),round(statistics.pstdev(vals),2)]

def calculate(data,years,month,symbol,cutoff):
 end=cutoff.year*12+cutoff.month
 grouped={}
 for k,right in sorted(data.items()):
  if not end-years*12<=k<end or k-1 not in data:continue
  m=(k-1)%12+1
  if month and m!=month:continue
  for s,p in right.items():
   if symbol and s!=symbol:continue
   first=data[k-1].get(s)
   if first and first>0 and p>0:
    grouped.setdefault((s,m),[]).append([(k-1)//12,100*(p/first-1)])
 return [[s,m,*summarize(obs),[[y,round(v,2)] for y,v in obs]] for (s,m),obs in grouped.items()]

@lru_cache(maxsize=1)
def read(files):
 result={}
 for f in files:
  d=json.loads(f.read_bytes())
  date=dt.date.fromisoformat(d['date'])
  result[date.year*12+date.month]=d['rows']
 return result

def report(symbol,years,month):
 if years not in (3,5,10) or month not in range(13) or (not symbol and not month):raise ValueError()
 with lock:
  files=tuple(sorted(cache.glob('season_??????.json'))[-121:])
  data=read(files)
  t=today()
  end=t.year*12+t.month
  missing=[str(d)[:7] for d in months(t) if end-years*12-1<=d.year*12+d.month and d.year*12+d.month not in data]
  return dict(rows=calculate(data,years,month,symbol,t),reports=len(files),missing=missing,asof=str(t))
