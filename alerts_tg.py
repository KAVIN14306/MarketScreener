"""Local pairing via Telegram deep link. DPAPI binds the secret to this Windows user."""
import os,json,queue,threading,getpass,secrets,webbrowser,time,datetime as dt,re
from pathlib import Path
import requests
location=Path(os.environ.get('LOCALAPPDATA',Path.home()))/'Orbit'/'telegram.dpapi'
outbox=queue.Queue()
status='Waiting for event'
def call(token,method,**params):
 r=requests.post('https://api.telegram.org/bot'+token+'/'+method,json=params,timeout=15,allow_redirects=False)
 obj=r.json()
 if not obj.get('ok'):raise ValueError()
 return obj['result']
def setup():
 import win32crypt
 token=getpass.getpass('Paste a dedicated Telegram bot token (hidden), then press Enter: ').strip()
 if not re.fullmatch(r'[0-9]+:[A-Za-z0-9_-]{25,}',token):raise ValueError()
 bot=call(token,'getMe')['username']
 if call(token,'getWebhookInfo')['url']:raise ValueError()
 nonce=secrets.token_urlsafe(18)
 link='https://t.me/'+bot+'?start='+nonce
 print('Open the link and press Start in your own private Telegram chat. Link expires in three minutes.')
 print(link)
 webbrowser.open(link)
 end=time.monotonic()+180
 while time.monotonic()<end:
  for u in call(token,'getUpdates',timeout=8,limit=100):
   msg=u.get('message',{})
   chat=msg.get('chat',{})
   if chat.get('type')!='private' or msg.get('text')!='/start '+nonce:continue
   print('Private recipient:',chat.get('first_name',''),chat.get('username',''),chat['id'])
   if input('Type YES to send your Orbit alerts and paper events here: ').strip()!='YES':return
   raw=win32crypt.CryptProtectData(json.dumps([token,chat['id']]).encode(),'Orbit',None,None,None,0)
   location.parent.mkdir(exist_ok=True,parents=True)
   location.write_bytes(raw)
   print('Paired. New Orbit rule events will be delivered while the server is running.')
   return
 raise TimeoutError()
def enqueue(events):
 if location.exists():
  for event in events:outbox.put(event)
def notify():
 global status
 while True:
  e=outbox.get()
  if not location.exists():continue
  try:
   import win32crypt
   token,recipient=json.loads(win32crypt.CryptUnprotectData(location.read_bytes(),None,None,None,0)[1])
   stamp=dt.datetime.fromtimestamp(e['ts']/1000,dt.timezone(dt.timedelta(hours=5.5)))
   msg=f"Orbit | {e['symbol']} · {e['kind']}\n{e['reason']} at INR {e['price']:.2f}\n{stamp:%d %b %Y %H:%M:%S} IST"
   if e['pnl'] is not None:msg+=f"\nSimulated P&L INR {e['pnl']:.2f}"
   call(token,'sendMessage',chat_id=recipient,text=msg)
   status='Last event delivered'
   time.sleep(1.1)
  except Exception:status='Delivery failed. Check setup and event log.'
if __name__=='__main__':
 try:setup()
 except (Exception,KeyboardInterrupt):print('Pairing incomplete. Check your dedicated bot token and connection.')
