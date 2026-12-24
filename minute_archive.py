"""Incremental one-minute history. Never interpolate missing trades."""
import csv,datetime as dt,io,json,math,threading,time,zipfile,re
from feeds import cache,save,angel
from research import daily,today

guard=threading.Lock()
job={}
cancel=threading.Event()
def contracts(day):
 daily(day)
 with zipfile.ZipFile(cache/day.strftime('%Y%m%d')) as z,z.open(z.namelist()[0]) as raw:
  for r in csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig')):
   if r['TradDt']==str(day) and r['OptnTp'] in ('CE','PE') and float(r['TtlTradgVol'])>0:yield r

def validate(rows,r):
 stamps=set()
 for row in rows:
  ts,o,h,l,c,v=row
  if ts in stamps or ts[:10]!=r['TradDt'] or not '09:15'<=ts[11:]<'15:30':raise ValueError()
  dt.datetime.strptime(ts,'%Y-%m-%d %H:%M')
  if not all(math.isfinite(x) for x in (o,h,l,c,v)) or not 0<l<=min(o,c)<=max(o,c)<=h or v<0:raise ValueError()
  if h>float(r['HghPric'])+.011 or l<float(r['LwPric'])-.011:raise ValueError()
  stamps.add(ts)
 if not rows or len(rows)>375:raise ValueError()
 return sorted(rows)

def fetch(r,batch=None,offline=False):
 token=r['FinInstrmId'];day=r['TradDt']
 if not token.isdigit():raise ValueError()
 name='minute_'+day.replace('-','')+'_'+token+'.json'
 f=cache/name
 identity=dict(symbol=r['TckrSymb'],expiry=r['XpryDt'],strike=float(r['StrkPric']),type=r['OptnTp'],lot=int(float(r['NewBrdLotQty'])))
 prior=[]
 if f.exists():
  try:
   old=json.loads(f.read_bytes())
   if all(old.get(k)==v for k,v in identity.items()):
    prior=validate(old['rows'],r)
    if len(prior)==375 or batch is None or offline:return dict(identity,rows=prior)
  except (ValueError,KeyError,TypeError):pass
 if offline:return dict(error='Missing')
 key=(token,identity['symbol'],identity['expiry'],identity['strike'],identity['type'])
 result=(batch or {}).get(key,{}).get(day)
 if result is None:
  until=day
  since=day
  if batch is not None:
   until=min(batch['end'],str(dt.date.fromisoformat(day)+dt.timedelta(days=6)))
   since=max(batch['start'],str(dt.date.fromisoformat(until)-dt.timedelta(days=6)))
   if cancel.wait(1.6):raise InterruptedError()
  result=angel.call('get_candle_data',exchange='NFO',symboltoken=token,interval='ONE_MINUTE',fromdate=since+' 09:15',todate=until+' 15:30')
  if batch is not None and result.get('data'):
   grouped={}
   for x in result['data']:grouped.setdefault(x[0][:10],{'data':[]})['data'].append(x)
   if len(batch)>150:batch.pop(next(k for k in batch if isinstance(k,tuple)))
   batch[key]=grouped
  if batch is not None:
   # One broker call per weekly group, even for sparse or unavailable sessions.
   for i in range((dt.date.fromisoformat(until)-dt.date.fromisoformat(since)).days+1):
    date=str(dt.date.fromisoformat(since)+dt.timedelta(days=i))
    batch.setdefault(key,{}).setdefault(date,{'data':[],'error':result.get('error')})
 if any(x in str(result.get('error','')).lower() for x in ('429','rate limit','too many')):raise BlockingIOError()
 if prior and (result.get('error') or not result.get('data')):return dict(identity,rows=prior)
 if result.get('error'):return dict(error='Broker request failed. No data saved.')
 rows=[[x[0][:16].replace('T',' '),*x[1:6]] for x in result.get('data') or [] if x[0][:10]==day and '09:15'<=x[0][11:16]<'15:30']
 if not rows and prior:return dict(identity,rows=prior)
 if not rows:return dict(error='No one-minute broker history. Import a matching CSV below.')
 rows=validate(rows,r)
 if prior:
  merged={x[0]:x for x in prior}
  for x in rows:merged.setdefault(x[0],x)
  rows=list(merged.values())
 data=dict(identity,rows=validate(rows,r))
 with guard:save(name,data)
 return data

def retrieve(s,e,k,t,date):
 day=dt.date.fromisoformat(date)
 if not dt.date(2024,7,8)<=day<today() or date>e:raise ValueError()
 return fetch(next(x for x in contracts(day) if x['TckrSymb']==s and x['XpryDt']==e and x['OptnTp']==t and float(x['StrkPric'])==float(k)))

