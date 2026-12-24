"""Per-expiry, all-strike chain snapshots with individual quote timestamps."""
from intraday_oi import now,master,cache,save,angel
import datetime as dt,time,json,threading,re,math
from collections import defaultdict

def catalog(records,day):
 out=defaultdict(lambda:defaultdict(dict))
 dates={}
 for x in records:
  if x['exch_seg']!='NFO' or x['instrumenttype'] not in ('OPTIDX','OPTSTK') or 'NSETEST' in x['name']:continue
  side=x['symbol'][-2:]
  if side not in ('CE','PE'):continue
  e=x['expiry']
  if e not in dates:dates[e]=dt.datetime.strptime(e,'%d%b%Y').date().isoformat()
  if dates[e]>=str(day):out[x['name']][dates[e]][x['token']]=[float(x['strike'])/100,side]
 return out

def capture(s,e,chain):
 start=now()
 quotes={}
 ids=sorted(chain,key=lambda t:chain[t])
 for i in range(0,len(ids),50):
  if now().strftime('%H:%M')>'15:30':break
  time.sleep(1.65)
  d=angel.call('get_market_quote',mode='FULL',exchange='NFO',symboltoken=','.join(ids[i:i+50]))
  err=str(d.get('error','')).lower()
  if any(x in err for x in ('403','429','rate limit','too many')):raise BlockingIOError()
  for q in (d.get('data') or {}).get('fetched',[]):
   try:
    t=dt.datetime.strptime(q['exchFeedTime'],'%d-%b-%Y %H:%M:%S')
    if t.date()!=start.date() or not '09:15'<=str(t.time())[:5]<='15:30':continue
    v=int(q['opnInterest']);p=float(q['ltp'])
    if v>=0 and math.isfinite(p) and p>=0:quotes[str(q['symbolToken'])]=[v,p,str(t.time())]
   except (ValueError,KeyError,TypeError):continue
 rows=[[*chain[k],*quotes.get(k,[None]*3)] for k in ids]
 if quotes:save('strikeoi_'+s+'_'+e+'_'+start.strftime('%Y%m%d_%H%M%S.json'),dict(start=str(start)[:19],end=str(now())[:19],rows=rows))
 return len(quotes)

def sweep():
 book=catalog(master(),now().date())
 priority=['NIFTY','BANKNIFTY','FINNIFTY','MIDCPNIFTY','RELIANCE','HDFCBANK','SBIN','INFY']
 order=sorted(book,key=lambda s:priority.index(s) if s in priority else len(priority))
 for i,s in enumerate(order):
  if now().strftime('%H:%M')>'15:29':break
  e=min(book[s]);chain=book[s][e]
  n=capture(s,e,chain)
  if i<6 or i%20==0:print(s,e,n,len(chain),flush=True)

if __name__=='__main__':sweep()

from functools import lru_cache
from collections import deque
import csv,io,zipfile
from breadth import pain

pending=deque()
mutex=threading.Lock()
state={'current':None,'status':'Waiting'}
@lru_cache(maxsize=1)
def books(day):return catalog(master(),day)
def listed():
 book=books(now().date())
 return {s:sorted(data) for s,data in book.items()}

def enqueue(s,e):
 if e not in books(now().date()).get(s,{}):raise ValueError()
 with mutex:
  if (s,e) not in pending and state['current']!=[s,e]:
   if len(pending)>=12:raise ValueError()
   pending.append((s,e))
 return dict(state,queue=list(pending))

def last_seen():
 latest={}
 for f in cache.glob('strikeoi_*_????????_??????.json'):
  name,exp,day,stamp=f.stem.split('_')[1:]
  key=(name,exp)
  if key not in latest or latest[key].stem.split('_')[-2:]<[day,stamp]:latest[key]=f
 return latest

def rotation(book):
 latest=last_seen()
 def rank(pair):
  f=latest.get(pair)
  return (f.stem.split('_')[-2:] if f else [],pair[0])
 return sorted(((s,min(exps)) for s,exps in book.items() if exps),key=rank)

