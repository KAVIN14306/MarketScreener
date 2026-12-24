"""Local read-only Angel One stream. Authentication stays inside the backend."""
from feeds import *
import struct,websocket
from market import master
from urllib.request import Request,urlopen
import socket
state={'status':'Starting','count':0}
prices={}
channels=[]
tracked=set()
authlock=threading.Lock()
credentials=None
issued=0
mutex=threading.Lock()
def session():
 sys.path.insert(0,str(Path.home()/'.codex/market-mcp'))
 import bridge
 cmd,env=bridge.command('angel-one')
 script="""import {AngelOneAPI} from './api.js'
import {loadConfig} from './config.js'
const config=loadConfig()
const api=new AngelOneAPI(config)
await api.login()
process.stdout.write(JSON.stringify([api.jwtToken,api.feedToken]))"""
 raw=subprocess.check_output([cmd[0],'--input-type=module','-e',script],cwd=Path(cmd[1]).parent,env=env,stderr=subprocess.DEVNULL,timeout=40)
 jwt,feed=json.loads(raw)
 if not jwt or not feed:raise ValueError()
 return {'Authorization':jwt,'x-api-key':env['ANGEL_API_KEY'],'x-client-code':env['ANGEL_CLIENT_ID'],'x-feed-token':feed}
def decode(b):
 if len(b)<51 or b[:2]!=bytes([1,1]):return
 t=b[2:27].split(b'\0')[0].decode()
 ts,ltp=struct.unpack_from('<qq',b,35)
 if ts>0 and ltp>0:return t,ts,ltp/100
def auth():
 global credentials,issued
 with authlock:
  if not credentials or time.time()-issued>21600:
   credentials=session()
   issued=time.time()
  return credentials
def worker(mapping,ch):
 global issued
 delay=8
 while True:
  ws=None
  try:
   ws=websocket.create_connection('wss://smartapisocket.angelone.in/smart-stream',header=auth(),timeout=18,redirect_limit=0)
   if ws.status!=101:raise ConnectionError()
   ws.settimeout(1)
   last=time.monotonic();beat=0;seen=set()
   import automation
   active=set();check=0
   ch.update(status='Connected',requested=0,seen=0,code=None)
   while True:
    tm=time.monotonic()
    if tm>=check:
     check=tm+2
     ready=[x for x in channels if x['status']=='Connected']
     idx=next(i for i,c in enumerate(ready) if c is ch)
     priority=automation.symbols
     fixed=[t for t,s in mapping.items() if s in priority]
     rest=[t for t,s in mapping.items() if s not in priority]
     if len(mapping)>len(ready)*1000 and rest:
      start=(int(tm//45)*950)%len(rest)
      rest=rest[start:]+rest[:start]
     target=set((fixed+rest)[idx*1000:idx*1000+1000])
     for action,group in [(0,active-target),(1,target-active)]:
      if group:
       ws.send(json.dumps(dict(correlationID='orbit'+str(action),action=action,params=dict(mode=1,tokenList=[dict(exchangeType=1,tokens=sorted(group))]))))
       if not action:time.sleep(.3)
     active=target
     seen.intersection_update(target)
     ch.update(requested=len(active),seen=len(seen))
    if tm-last>40:raise TimeoutError()
    if tm-beat>=10:ws.send('ping');beat=tm
    try:b=ws.recv()
    except websocket.WebSocketTimeoutException:continue
    if not b:raise ConnectionError()
    last=time.monotonic()
    if isinstance(b,str):
     if b=='pong':ch['heartbeat']=time.time();delay=8
     elif 'error' in b.lower():raise RuntimeError()
     continue
    item=decode(b)
    if item and item[0] in active:
     token,ts,px=item
     seen.add(token);ch['seen']=len(seen)
     symbol=mapping[token]
     with mutex:
      if ts<prices.get(symbol,(0,0))[1]:continue
      prices[symbol]=[px,ts]
     if 0<=time.time()*1000-ts<60000:
      from minute_store import record
      record(symbol,ts,px)
      from automation import accept
      accept(symbol,ts,px)
  except Exception as exc:
   if getattr(exc,'status_code',0) in (401,403) and time.time()-issued>60:issued=0
   ch.update(status='Retrying',requested=0,seen=0,reason=type(exc).__name__,code=getattr(exc,"status_code",None))
  finally:
   if ws:ws.close()
  time.sleep(max(90,delay) if ch.get('code')==429 else delay);delay=min(300,delay*2)
def stream():
 while True:
  try:
   pairs=sorted((x['token'],x['symbol'][:-3]) for x in master() if x['exch_seg']=='NSE' and x['symbol'].endswith('-EQ'))
   if pairs:break
  except Exception:pass
  time.sleep(60)
 tracked.update(s for t,s in pairs[:3000])
 for i in range(0,min(3000,len(pairs)),1000):
  ch=dict(status='Starting',requested=0,seen=0)
  channels.append(ch)
  threading.Thread(target=worker,args=(dict(pairs[:3000]),ch),daemon=True).start()
  time.sleep(10)
def ticks(symbols):
 with mutex:
  good=sum(c['status']=='Connected' for c in channels)
  return dict(totalSeen=len(prices),channels=[dict(c) for c in channels],status='Connected' if good and good==len(channels) else 'Partial' if good else 'Waiting',connected=good,subscribed=sum(c['requested'] for c in channels),seen=sum(c['seen'] for c in channels),mapped=len(tracked),ticks={s:prices[s] for s in (symbols or prices) if s in prices})
def flows():
 f=cache/'flows.json'
 rows=json.loads(f.read_bytes()) if f.exists() else {}
 if not f.exists() or time.time()-f.stat().st_mtime>900:
  try:
   data=json.load(urlopen(Request('https://www.nseindia.com/api/fiidiiTradeReact',headers={'User-Agent':'Mozilla/5.0'}),timeout=12))
   out={x['category']:[float(x[k]) for k in ('buyValue','sellValue','netValue')] for x in data}
   if {'FII/FPI','DII'}<=out.keys() and len({x['date'] for x in data})==1:
    rows[data[0]['date']]=out
    save('flows.json',rows)
  except Exception:pass
 return rows
