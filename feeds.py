import json,sys,subprocess,threading,time,string,datetime as dt,re
from pathlib import Path
root=Path(__file__).resolve().parent
cache=root/'cache'
cache.mkdir(exist_ok=True)
class Client:
 def __init__(self,name):
  self.name=name
  self.lock=threading.Lock()
  self.p=None
 def rpc(self,i,m,args):
  p=self.p
  print(json.dumps(dict(jsonrpc='2.0',method=m,params=args,**({'id':i} if i else {}))),file=p.stdin,flush=True)
  if i:
   for l in p.stdout:
    if l.startswith('{'):
     a=json.loads(l)
     if a.get('id')==i:return a['result']
   raise ConnectionError()
 def call(self,tool,**args):
  result=self.once(tool,**args)
  if self.name=='angel-one' and 'invalid token' in str(result.get('error','')).lower():
   with self.lock:
    self.p.stdin.close()
    self.p=None
   result=self.once(tool,**args)
  return result
 def once(self,tool,**args):
  with self.lock:
   if not self.p or self.p.poll()!=None:
    self.p=subprocess.Popen([sys.executable,str(Path.home()/'.codex/market-mcp/bridge.py'),self.name],stdin=-1,stdout=-1,stderr=-3,text=True,encoding='utf8')
    self.ready=False
   timer=threading.Timer(60,self.p.kill);timer.start()
   try:
    if not self.ready:
     self.rpc(1,'initialize',dict(protocolVersion='2025-03-26',capabilities={},clientInfo=dict(name='Orbit',version='2')))
     self.rpc(None,'notifications/initialized',{})
     self.ready=True
    a=self.rpc(2,'tools/call',dict(name=tool,arguments=args))
    return json.loads(a['content'][0]['text'])
   finally:timer.cancel()
cm=Client('cm-market')
angel=Client('angel-one')
bhav=Client('nse-bhavcopy')
def save(name,data):
 p=cache/name
 tmp=p.with_suffix('.tmp')
 tmp.write_text(json.dumps(data,separators=(',',':')))
 tmp.replace(p)
def universe():
 rows={}
 def scan(prefix):
  a=cm.call('cm_get_equity_stocks',limit=500,symbolFilter=prefix)['stocks']
  if len(a)>=500:raise ValueError('truncated prefix '+prefix)
  for x in a:
   if x['series']=='EQ':rows[x['symbol']]=x
 for prefix in string.ascii_uppercase+string.digits:
  scan(prefix)
  if prefix in 'AMZ':print(prefix,len(rows),flush=True)
  time.sleep(.25)
 if len(rows)>1000:save('universe.json',rows)
 return rows
if __name__=='__main__':print(len(universe()))