@lru_cache(maxsize=1024)
def counts(f):
 rows=json.loads(f.read_bytes())['rows']
 return sum(r[2] is not None for r in rows),len(rows)

def inventory(book):
 seen=last_seen();out=[]
 for s,e in rotation(book):
  f=seen.get((s,e))
  actual,total=counts(f) if f else (0,len(book[s][e]))
  out.append([s,e,f.stem.split('_')[-2] if f else None,actual,total,'No sample' if not f else 'Partial' if actual<total else 'Complete'])
 return out

def run():
 tasks=deque();session=None;due={}
 while True:
  t=now()
  if t.weekday()>4 or not '09:15'<=t.strftime('%H:%M')<'15:30':
   state.update(status='Outside collection hours',current=None)
   time.sleep(30);continue
  try:
   book=books(t.date())
   if session!=t.date():
    session=t.date();tasks.clear();due.clear()
   if not tasks:
    tasks.extend(rotation(book))
   with mutex:
    requested=bool(pending)
    if requested:s,e=pending.popleft()
    else:
     priority=next((x for x in ('NIFTY','BANKNIFTY') if x in book and time.time()>=due.get(x,0)),None)
     if priority:s,e=priority,min(book[priority])
     else:s,e=tasks.popleft()
   if e not in book.get(s,{}):continue
   if s in ('NIFTY','BANKNIFTY') and e==min(book[s]):
    if not requested and time.time()<due.get(s,0):continue
    due[s]=time.time()+300
   state.update(status='Collecting',current=[s,e])
   capture(s,e,book[s][e])
   state.update(status='Ready',current=None)
  except BlockingIOError:
   state.update(status='Broker unavailable · cooling down',current=None)
   time.sleep(600)
  except Exception:
   state.update(status='Quote unavailable',current=None)
   time.sleep(15)

@lru_cache(maxsize=5)
def settlement(file):
 out={}
 with zipfile.ZipFile(file) as z,z.open(z.namelist()[0]) as raw:
  for r in csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig')):
   if r['OptnTp'] not in ('CE','PE') or r['TradDt'].replace('-','')!=file.name:continue
   try:out[(r['TckrSymb'],r['XpryDt'],float(r['StrkPric']),r['OptnTp'])]=int(r['OpnIntrst'])
   except ValueError:continue
 return out

def prior(s,e,day):
 for f in sorted(cache.glob('20??????'),reverse=True):
  if not f.name.isdigit() or f.name>=day:continue
  try:
   data=settlement(f)
   if data:return f.name,{(k,t):v for (a,b,k,t),v in data.items() if (a,b)==(s,e)}
  except Exception:continue
 return None,{}

def calculate(rows,reference):
 strikes={};totals=[0,0];count=0
 for k,t,v,p,stamp in rows:
  old=reference.get((k,t))
  prev=old[0] if old else None
  diff=v-prev if v!=None and prev!=None and (not old[1] or stamp>old[1]) else None
  strikes.setdefault(k,[None,None])[int(t=='PE')]=[v,diff,p,stamp,prev]
  if v!=None:
   count+=1
   totals[int(t=='PE')]+=v
 full=count==len(rows) and count>0
 mp=pain({k:[x[0] if x else 0 for x in pair] for k,pair in strikes.items()}) if full else None
 return dict(rows=[[k,*(a or [None]*5),*(b or [None]*5)] for k,(a,b) in sorted(strikes.items())],calls=totals[0],puts=totals[1],received=count,total=len(rows),maxPain=mp,pcr=round(totals[1]/totals[0],3) if full and totals[0] else None)

