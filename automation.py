"""Server-side simulations only. No broker order interface."""
import threading,time,json,math,datetime as dt,uuid,queue
from pathlib import Path
path=Path(__file__).resolve().parent/'cache'/'automation.json'
book=json.loads(path.read_text()) if path.exists() else {'rules':{},'events':[]}
lock=threading.RLock()
zone=dt.timezone(dt.timedelta(hours=5.5))
tasks=queue.Queue()
symbols=set()
def rebuild():
 global symbols
 symbols={r['symbol'] for r in book['rules'].values() if r['active']}
rebuild()
def persist():
 tmp=path.with_suffix('.tmp')
 tmp.write_text(json.dumps(book,allow_nan=False))
 tmp.replace(path)
def log(r,ts,price,reason,pnl=None):
 book['events'].insert(0,dict(id=uuid.uuid4().hex,rule=r['id'],symbol=r['symbol'],kind=r['kind'],ts=ts,price=price,reason=reason,pnl=pnl))
 del book['events'][500:]
def api(d=None):
 from stream import tracked
 with lock:
  if d:
   if d.get('action')=='toggle':
    r=book['rules'][d['id']]
    r['active']=not r['active']
    r.pop('last',None)
   else:
    s=d['symbol'];k=d['kind']
    if s not in tracked or k not in ['Above','Below','Rise %','Fall %','Breakout','Pullback','EMA cross','Trend + RSI','Channel breakout']:raise ValueError()
    def number(key,maximum):
     v=float(d[key])
     if not 0<v<=maximum:raise ValueError()
     return v
    r=dict(id=uuid.uuid4().hex,symbol=s,kind=k,active=True,level=number('level',1e8),qty=number('qty',100000),stop=number('stop',99),target=number('target',1000),trail=number('trail',99),limit=number('limit',100),loss=number('loss',1e8),cooldown=number('cooldown',86400),pnl=0)
    if not r['qty'].is_integer() or not r['limit'].is_integer():raise ValueError()
    if k in ('Rise %','Fall %'):
     r['base']=number('base',1e8)
     if k=='Fall %' and r['level']>=100:raise ValueError()
    if k in ('Trend + RSI','Channel breakout'):
     for key,maximum in dict(fastN=60,slowN=120,rsiN=60,minRSI=99,interval=15,hold=375,startAt=1519,endAt=1519).items():
      v=number(key,maximum)
      if not v.is_integer():raise ValueError()
      r[key]=int(v)
     if not (2<=r['fastN']<r['slowN'] and r['rsiN']>=2 and 915<=r['startAt']<r['endAt'] and max(r['startAt']%100,r['endAt']%100)<60):raise ValueError()
    book['rules'][r['id']]=r
   rebuild();persist()
  return json.dumps(book).encode()
def sample(r,ts,p):
 bucket=ts//(60000*r['interval'])
 if r.get('bucket')==bucket:return False
 r['bucket']=bucket
 a=r.setdefault('samples',[])
 a.append(p)
 n,m,j=r['fastN'],r['slowN'],r['rsiN']
 del a[:-max(m,j)-2]
 if len(a)<max(m,j)+1:return False
 changes=[y-x for x,y in zip(a[-j-1:],a[-j:])]
 total=sum(map(abs,changes))
 if not total:return False
 r['strength']=100*sum(max(0,x) for x in changes)/total
 if r['strength']<r['minRSI']:return False
 if r['kind']=='Channel breakout':return p>max(a[-m-1:-1]) and p>sum(a[-n:])/n
 return sum(a[-n:])/n>sum(a[-m:])/m and sum(a[-n-1:-1])/n<=sum(a[-m-1:-1])/m
def evaluate(r,ts,p):
 if not r['active'] or ts<r.get('ts',0):return False
 stamp=dt.datetime.fromtimestamp(ts/1000,zone)
 hour=stamp.hour*100+stamp.minute
 if stamp.weekday()>=5 or not 915<=hour<1530:return False
 day=str(stamp.date())
 if day!=r.get('day'):
  r.update(day=day,entries=0,daily=0,fast=p,slow=p,bars=0,minute=-1,samples=[])
  r.pop('last',None)
 k=r['kind'];v=r['level'];prev=r.get('last')
 r.update(last=p,ts=ts)
 if k in ('Above','Below','Rise %','Fall %'):
  if k.endswith('%'):v=r['base']*(1+(1 if k=='Rise %' else -1)*v/100)
  if (p>=v if k in ('Above','Rise %') else p<=v):
   log(r,ts,p,'Alert triggered');r['active']=False;return True
  return False
 signal=sample(r,ts,p) if 'interval' in r else False
 if 'entry' in r:
  old=r['peak'];r['peak']=max(old,p)
  gain=(p-r['entry'])*r['qty']
  reason=('Daily loss cap' if r['daily']+gain<=-r['loss'] else 'Stop loss' if p<=r['entry']*(1-r['stop']/100) else 'Profit target' if p>=r['entry']*(1+r['target']/100) else 'Trailing stop' if p<=r['peak']*(1-r['trail']/100) else 'Session exit' if hour>=1520 else None)
  if not reason and 'hold' in r and ts-r['opened']>=60000*r['hold']:reason='Time exit'
  if reason:
   r['daily']+=gain;r['pnl']+=gain;r['until']=ts+1000*r['cooldown']
   del r['entry'];log(r,ts,p,reason,round(gain,2));return True
  return old!=r['peak']
 cross=signal and r['startAt']<=hour<r['endAt']
 if k=='EMA cross' and ts//60000!=r['minute']:
  was=r['fast']<=r['slow']
  r['minute']=ts//60000;r['bars']+=1
  r['fast']+=(p-r['fast'])*2/10;r['slow']+=(p-r['slow'])*2/22
  cross=r['bars']>=21 and was and r['fast']>r['slow']
 if hour>=1520 or ts<r.get('until',0) or r['daily']<=-r['loss'] or r['entries']>=r['limit']:return False
 if prev!=None and (cross or k=='Breakout' and prev<v<=p or k=='Pullback' and prev>v>=p):
  r.update(entry=p,peak=p,opened=ts,entries=r['entries']+1);log(r,ts,p,'Paper entry');return True
 return False
def accept(s,ts,p):
 if s in symbols:tasks.put((s,ts,p))
def run():
 while True:
  s,ts,p=tasks.get()
  if not 0<=time.time()*1000-ts<60000:continue
  with lock:
   before=book['events'][:1]
   changed=False
   for r in book['rules'].values():
    if r['symbol']==s:changed=evaluate(r,ts,p) or changed
   if changed:
    rebuild();persist()
    if before!=book['events'][:1]:
     import alerts_tg
     recent=[]
     for event in book['events']:
      if before and event['id']==before[0]['id']:break
      recent.append(event)
     alerts_tg.enqueue(reversed(recent))
     try:
      import winsound
      winsound.MessageBeep()
     except Exception:pass
