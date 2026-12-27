from history_cache import cash_files
"""Historical close signals with next-session execution for event studies."""
import datetime as dt,math,threading
from collections import defaultdict
from functools import lru_cache
from insights import session,signals,cache
from scheduled import compile_rule,matches
guard=threading.Lock()

def enrich(bars,row,prior):
 o,h,l,c=bars[-1][:4]
 old=bars[-2] if len(bars)>1 else None
 engulf=bool(old and old[0]>old[3] and c>o and o<=old[3] and c>=old[0])
 candle='Engulfing' if engulf else 'Breakout' if row[11]=='Breakout' and c>o else row[12]
 enter=row[13]=='Yes' and prior is not None and prior[13]=='No'
 return [candle,enter,h,l,prior[10] if prior else None]

@lru_cache(maxsize=1)
def timeline(files):
 series=defaultdict(list)
 frames=[]
 previous={}
 for i,(date,f) in enumerate(files):
  current=session(f)
  for s,bar in current.items():series[s].append(bar)
  if i<len(files)-66:continue
  frame={}
  for s in current:
   bars=series[s][-260:]
   row=[s,*signals(bars)]
   row.extend(enrich(bars,row,previous.get(s)))
   frame[s]=row
  ranked=sorted({r[8] for r in frame.values() if r[8]!=None})
  if len(ranked)>1:
   scores={v:round(100*j/(len(ranked)-1),1) for j,v in enumerate(ranked)}
   for r in frame.values():r[9]=scores.get(r[8])
  frames.append((date,frame,current))
  previous=frame
 return frames

def qualify(r,mode,threshold,tests):
 if mode=='rule':return matches(r,{},tests)
 if mode=='entry':return r[16]
 if mode=='candle':return r[13]=='Yes' and r[15] in ('Hammer','Engulfing','Breakout')
 if mode=='up':return r[19]!=None and r[10]!=None and r[19]<threshold<=r[10]
 if mode=='down':return r[19]!=None and r[10]!=None and r[19]>threshold>=r[10]
 raise ValueError()

def study(frames,mode,tests,n,hold,cost,threshold,end):
 last=next((i for i,f in enumerate(frames) if f[0]==end),-1) if end else len(frames)-1
 if last<1:raise ValueError()
 rows=[];days=[];profits=[];skipped=0
 for i in range(max(1,last-n+1),last+1):
  date,frame,_=frames[i]
  returns=[];hits=0
  for symbol,r in frame.items():
   if not qualify(r,mode,threshold,tests):continue
   hits+=1
   entry=exitprice=pnl=None
   if i+hold<len(frames):
    a=frames[i+1][2].get(symbol)
    b=frames[i+hold][2].get(symbol)
    if a and b and a[0]>0 and b[3]>0 and a[4]>0 and b[4]>0:
     entry,exitprice=a[0],b[3]
     pnl=100*(exitprice/entry-1)-cost/100
     returns.append(pnl);profits.append(pnl)
   if pnl is None:skipped+=1
   rows.append([date,symbol,r[1],r[15],r[13],r[9],r[19],r[10],r[17],r[18],entry,exitprice,round(pnl,3) if pnl!=None else None])
  days.append([date,hits,len(returns),round(sum(returns)/len(returns),3) if returns else None])
 return dict(days=days[::-1],rows=rows[::-1][:2000],signals=len(rows),skipped=skipped,completed=len(profits),mean=round(sum(profits)/len(profits),3) if profits else None,win=round(100*sum(p>0 for p in profits)/len(profits),2) if profits else None)

def run(d):
 mode=d['mode'];n=int(d['sessions']);hold=int(d['hold']);cost=float(d['cost']);threshold=float(d['threshold'])
 if not 1<=n<=60 or hold not in (1,5,10,21) or not 0<=cost<=500 or not 0<=threshold<=100:raise ValueError()
 tests=compile_rule(d['rule']) if mode=='rule' else []
 if any(t[0]<0 for t in tests):raise ValueError()
 files=tuple(sorted((dt.datetime.strptime(f.stem[-8:],'%d%m%Y').date().isoformat(),f) for f in cash_files(cache))[-325:])
 with guard:return study(timeline(files),mode,tests,n,hold,cost,threshold,d.get('end'))
