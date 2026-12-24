import re, time, datetime as dt, math, json, requests, threading
from urllib.parse import quote
from feeds import cache
guard=threading.Lock()
def prices(symbol):
 if not re.fullmatch('[A-Z0-9&-]{1,25}',symbol):raise ValueError()
 file=cache/('studio_'+symbol+'.json')
 with guard:
  if file.exists() and time.time()-file.stat().st_mtime<3600:return json.loads(file.read_bytes())
  r=requests.get('https://query1.finance.yahoo.com/v8/finance/chart/'+quote(symbol,safe='')+'.NS',params={'range':'10y','interval':'1d'},headers={'User-Agent':'Mozilla/5.0'},timeout=20)
  r.raise_for_status()
  data=r.json()['chart']['result'][0]
  q=data['indicators']['quote'][0]
  rows=[]
  for i,t in enumerate(data['timestamp']):
   vals=[q[k][i] for k in ('open','high','low','close','volume')]
   if any(v is None or not math.isfinite(v) for v in vals) or min(vals[:4])<=0:continue
   day=dt.datetime.fromtimestamp(t,dt.timezone(dt.timedelta(hours=5.5))).date()
   rows.append([str(day),*vals])
  if len(rows)<2:raise ValueError()
  file.write_text(json.dumps(rows))
  return rows

def seasons(rows):
 months={}
 for d,o,h,l,c,v in rows:months[d[:7]]=c
 out={}
 for m,p in months.items():
  y,k=map(int,m.split('-'))
  prev=months.get(f'{y-int(k==1)}-{k-1 or 12:02}')
  if prev:out.setdefault(y,[None]*12)[k-1]=100*(p/prev-1)
 return out
import talib,numpy as np
from talib import abstract
library={}
for group,names in talib.get_function_groups().items():
 if group.startswith('Math'):continue
 for name in names:
  if name=='MAVP':continue
  f=abstract.Function(name)
  library[name]=[group,f.info['display_name'],f.parameters.get('timeperiod')]

def studies(rows,names):
 inputs={k:np.array([r[i] for r in rows],dtype=float) for i,k in enumerate(['date','open','high','low','close','volume']) if i}
 result=[]
 for spec in names:
  name,_,period=spec.partition(':')
  if name not in library:raise ValueError()
  f=abstract.Function(name)
  if period:
   if library[name][2] is None or not 2<=int(period)<=250:raise ValueError()
   f.set_parameters({'timeperiod':int(period)})
  if f.lookback>=len(rows):raise ValueError('Insufficient history')
  outputs=f(inputs)
  if not isinstance(outputs,(list,tuple)):outputs=[outputs]
  for label,values in zip(f.output_names,outputs):
   result.append([spec+(' '+label if len(outputs)>1 else ''),library[name][0] in ('Overlap Studies','Price Transform') and name!='HT_TRENDMODE',[round(float(x),6) if np.isfinite(x) else None for x in values]])
 return result
def studio(symbol,query):
 names=query.split(',') if query else []
 if len(names)>5:raise ValueError()
 rows=prices(symbol)
 return dict(rows=rows,library=library,studies=studies(rows,names),seasons=seasons(rows))