def write_report():
 for delay in (.1,.2,.4,.8,1.6):
  try:
   with guard:save('minute_job.json',job)
   job.pop('reportWarning',None)
   return
  except PermissionError:time.sleep(delay)
 job['reportWarning']='File busy. Progress retained in memory.'

def collect(s,e,start,end,low,high,kind):
 try:
  for delta in range(0,(end-start).days+1,7):
   if cancel.is_set():break
   last=end-dt.timedelta(days=delta)
   first=max(start,last-dt.timedelta(days=6))
   groups={}
   for i in range((last-first).days+1):
    day=last-dt.timedelta(days=i)
    if cancel.is_set():break
    job['day']=str(day)
    try:
     for r in contracts(day):
      if r['TckrSymb']==s and r['XpryDt']==e and low<=float(r['StrkPric'])<=high and kind in ('Both',r['OptnTp']):
       groups.setdefault((r['FinInstrmId'],r['StrkPric'],r['OptnTp']),[]).append(r)
    except Exception:job['unavailable'].append(str(day))
   job['expected']=job.get('expected',0)+sum(map(len,groups.values()))
   done={tuple(row[:3]) for row in job['results']}
   for group in sorted(groups.values(),key=lambda g:-sum(float(r['TtlTradgVol']) for r in g)):
    if cancel.is_set():break
    batch={'start':str(first),'end':str(last)}
    for r in group:
     label=[r['TradDt'],r['StrkPric'],r['OptnTp']]
     if tuple(label) in done:continue
     try:
      data=fetch(r,batch)
      count=len(data.get('rows',[]))
      label.extend([count,data.get('error','Recorded')])
     except InterruptedError:break
     except BlockingIOError:
      job['status']='Rate limited';return
     except Exception:label.extend([0,'Unverified or unavailable'])
     job['results'].append(label)
    write_report()
  job['status']='Stopped' if cancel.is_set() else 'Finished'
 finally:
  if job['status']=='Running':job['status']='Interrupted'
  write_report()

def start(d):
 s=d['symbol'];expiry=d['expiry'];e=dt.date.fromisoformat(expiry)
 a=dt.date.fromisoformat(d['start']);b=dt.date.fromisoformat(d['end'])
 lo=float(d.get('low') or 0);hi=float(d.get('high') or 1e10)
 if not re.fullmatch('[A-Z0-9&-]{1,25}',s) or not dt.date(2024,7,8)<=a<=b<=e<today() or not 0<=lo<=hi or d['kind'] not in ('Both','CE','PE'):raise ValueError()
 with guard:
  if job.get('status')=='Running':raise ValueError()
  previous=[]
  d=dict(d)
  if d.pop('resume',False):
   old=json.loads((cache/'minute_job.json').read_bytes())
   if old['selection']!=d:raise ValueError()
   previous=old['results']
  cancel.clear()
  job.clear();job.update(selection=dict(d),status='Running',symbol=s,expiry=expiry,results=previous,unavailable=[])
  threading.Thread(target=collect,args=(s,expiry,a,b,lo,hi,d['kind']),daemon=True).start()

def status():
 with guard:
  if not job and (cache/'minute_job.json').exists():
   job.update(json.loads((cache/'minute_job.json').read_bytes()))
   if job.get('status')=='Running':job['status']='Interrupted'
  return json.dumps(job).encode()

if __name__=='__main__':
 job.update(status='Running',symbol='NIFTY',expiry='2026-12-22',results=[],unavailable=[])
 collect('NIFTY','2026-12-22',dt.date(2026,12,21),dt.date(2026,12,22),25400,25600,'Both')
 print(job['status'],[x[3] for x in job['results']])

def entry_quotes(symbol, expiry, date, clock):
    """Only cached closes at the specified minute, never a later price."""
    day = dt.date.fromisoformat(date)
    dt.datetime.strptime(clock, '%H:%M')
    if not (dt.date(2024, 7, 8) <= day < today() and date <= expiry):
        raise ValueError()
    quotes = []
    for r in contracts(day):
        if r['TckrSymb'] != symbol or r['XpryDt'] != expiry:
            continue
        token = r['FinInstrmId']
        path = cache / ('minute_' + date.replace('-', '') + '_' + token + '.json')
        if not token.isdigit() or not path.exists():
            continue
        data = json.loads(path.read_bytes())
        strike = float(r['StrkPric'])
        if (data.get('symbol'), data.get('expiry'), data.get('strike'), data.get('type')) != (symbol, expiry, strike, r['OptnTp']):
            continue
        for bar in data['rows']:
            if bar[0] == date + ' ' + clock:
                validate([bar], r)
                quotes.append([strike, r['OptnTp'], bar[4]])
                break
    return quotes
