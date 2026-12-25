"""Paced one-session download. Only exchange-mapped option tokens."""
import datetime as dt,json,zipfile,csv,io,time,os
from collections import defaultdict
from functools import lru_cache
from feeds import cache,save,angel
from research import zone

@lru_cache(maxsize=2)
def tokens(day):
 d=dt.datetime.strptime(day,'%Y%m%d').date()
 out={}
 with zipfile.ZipFile(cache/day) as z,z.open(z.namelist()[0]) as raw:
  for r in csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig')):
   if r['TradDt']!=str(d) or r['OptnTp'] not in ('CE','PE') or not r['FinInstrmId'].isdigit():continue
   out[r['TckrSymb'],r['XpryDt'],float(r['StrkPric']),r['OptnTp']]=r['FinInstrmId']
 return out

def normalize(day,items):
 data={}
 for r in items:
  t=dt.datetime.fromisoformat(r['time'])
  if t.tzinfo:t=t.astimezone(zone)
  key=t.strftime('%H:%M')
  if t.strftime('%Y%m%d')!=day or not '09:15'<=key<'15:30':continue
  v=int(r['oi'])
  if t.minute%5 or v<0 or (key in data and data[key]!=v):raise ValueError()
  data[key]=v
 return sorted(data.items())

def series(day,s,e,k):
 result={}
 for side in ('CE','PE'):
  token=tokens(day).get((s,e,float(k),side))
  if not token:continue
  file=cache/('oi5_'+day+'_'+token+'.json')
  if file.exists():result[side]=json.loads(file.read_bytes())
 return result

def jobs(day,targets):
 mapped=tokens(day)
 grouped=defaultdict(list)
 refs={}
 for f in sorted(cache.glob('breadthoi_'+day+'_*.json')):
  for s,r in json.loads(f.read_bytes())['rows'].items():
   if r[5]:refs[s]=r[5]
 for (s,e,k,t),token in mapped.items():
  if targets.get(s)==e:grouped[s].append((abs(k-refs.get(s,k)),k,t,token))
 todo=[]
 for s,options in grouped.items():
  for i,(_,k,t,token) in enumerate(sorted(options)):todo.append((i,s,k,t,token))
 return sorted(todo)

def run(day,targets):
 manifest=cache/('oi5plan_'+day+'.json')
 if manifest.exists():
  plan=json.loads(manifest.read_bytes())
  targets,todo=plan['targets'],plan['todo']
 else:
  todo=jobs(day,targets)
  save(manifest.name,dict(targets=targets,todo=todo))
 date=dt.datetime.strptime(day,'%Y%m%d').date().isoformat()
 name='oi5status_'+day+'.json'
 covered=set();count=0;bars=0
 def status(reason):
  save(name,dict(status=reason,day=day,total=len(todo),checked=i,saved=count,bars=bars,symbols=sorted(covered),target=len(targets),updated=str(dt.datetime.now(zone))[:19]))
 i=0
 checkpoint=cache/name
 if checkpoint.exists():
  old=json.loads(checkpoint.read_bytes())
  if old['total']!=len(todo):raise RuntimeError('Contract list changed')
  i=min(len(todo),max(0,old['checked']-1))
  for _,sym,_,_,tok in todo[:i]:
   file=cache/('oi5_'+day+'_'+tok+'.json')
   if file.exists():
    prior=json.loads(file.read_bytes())
    if prior:covered.add(sym);count+=1;bars+=len(prior)
 status('Running')
 for i,(_,s,k,t,token) in enumerate(todo[i:],i+1):
  if (cache/('oi5stop_'+day)).exists():status('Stopped');return
  f='oi5_'+day+'_'+token+'.json'
  try:
   if (cache/f).exists():rows=json.loads((cache/f).read_bytes())
   else:
    time.sleep(2.5)
    d=angel.call('get_oi_data',exchange='NFO',symboltoken=token,interval='FIVE_MINUTE',fromdate=date+' 09:15',todate=date+' 15:30')
    error=str(d.get('error','')).lower()
    if any(code in error for code in ('429','rate limit','too many','403','unauthoriz','invalid token')):
     status('Broker limit or authorization required');return
    rows=normalize(day,d.get('data') or [])
    if rows:save(f,rows)
   if rows:covered.add(s);count+=1;bars+=len(rows)
  except (ValueError,TypeError,KeyError):pass
  except Exception:status('Interrupted');raise
  status('Running')
 status('Finished')

if __name__=='__main__':
 import sys
 day=sys.argv[1]
 if not (len(day)==8 and day.isdigit()):raise ValueError()
 if os.name=='nt':
  import msvcrt
  handle=(cache/('download_'+day+'.lock')).open('a+b')
  handle.seek(0)
  try:msvcrt.locking(handle.fileno(),msvcrt.LK_NBLCK,1)
  except OSError:sys.exit(0)
 manifest=cache/('oi5plan_'+day+'.json')
 if manifest.exists():targets=json.loads(manifest.read_bytes())['targets']
 else:
  with open(cache/'oi_reconciliation.csv') as f:
   targets={r['Symbol']:r['Expiry'] for r in csv.DictReader(f) if r['Report date']==day and r['Intraday status']=='No sample'}
 if targets:run(day,targets)
def progress():
 f=max(cache.glob('oi5status_????????.json'),default=None)
 if not f:return {}
 d=json.loads(f.read_bytes())
 if (cache/'oi_reconciliation.csv').exists() or (cache/('oi5plan_'+d['day']+'.json')).exists():
  rows=coverage(d['day'])
  d['coverage']=rows
  d['symbols']=[x[0] for x in rows if x[3]]
  d['saved']=sum(x[3] for x in rows)
  d['bars']=sum(x[4] for x in rows)
 if d['status']=='Running' and time.time()-f.stat().st_mtime>180:d['status']='No recent update'
 return d

def stop(day):
 if not isinstance(day,str) or not day.isdigit() or len(day)!=8:raise ValueError()
 (cache/('oi5stop_'+day)).touch()
 return dict(status='Stop requested')
def coverage(day):
 mapped=tokens(day)
 manifest=cache/('oi5plan_'+day+'.json')
 if manifest.exists():targets=json.loads(manifest.read_bytes())['targets']
 else:
  with (cache/'oi_reconciliation.csv').open() as f:
   targets={r['Symbol']:r['Expiry'] for r in csv.DictReader(f) if r['Report date']==day and r['Intraday status']=='No sample'}
 counts={s:[s,e,0,0,0,0,0] for s,e in targets.items()}
 present={f.stem.split('_')[-1]:f for f in cache.glob('oi5_'+day+'_*.json')}
 for (s,e,k,t),token in mapped.items():
  if targets.get(s)!=e:continue
  row=counts[s];row[2]+=1
  if token in present:
   n=sample_count(present[token])
   if n:
    row[3]+=1;row[4]+=n;row[5]+=int(n==75);row[6]+=int(t=='CE')
 return sorted(counts.values())

@lru_cache(maxsize=8000)
def sample_count(path):
 return len(json.loads(path.read_bytes()))
