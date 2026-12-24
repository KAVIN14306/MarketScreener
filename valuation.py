from feeds import bhav,save,cache
import json,time,threading,datetime as dt
from research import today
lock=threading.Lock()
file=cache/'nifty_values.json'

def collect():
 with lock:
  records=json.loads(file.read_bytes()) if file.exists() else {}
  end='today'
  for i in range(30):
   d=bhav.call('get_index_history',indexName='Nifty 50',months=12,endDate=end)
   rows=d.get('data') or []
   if not rows:break
   if not i:print(rows[0],flush=True)
   for r in rows:
    if r.get('close') and r.get('date') and r['date']>='1999-01-01':
     records[r['date']]=[r['close'],r.get('pe'),r.get('pb'),r.get('dividend_yield',r.get('divYield'))]
   save(file.name,records)
   print(len(records),min(records),max(records),flush=True)
   nxt=d.get('next_end_date')
   if not nxt or nxt<'1999-01-01' or (i and nxt>=end):break
   end=nxt
   time.sleep(1.2)
def read():
 if not file.exists():return []
 data=json.loads(file.read_bytes())
 return [[k,*data[k]] for k in sorted(data)]
if __name__=='__main__':collect()
def run():
 while True:
  try:
   if not file.exists() or time.time()-file.stat().st_mtime>21600:collect()
  except Exception:pass
  time.sleep(3600)
