"""Read-only quote consumer. Simulated positions are stored locally."""
import datetime as dt,time,json,csv,io,zipfile,threading,math,re,uuid
from functools import lru_cache
from feeds import cache,save,angel
from market import master,quotes
from research import today,daily,zone

@lru_cache(maxsize=1)
def catalog(day):
 out={}
 for x in master():
  ex=x['exch_seg'];kind=x['instrumenttype']
  if ex not in ('NFO','MCX') or kind not in ('FUTIDX','FUTSTK','OPTIDX','OPTSTK','FUTCOM','OPTFUT'):continue
  try:
   expiry=dt.datetime.strptime(x['expiry'],'%d%b%Y').date()
   lot=int(x['lotsize'])
   if expiry<day or lot<=0:continue
  except ValueError:continue
  key=ex+'-'+x['token']
  out[key]=dict(key=key,exchange=ex,symbol=x['symbol'],name=x['name'],expiry=str(expiry),lot=lot,kind=kind)
 return out

def search(ex,kind,q):
 q=q.strip().upper()
 matches=[c for c in catalog(today()).values() if c['exchange']==ex and c['kind'].startswith(kind) and c['symbol'].startswith(q)]
 return sorted(matches,key=lambda c:(c['name']!=q,c['expiry'],c['symbol']))[:100]

def quote(c):
 if c!=catalog(today()).get(c['key']):raise ValueError('Expired or changed contract')
 token=c['key'].split('-')[1]
 x=quotes([token],c['exchange'])[0]
 if str(x['symbolToken'])!=token or x['tradingSymbol']!=c['symbol']:raise ValueError('Instrument mismatch')
 stamp=dt.datetime.strptime(x['exchFeedTime'],'%d-%b-%Y %H:%M:%S').replace(tzinfo=zone)
 price=float(x['ltp'])
 if not math.isfinite(price) or price<=0:raise ValueError('No price')
 return dict(price=price,time=x['exchFeedTime'],ts=stamp.timestamp(),fresh=-2<=time.time()-stamp.timestamp()<45)

file=cache/'paper_derivatives.json'
book=json.loads(file.read_bytes()) if file.exists() else dict(rules={},fills=[])
lock=threading.RLock()

def persist():
 save(file.name,book)

def fill(r,q,reason):
 p=q['price']
 pnl=None
 if 'entry' in r:
  pnl=round((p-r.pop('entry'))*r['side']*r['lots']*r['point']-r['fees'],2)
  r['net']=round(r['net']+pnl,2)
  r['until']=q['ts']+r['cooldown']
  if reason=='Manual exit' or r['count']>=r['limit'] or r['net']<=-r['loss']:r['active']=False
 else:
  r.update(entry=p,peak=p,opened=q['ts'],count=r['count']+1)
 book['fills'].insert(0,[q['time'],r['contract']['symbol'],reason,r['side']*r['lots']*(1 if pnl==None else -1),p,pnl,r['id']])
 del book['fills'][1000:]

