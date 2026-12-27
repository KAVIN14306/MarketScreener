import datetime as dt, time, concurrent.futures
from research import cache,pull,base,today
from functools import lru_cache
def matches_day(raw,d):
 try:
  fields=raw.splitlines()[1].split(b',')
  return fields[2].strip().lower()==d.strftime('%d-%b-%Y').encode().lower()
 except IndexError:return False

@lru_cache(maxsize=1024)
def checked(f,stamp):
 with f.open('rb') as stream:
  return matches_day(stream.read(2048),dt.datetime.strptime(f.stem[-8:],'%d%m%Y').date())

def cash_files(root):
 for f in root.glob('sec_bhavdata_full_????????.csv'):
  if checked(f,f.stat().st_mtime_ns):yield f

def cash(d):
 name=d.strftime('sec_bhavdata_full_%d%m%Y.csv')
 f=cache/name
 if not f.exists():
  raw=pull(base+'products/content/'+name)
  if b'DELIV_PER' not in raw[:300] or not matches_day(raw[:2048],d):raise ValueError()
  tmp=f.with_suffix('.part')
  tmp.write_bytes(raw);tmp.replace(f)
 if not checked(f,f.stat().st_mtime_ns):raise ValueError()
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
