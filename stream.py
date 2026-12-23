"""Local read-only Angel One stream. Authentication stays inside the backend."""
from feeds import *
import struct,websocket
from market import master
from urllib.request import Request,urlopen
import socket
state={'status':'Starting','count':0}
prices={}
wanted=set(['RELIANCE','SBIN','TCS','INFY'])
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
def stream(once=False):
 delay=10
 while True:
  ws=None
  try:
   mapping={x['token']:x['symbol'][:-3] for x in master() if x['exch_seg']=='NSE' and x['symbol'].endswith('-EQ')}
   state.update(status='Authenticating')
   headers=session()
   state.update(status='Connecting')
   ws=websocket.create_connection('wss://smartapisocket.angelone.in/smart-stream',header=headers,timeout=15,redirect_limit=0)
   if ws.status!=101:raise ConnectionError()
   ws.settimeout(1)
   active=set();beat=0;start=last=time.monotonic()
   state.update(status='Connected')
   while True:
    tm=time.monotonic()
    if tm-last>40:raise TimeoutError()
    if tm-beat>=10:ws.send('ping');beat=tm
    with mutex:target=set(wanted)
    ids={t for t,s in mapping.items() if s in target}
    for action,group in [(0,active-ids),(1,ids-active)]:
     if group:ws.send(json.dumps(dict(correlationID='orbitfeed1',action=action,params=dict(mode=1,tokenList=[dict(exchangeType=1,tokens=sorted(group))]))))
    active=ids
    state['subscribed']=len(ids)
    if once and tm-start>13:
     print(state,flush=True);return
    try:b=ws.recv()
    except websocket.WebSocketTimeoutException:continue
    if not b:raise ConnectionError()
    last=time.monotonic()
    if isinstance(b,str):
     if b=='pong':state['heartbeat']=time.time()
     elif 'error' in b.lower():raise RuntimeError()
     continue
    item=decode(b)
    if item and item[0] in mapping:
     t,ts,px=item
     with mutex:prices[mapping[t]]=[px,ts]
     state['count']+=1
    delay=10
  except Exception as e:
   state.update(status='Retrying',reason=type(e).__name__,subscribed=0)
   if once:print(state,getattr(e,'status_code',None));return
  finally:
   if ws:ws.close()
  time.sleep(delay);delay=min(delay*2,300)
def ticks(symbols):
 with mutex:
  wanted.clear();wanted.update(symbols[:200])
  return dict(**state,ticks={s:prices[s] for s in wanted if s in prices})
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
if __name__=='__main__':
 stream(True)
 print(flows())