def evaluate(r,q):
 if not r['active'] or not q['fresh'] or q['ts']<=r.get('ts',0):return
 p=q['price'];ts=q['ts'];side=r['side']
 if r.get('day')!=q['time'][:11]:r.update(day=q['time'][:11],sample=[])
 r.update(ts=ts,price=p,status=q['time'])
 if r['mode']=='Manual':return
 if 'entry' in r:
  r['peak']=max(p,r['peak']) if side>0 else min(p,r['peak'])
  change=side*(p-r['entry'])/r['entry']*100
  net=r['net']+side*(p-r['entry'])*r['lots']*r['point']-r['fees']
  reason=('Loss cap' if net<=-r['loss'] else 'Stop' if change<=-r['stop'] else 'Target' if change>=r['target'] else 'Trailing stop' if side*(p-r['peak'])<=-r['peak']*r['trail']/100 else 'Time exit' if ts-r['opened']>=60*r['hold'] else '')
  if reason:fill(r,q,reason)
  return
 if ts<r.get('until',0):return
 if r['mode']=='Above' and p>=r['level'] or r['mode']=='Below' and p<=r['level']:fill(r,q,'Bot entry')
 elif r['mode']=='Channel':
  series=r.setdefault('sample',[])
  if r.get('minute')==int(ts//60):return
  r['minute']=int(ts//60)
  if len(series)==r['bars'] and (p>max(series) if side>0 else p<min(series)):fill(r,q,'Channel entry')
  series.append(p);del series[:-r['bars']]

def build(d,c):
 def val(k,m,integer=False,zero=False):
  x=float(d[k])
  if not (0<=x<=m) or (x==0 and not zero) or (integer and not x.is_integer()):raise ValueError(k)
  return int(x) if integer else x
 if d['side'] not in (-1,1) or d['mode'] not in ('Above','Below','Channel','Manual'):raise ValueError()
 return dict(id=uuid.uuid4().hex,contract=c,mode=d['mode'],side=d['side'],lots=val('lots',1000,True),point=c['lot'] if c['exchange']=='NFO' else val('point',1e7),fees=val('fees',1e7,zero=True),level=val('level',1e9) if d['mode'] in ('Above','Below') else 0,stop=val('stop',100),target=val('target',10000),trail=val('trail',100),loss=val('loss',1e10),cooldown=val('cooldown',86400),hold=val('hold',1440),bars=val('bars',120,True),limit=val('limit',100,True),active=True,net=0,count=0,status='Waiting')

def action(d):
 op=d['action']
 if op=='start':
  c=catalog(today())[d['key']]
  if c['symbol']!=d['symbol']:raise ValueError('Contract changed')
  r=build(d,c)
  q=quote(c)
  with lock:
   if not q['fresh'] or time.time()-q['ts']>=45:raise ValueError('Fresh quote required')
   r.update(ts=q['ts'],price=q['price'],status=q['time'])
   if r['mode']=='Manual':
    fill(r,q,'Manual entry');r.update(price=q['price'],status=q['time'],ts=q['ts'])
   book['rules'][r['id']]=r
   persist()
 elif op in ('close','stop'):
  with lock:
   r=book['rules'][d['id']]
   if not r['active']:raise ValueError()
   if op=='stop':
    if 'entry' in r:raise ValueError()
    r['active']=False;persist();return
   opened=r['opened']
  q=quote(r['contract'])
  with lock:
   if 'entry' not in r or r['opened']!=opened or not q['fresh'] or q['ts']<r.get('ts',0):raise ValueError()
   fill(r,q,'Manual exit');persist()
 else:raise ValueError()

def snapshot():
 with lock:return json.dumps(book,allow_nan=False).encode()

def run():
 while True:
  with lock:contracts={r['contract']['key']:r['contract'] for r in book['rules'].values() if r['active']}
  for k,c in contracts.items():
   try:q=quote(c)
   except Exception:q=None
   with lock:
    for r in book['rules'].values():
     if r['active'] and r['contract']==c:
      if c['expiry']<str(today()):r.update(active=False,status='Expired / unsettled' if 'entry' in r else 'Expired')
      elif q and q['fresh']:evaluate(r,q)
      else:r['status']='No fresh quote / expired'
    persist()
   time.sleep(1.5)
  time.sleep(6)

def minutes(token,date):
 day=dt.date.fromisoformat(date)
 if not token.isdigit() or not dt.date(2024,7,8)<=day<today():raise ValueError()
 # Resolve the token from that session's exchange file, never today's symbol mapping.
 daily(day)
 f=cache/day.strftime('%Y%m%d')
 with zipfile.ZipFile(f) as z, z.open(z.namelist()[0]) as raw:
  contract=next(r for r in csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig')) if r['TradDt']==date and r['FinInstrmId']==token and r['OptnTp'] in ('CE','PE'))
 name='minute_'+day.strftime('%Y%m%d')+'_'+token+'.json'
 if (cache/name).exists():return json.loads((cache/name).read_bytes())
 data=angel.call('get_candle_data',exchange='NFO',symboltoken=token,interval='ONE_MINUTE',fromdate=date+' 09:15',todate=date+' 15:30').get('data') or []
 rows=[[x[0][:16].replace('T',' '),*x[1:6]] for x in data if x[0][:10]==date and '09:15'<=x[0][11:16]<'15:30']
 if not rows:return dict(error='No one-minute broker history. Import a matching CSV below.')
 if any(float(x[2])>float(contract['HghPric'])+.011 or float(x[3])<float(contract['LwPric'])-.011 for x in rows):return dict(error='Prices outside the NSE session range. Data rejected.')
 result=dict(symbol=contract['TckrSymb'],expiry=contract['XpryDt'],strike=float(contract['StrkPric']),type=contract['OptnTp'],lot=int(float(contract['NewBrdLotQty'])),rows=rows)
 with lock:save(name,result)
 return result

def minute_day(symbol,expiry,strike,kind,date):
 day=dt.date.fromisoformat(date)
 if not dt.date(2024,7,8)<=day<today() or date>expiry:raise ValueError()
 daily(day)
 with zipfile.ZipFile(cache/day.strftime('%Y%m%d')) as z,z.open(z.namelist()[0]) as raw:
  match=next(r for r in csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig')) if r['TckrSymb']==symbol and r['XpryDt']==expiry and r['OptnTp']==kind and kind in ('CE','PE') and float(r['StrkPric'])==float(strike))
 return minutes(match['FinInstrmId'],date)
