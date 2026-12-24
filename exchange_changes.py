import datetime as dt,json,time,csv,re
from research import cache,pull,base,today,report_data,zone
from feeds import save

def archive_current(kind):
 source=report_data(kind)
 date=source['data']['date'] if kind=='Ban' else str(dt.datetime.fromtimestamp(source['ts'],zone).date())
 data=source['data']['symbols'] if kind=='Ban' else source['data']
 if kind!='Ban' and not data:return
 name='watch_'+kind+'_'+date+'.json'
 path=cache/name
 if not path.exists() or json.loads(path.read_bytes())!=data:save(name,data)

def bans():
 for i in range(31):
  day=today()-dt.timedelta(days=i)
  name='watch_Ban_'+str(day)+'.json'
  if day.weekday()>4 or (cache/name).exists():continue
  time.sleep(1.5)
  try:
   raw=pull(base+day.strftime('archives/fo/sec_ban/fo_secban_%d%m%Y.csv')).decode('utf-8-sig').splitlines()
   if day.strftime('%d-%b-%Y').upper() not in raw[0].upper():continue
   items=[r[1].strip() for r in csv.reader(raw[1:]) if len(r)>1 and r[0].strip().isdigit()]
   if items or 'NIL' in str(raw).upper():save(name,items)
  except Exception as err:
   if getattr(getattr(err,'response',None),'status_code',None) in (403,429):break

def history(kind):
 if kind not in ('ASM','GSM','Ban'):raise ValueError()
 out=[];prior=None;dates=[]
 for file in sorted(cache.glob('watch_'+kind+'_????-??-??.json')):
  day=file.stem[-10:]
  rows=json.loads(file.read_bytes())
  current={(r,'') if kind=='Ban' else (r[0],str(r[2])) for r in rows}
  if prior!=None:
   for name,items in [('Added',current-prior),('Removed',prior-current)]:
    for s,code in sorted(items):out.append([day,dates[-1][0],s,code,name])
  dates.append([day,len(current)])
  prior=current
 return dict(events=out[::-1],dates=dates[::-1])

def run():
 while True:
  for k in ('Ban','ASM','GSM'):
   try:archive_current(k)
   except Exception:continue
  time.sleep(3600)

if __name__=='__main__':
 for kind in ('Ban','ASM','GSM'):
  try:archive_current(kind)
  except Exception:pass
 bans()
 print(len(history('Ban')['dates']))
