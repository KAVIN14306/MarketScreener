import datetime as dt, time, concurrent.futures
from research import cache,pull,base,today
def cash(d):
 name=d.strftime('sec_bhavdata_full_%d%m%Y.csv')
 f=cache/name
 if not f.exists():
  raw=pull(base+'products/content/'+name)
  if b'DELIV_PER' not in raw[:300]:raise ValueError()
  tmp=f.with_suffix('.part')
  tmp.write_bytes(raw);tmp.replace(f)
 return f
def collect(d):
 try:
  cash(d)
 except Exception as e:
  if getattr(getattr(e,'response',None),'status_code',None)==429:time.sleep(180)
 time.sleep(.9)
if __name__=='__main__':
 with concurrent.futures.ThreadPoolExecutor(3) as pool:
  list(pool.map(collect,[today()-dt.timedelta(days=i) for i in range(1,405) if (today()-dt.timedelta(days=i)).weekday()<5]))
 print(len(list(cache.glob('sec_bhavdata_full*'))))
