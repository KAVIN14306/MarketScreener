"""Intraday front futures and nearest strike pair snapshots."""
import datetime as dt,json,time,threading,math
from collections import defaultdict
from feeds import cache,save,angel
from market import master
from research import zone

def now():return dt.datetime.now(zone)

def universe(records,day):
 futures={};options=defaultdict(lambda:defaultdict(lambda:defaultdict(dict)))
 for r in records:
  if r['exch_seg']!='NFO' or r['instrumenttype'] not in ('FUTIDX','FUTSTK','OPTSTK','OPTIDX'):continue
  s=r['name']
  if 'NSETEST' in s:continue
  e=r['expiry']
  if e not in dates:dates[e]=dt.datetime.strptime(e,'%d%b%Y').date()
  date=dates[e]
  if not day<=date<=day+dt.timedelta(days=100):continue
  if r['instrumenttype'].startswith('FUT'):
   futures[s]=min(futures.get(s,(date,r['token'])),(date,r['token']))
  elif r['symbol'][-2:] in ('CE','PE'):
   options[s][date][float(r['strike'])/100][r['symbol'][-2:]]=r['token']
 return futures,options
dates={}

def read_quotes(ids,day):
 result={}
 for i in range(0,len(ids),50):
  time.sleep(1.6)
  try:
   d=angel.call('get_market_quote',mode='FULL',exchange='NFO',symboltoken=','.join(ids[i:i+50]))
   error=str(d.get('error','')).lower()
   if any(x in error for x in ('429','rate limit','403')):break
   for q in (d.get('data') or {}).get('fetched',[]):
    try:
     t=dt.datetime.strptime(q['exchFeedTime'],'%d-%b-%Y %H:%M:%S')
     if t.date()!=day or not '09:15'<=str(t.time())[:5]<='15:30':continue
     p=float(q['ltp']);v=int(q['opnInterest'])
     if math.isfinite(p) and p>0 and v>=0:result[str(q['symbolToken'])]=[p,v,str(t.time())]
    except (ValueError,KeyError,TypeError):continue
  except Exception:continue
 return result

def collect():
 start=now();day=start.date()
 fut,opt=universe(master(),day)
 quotes=read_quotes([t for e,t in fut.values()],day)
 rows={};pairs={}
 for s,(expiry,t) in fut.items():
  if t not in quotes:continue
  p,v,stamp=quotes[t]
  rows[s]=[str(expiry),p,v,stamp,None,None,None,None,None,None]
  if not opt[s]:continue
  exp=min(opt[s]);strikes=opt[s][exp]
  k=min((k for k,a in strikes.items() if len(a)==2),key=lambda k:abs(k-p),default=None)
  if k is None:continue
  rows[s][4:6]=[str(exp),k]
  pairs[s]=[strikes[k]['CE'],strikes[k]['PE']]
 q=read_quotes([t for pair in pairs.values() for t in pair],day)
 for s,(c,p) in pairs.items():
  for i,t in enumerate((c,p)):
   if t in q:rows[s][6+i]=q[t][1];rows[s][8+i]=q[t][2]
 if rows:
  save(start.strftime('breadthoi_%Y%m%d_%H%M%S.json'),dict(start=str(start)[:19],end=str(now())[:19],total=len(fut),rows=rows))
 print('OI',len(fut),len(rows),sum(r[6]!=None and r[7]!=None for r in rows.values()),flush=True)

def run():
 while True:
  t=now()
  if t.weekday()<5 and '09:15'<=t.strftime('%H:%M')<='15:30':
   try:collect()
   except Exception:print('Intraday OI unavailable',flush=True)
  time.sleep(300)

if __name__=='__main__':collect()

def buildup(dp,dv):
 if not dp or not dv:return 'Flat'
 if dv>0:return 'Long build' if dp>0 else 'Short build'
 return 'Short covering' if dp>0 else 'Long unwind'

def compare(current,prior):
 rows=[]
 for s,r in current['rows'].items():
  prev=prior.get(s)
  p=v=c=put=None
  if prev and prev[0]==r[0] and r[3]>prev[3]:
   p=round(r[1]-prev[1],4);v=r[2]-prev[2]
  if prev and prev[4:6]==r[4:6]:
   def delta(i):
    if r[i]!=None and prev[i]!=None and r[i+2]>prev[i+2]:return r[i]-prev[i]
   c=delta(6);put=delta(7)
  rows.append([s,*r,p,v,c,put,buildup(p,v) if p!=None else 'No baseline'])
 return rows

def history(date='',symbol='',base='previous'):
 files=sorted(cache.glob('breadthoi_????????_??????.json'))
 days=sorted({f.stem.split('_')[1] for f in files},reverse=True)
 if not days:return dict(days=[],rows=[])
 key=date.replace('-','') or days[0]
 selected=[f for f in files if f.stem.split('_')[1]==key]
 if not selected:raise ValueError()
 if not symbol and len(selected)>1:selected=[selected[0 if base=='open' else -2],selected[-1]]
 snapshots=[json.loads(f.read_bytes()) for f in selected]
 latest=snapshots[-1]
 previous=snapshots[0] if len(snapshots)>1 else None
 rows=compare(latest,previous['rows'] if previous else {})
 trace=[[x['end'][11:],*x['rows'][symbol]] for x in snapshots if symbol in x['rows']]
 return dict(days=days,date=key,rows=rows,start=latest['start'],end=latest['end'],total=latest['total'],baseline=previous and previous['end'],trace=trace)
