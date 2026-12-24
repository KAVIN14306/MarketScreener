"""Read-only coverage checks and NSE participant reports."""
import csv,datetime as dt,io,json,re,threading
from feeds import cache
from research import today,pull,base
from minute_archive import contracts,fetch
from functools import lru_cache
from collections import defaultdict
lock=threading.Lock()

def limits(executions,bars):
 if executions is None:return [None,None,None]
 return [executions,max(0,375-executions),max(0,min(375,executions)-bars)]

def coverage(symbol,expiry,start,end):
 a,b=dt.date.fromisoformat(start),dt.date.fromisoformat(end)
 if not re.fullmatch('[A-Z0-9&-]{1,25}',symbol) or not dt.date(2024,7,8)<=a<=b<=dt.date.fromisoformat(expiry)<today() or (b-a).days>92:raise ValueError()
 rows=[];unreadable=[]
 for i in range((b-a).days+1):
  day=a+dt.timedelta(days=i)
  if not (cache/day.strftime('%Y%m%d')).exists():
   unreadable.append(str(day));continue
  try:items=[r for r in contracts(day) if r['TckrSymb']==symbol and r['XpryDt']==expiry]
  except Exception:unreadable.append(str(day));continue
  for r in items:
   try:bars=fetch(r,offline=True).get('rows',[])
   except Exception:bars=[]
   stats=[float(r[k]) if r[k] else None for k in ('OpnPric','HghPric','LwPric','ClsPric','OpnIntrst','ChngInOpnIntrst')]
   rows.append([str(day),float(r['StrkPric']),r['OptnTp'],len(bars),bars[0][0][-5:] if bars else None,bars[-1][0][-5:] if bars else None,int(float(r['TtlTradgVol'])),sum(x[5] for x in bars) if bars else None,*stats,*limits(int(r['TtlNbOfTxsExctd']) if r.get('TtlNbOfTxsExctd','').isdigit() else None,len(bars))])
 return dict(rows=sorted(rows),unreadable=unreadable)

def participant(day,kind):
 if kind not in ('oi','vol') or not dt.date(2024,1,1)<=day<=today():raise ValueError()
 name='fao_participant_'+kind+day.strftime('_%d%m%Y.csv')
 f=cache/name
 with lock:
  raw=f.read_bytes() if f.exists() else pull(base+'content/nsccl/'+name)
  lines=list(csv.reader(io.StringIO(raw.decode('utf-8-sig'))))
  if not lines[1][0].strip().startswith('Client Type') or day.strftime('%b %d, %Y') not in raw[:180].decode('utf8'):raise ValueError()
  out=[]
  for r in lines[2:]:
   if not r or r[0].strip().upper() not in ('CLIENT','PRO','DII','FII'):continue
   for label,x,y in [('Index futures',1,2),('Stock futures',3,4),('Index calls',5,7),('Index puts',6,8),('Stock calls',9,11),('Stock puts',10,12)]:
    a,b=int(r[x].strip()),int(r[y].strip())
    out.append([r[0].strip(),label,a,b,a-b])
  if len(out)!=24:raise ValueError()
  if not f.exists():f.write_bytes(raw)
 return out

def flows(date):
 day=dt.date.fromisoformat(date)
 return dict(date=date,oi=participant(day,'oi'),volume=participant(day,'vol'))

@lru_cache(maxsize=2)
def regimes(stamp):
 from studio import prices
 rows=prices('NIFTY50')
 vix={x[0]:x[4] for x in prices('INDIAVIX')}
 c=[x[4] for x in rows]
 out=[]
 for i in range(max(199,len(c)-1260),len(c)):
  fast=sum(c[i-49:i+1])/50;slow=sum(c[i-199:i+1])/200
  state='Uptrend' if c[i]>fast>slow else 'Downtrend' if c[i]<fast<slow else 'Mixed'
  out.append([rows[i][0],round(c[i],2),round(fast,2),round(slow,2),state,vix.get(rows[i][0]),round(100*(c[i]/c[i-21]-1),2)])
 return out