def history(s,e,day='',sample='',base='close'):
 if not re.fullmatch('[A-Z0-9&-]{1,25}',s) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',e):raise ValueError()
 if base=='settlement':return closing_chain(s,e,day)
 files=sorted(cache.glob('strikeoi_'+s+'_'+e+'_????????_??????.json'))
 days=sorted({f.stem.split('_')[-2] for f in files},reverse=True)
 date=day or (days[0] if days else now().strftime('%Y%m%d'))
 files=[f for f in files if f.stem.split('_')[-2]==date]
 snapshots=[json.loads(f.read_bytes()) for f in files]
 times=[d['end'][11:] for d in snapshots]
 info=dict(days=days,times=times,date=date,state=dict(state),queue=list(pending),listed=len(books(now().date()).get(s,{}).get(e,{})))
 if not times:return info
 idx=times.index(sample) if sample else len(times)-1
 d=snapshots[idx];ref={};label=None
 if base=='close':
  label,values=prior(s,e,date)
  ref={key:(v,None) for key,v in values.items()}
 elif idx:
  previous=snapshots[0 if base=='first' else idx-1]
  label=previous['end']
  ref={(k,t):(v,stamp) for k,t,v,p,stamp in previous['rows']}
 return dict(info,**calculate(d['rows'],ref),start=d['start'],end=d['end'],baseline=label,trace=[[[k,t,v] for k,t,v,p,stamp in x['rows']] for x in snapshots[:idx+1]])

def menu():
 book=listed()
 coverage={}
 for f in sorted(cache.glob('strikeoi_*.json')):
  s,e,d,t=f.stem.split('_')[1:]
  if s not in book:book[s]=[]
  if e not in book[s]:book[s].append(e)
  coverage.setdefault(s,{})[e]=d
 inv=inventory(books(now().date()))
 days=close_days()
 summary=close_summary(inv,days[0]) if days else []
 return dict(book=book,coverage=coverage,inventory=inv,closing=summary,report=days[0] if days else None)

def close_days():
 return sorted([p.name for p in cache.glob('20??????') if p.name.isdigit() and p.is_file()],reverse=True)

@lru_cache(maxsize=2)
def closing_book(day):
 if not re.fullmatch(r'20[0-9]{6}',day):raise ValueError()
 book=defaultdict(list)
 with zipfile.ZipFile(cache/day) as z,z.open(z.namelist()[0]) as src:
  for r in csv.DictReader(io.TextIOWrapper(src,encoding='utf-8-sig')):
   if r['TradDt'].replace('-','')!=day or r['OptnTp'] not in ('CE','PE'):continue
   try:
    k=float(r['StrkPric']);oi=int(r['OpnIntrst'])
    px=float(r['ClsPric']) if r['ClsPric'] else None
    diff=int(r['ChngInOpnIntrst']) if r['ChngInOpnIntrst'] else None
   except ValueError:continue
   book[r['TckrSymb'],r['XpryDt']].append((k,r['OptnTp'],oi,px,diff))
 return book

def closing_chain(s,e,day):
 days=close_days()
 if not days:return dict(days=[],times=[])
 day=day or days[0]
 if day not in days:raise ValueError()
 entries=closing_book(day).get((s,e),[])
 info=dict(days=days,times=[],date=day,source='NSE close',listed=len(entries))
 if not entries:return info
 quotes=[[k,t,v,p,None] for k,t,v,p,d in entries]
 refs={(k,t):(v-d,None) for k,t,v,p,d in entries if d!=None}
 pairs=[]
 for f in sorted(cache.glob('breadthoi_'+day+'_??????.json')):
  record=json.loads(f.read_bytes())
  r=record['rows'].get(s)
  if r and r[4]==e and r[5]!=None and (r[6]!=None or r[7]!=None):
   pairs.append([record['end'][11:],r[5],r[6],r[7],r[8],r[9]])
 return dict(info,**calculate(quotes,refs),pairs=pairs)

def close_summary(inv,day):
 book=closing_book(day)
 result=[]
 for s,e,_,_,_,_ in inv:
  rows=book.get((s,e),[])
  call=sum(r[2] for r in rows if r[1]=='CE')
  put=sum(r[2] for r in rows if r[1]=='PE')
  result.append([len(rows),call if rows else None,put if rows else None,round(put/call,3) if call else None])
 return result
