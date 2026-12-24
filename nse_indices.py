"""NSE daily index browser with provider-supplied OHLC only."""
import json,time,threading,math
from feeds import cache,bhav,save
guard=threading.Lock()
def snapshot():
 f=cache/'orbit_index_catalog.json'
 with guard:
  if not f.exists() or time.time()-f.stat().st_mtime>3600:
   try:
    d=bhav.call('get_index_snapshot',date='today',filter='')
    if not d.get('indices'):raise ValueError()
    save(f.name,dict(date=d['date'],rows=[[x['indexName'],*[x.get(k) for k in ['close','pctChange','pe','pb','divYield','turnoverCr']]] for x in d['indices']]))
   except Exception:
    if not f.exists():raise
  return json.loads(f.read_bytes())

def candles(data):
 rows={}
 for x in data:
  a=[x.get(k) for k in ('open','high','low','close')]
  if not all(isinstance(n,(int,float)) and math.isfinite(n) and n>0 for n in a):continue
  if a[1]<max(a[0],a[3]) or a[2]>min(a[0],a[3]):continue
  rows[x['date']]=[x['date'],*a,x.get('volume')]
 return sorted(rows.values())

def chart(symbol):
 index={r[0].upper():r[0] for r in snapshot()['rows']}.get(symbol.upper())
 if not index:raise ValueError()
 import hashlib
 f=cache/('nsechart_'+hashlib.sha256(index.encode()).hexdigest()[:20]+'.json')
 with guard:
  if not f.exists() or time.time()-f.stat().st_mtime>3600:
   try:
    end='today';data=[]
    for _ in range(3):
     d=bhav.call('get_index_history',indexName=index,months=12,endDate=end)
     if not d.get('data'):break
     data+=d['data']
     nxt=d.get('next_end_date')
     if not nxt or nxt>=end:break
     end=nxt
    rows=candles(data)
    if len(rows)<2:raise ValueError()
    save(f.name,rows)
   except Exception:
    if not f.exists():raise
  return json.loads(f.read_bytes())
if __name__=='__main__':
 print(len(snapshot()['rows']),flush=True)
 print(len(chart('NIFTY IT')),flush=True)
