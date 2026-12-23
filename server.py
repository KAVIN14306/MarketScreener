"""Loopback only. The browser can request a fixed market snapshot, never an arbitrary MCP call."""
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json,sys,subprocess,threading,time
root=Path(__file__).resolve().parent
bridge=Path.home()/'.codex/market-mcp/bridge.py'
tokens='1333 4963 5900 3045 1922 5258 4668 1594 11536 7229 13538 3787 18365 10999 2031 910 1348 2181 2885 2475 11630 14977 20374 526 3351 694 881 157 10940 1660 1394 3506 17963 547 1964 3499 11723 1363 317 16675 4306 467 21808 11483 383 25 15083 11532 1232 10604'
def fetch():
 p=subprocess.Popen([sys.executable,str(bridge),'angel-one'],stdin=-1,stdout=-1,stderr=-3,text=True,encoding='utf8')
 timer=threading.Timer(60,p.kill);timer.start()
 def rpc(i,m,args):
  print(json.dumps(dict(jsonrpc='2.0',method=m,params=args,**({'id':i} if i else {}))),file=p.stdin,flush=True)
  if i:
   for line in p.stdout:
    if line.startswith('{'):
     x=json.loads(line)
     if x.get('id')==i:return x['result']
   raise ConnectionError()
 try:
  rpc(1,'initialize',dict(protocolVersion='2025-03-26',capabilities={},clientInfo=dict(name='Orbit',version='1')))
  rpc(None,'notifications/initialized',{})
  tools=rpc(2,'tools/list',{})['tools']
  print('Tools available',len(tools),flush=True)
  res=rpc(3,'tools/call',dict(name='get_market_quote',arguments=dict(exchange='NSE',mode='FULL',symboltoken=tokens.replace(' ',','))))
  data=json.loads(res['content'][0]['text'])['data']['fetched']
  out={x['tradingSymbol'][:-3]:[float(x['ltp']),x['exchFeedTime']] for x in data if x['tradingSymbol'].endswith('-EQ')}
  if not out:raise ValueError()
  return out
 finally:
  timer.cancel();p.stdin.close()
  try:p.wait(3)
  except subprocess.TimeoutExpired:p.kill()
lock=threading.Lock()
cache=None
until=0
class Handler(BaseHTTPRequestHandler):
 def do_GET(self):
  global cache,until
  if self.headers.get('Host') not in ('127.0.0.1:8765','localhost:8765') or self.headers.get('Sec-Fetch-Site')=='cross-site':return self.send_error(403)
  name=self.path.split('?')[0]
  if name=='/quotes':
   with lock:
    if time.time()>until:
     try:cache=json.dumps(fetch()).encode()
     except Exception:cache=None
     until=time.time()+60
    if not cache:return self.send_error(503)
    data=cache
   mime='application/json'
  elif name in ('/','/index.html','/app.js','/quotes.js'):
   f=root/('index.html' if name=='/' else name[1:])
   if not f.is_file():return self.send_error(404)
   data=f.read_bytes();mime='text/html' if f.suffix=='.html' else 'text/javascript'
  else:return self.send_error(404)
  self.send_response(200);self.send_header('Content-Type',mime+'; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
if __name__=='__main__':
 if '--check' in sys.argv:
  d=fetch();print(len(d),set(x[0] for x in json.loads((root/'quotes.js').read_text()[14:])[4:])-set(d))
 else:ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
