"""Background close-based scans. All results and alerts stay local."""
import json,re,math,time,threading,uuid,operator
from feeds import cache,save
lock=threading.RLock()
path=cache/'scheduled_scans.json'
jobs=json.loads(path.read_bytes()) if path.exists() else {}
wake=threading.Event()
fields=dict(price=1,change=2,delivery=3,volume=4,rv=5,week=6,month=7,quarter=8,rs=9,rsi=10,roe=-1,roce=-2,debt=-3,revenue=-4,profit=-5)
ops={'above':operator.gt,'>':operator.gt,'below':operator.lt,'<':operator.lt,'>=':operator.ge,'<=':operator.le,'=':operator.eq}

def compile_rule(text):
 if not isinstance(text,str) or len(text)>300:raise ValueError()
 tests=[]
 for term in re.split(r'\s+and\s+',text.strip().lower()):
  if term in ('breakout','breakdown','stage 2'):
   tests.append((13 if term=='stage 2' else 11,operator.eq,'Yes' if term=='stage 2' else term.title()))
   continue
  m=re.fullmatch(r'([a-z]+)\s*(above|below|>=|<=|>|<|=)\s*(-?\d+(?:\.\d+)?)',term)
  if not m or m[1] not in fields or not math.isfinite(float(m[3])):raise ValueError()
  tests.append((fields[m[1]],ops[m[2]],float(m[3])))
 return tests

def matches(row,annual,tests):
 for i,op,limit in tests:
  if i<0 and row[0] not in annual:return False
  x=row[i] if i>0 else annual[row[0]][-i]
  if x is None or not op(x,limit):return False
 return True

def record(j,data,annual,stamp):
 tests=compile_rule(j['rule'])
 if not data.get('rows'):raise ValueError()
 if any(i<0 for i,_,_ in tests) and not annual:raise ValueError()
 subset=set(j['symbols'])
 found={r[0] for r in data['rows'] if (not subset or r[0] in subset) and matches(r,annual,tests)}
 old=set(j.get('matches',[]))
 if 'matches' not in j or found!=old:
  j['events'].insert(0,dict(date=data['date'],ts=stamp,entered=sorted(found-old),exited=sorted(old-found)))
  del j['events'][25:]
 j.update(matches=sorted(found),date=data['date'],last=stamp,error=False)

def api(d=None):
 with lock:
  if d is not None:
   action=d['action']
   if action=='create':
    if len(jobs)>=12 or d['minutes'] not in (15,30,60,240):raise ValueError()
    compile_rule(d['rule'])
    symbols=d.get('symbols',[])
    if not isinstance(symbols,list) or len(symbols)>200 or any(not re.fullmatch('[A-Z0-9&-]{1,25}',s) for s in symbols):raise ValueError()
    jobs[uuid.uuid4().hex]=dict(rule=d['rule'],symbols=symbols,minutes=d['minutes'],active=True,due=0,events=[])
   else:
    j=jobs[d['id']]
    if action=='toggle':j.update(active=not j['active'],due=0)
    elif action=='remove':del jobs[d['id']]
    elif action=='now':j.update(active=True,due=0)
    else:raise ValueError()
   save(path.name,jobs)
   wake.set()
  return json.dumps(jobs).encode()

def cycle():
 from insights import report
 import annual
 with lock:due=[k for k,j in jobs.items() if j['active'] and j['due']<=time.time()]
 if not due:return
 try:
  data=report('equity')
  financials=json.loads(annual.snapshot(''))['rows']
 except Exception:data=financials={}
 with lock:
  for k in due:
   j=jobs.get(k)
   if not j or not j['active']:continue
   stamp=int(time.time())
   try:record(j,data,financials,stamp)
   except Exception:j['error']=True
   j['due']=stamp+j['minutes']*60
  save(path.name,jobs)

def run():
 while True:
  wake.clear()
  try:cycle()
  except Exception:print('Scheduled scan unavailable',flush=True)
  wake.wait(30)
