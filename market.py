from feeds import *
import urllib.request,os
def master():
 p=cache/'master.json'
 if not p.exists() or time.time()-p.stat().st_mtime>86400:
  try:
   raw=urllib.request.urlopen('https://margincalculator.angelone.in/OpenAPI_File/files/OpenAPIScripMaster.json',timeout=75).read()
   if len(json.loads(raw))>10000:p.write_bytes(raw)
  except Exception:
   if not p.exists():raise
 return json.loads(p.read_bytes())
def quotes(tokens,exchange='NSE'):
 return angel.call('get_market_quote',mode='FULL',exchange=exchange,symboltoken=','.join(tokens))['data']['fetched']
def update():
 m=master()
 t={x['symbol'][:-3]:x['token'] for x in m if x['exch_seg']=='NSE' and x['symbol'].endswith('-EQ')}
 p=cache/'universe.json'
 if not p.exists() or time.time()-p.stat().st_mtime>900:
  try:universe()
  except Exception:pass
 raw=json.loads(p.read_text()) if p.exists() else {}
 data={}
 for s,x in raw.items():
  data[s]=[s,x['lastTradedPrice'],x['perChange'],x['openPrice'],x['highPrice'],x['lowPrice'],x['volume'],x['fiftyTwoWeekHigh'],x['fiftyTwoWeekLow'],x['perChange30d'],x['latestTimestamp'],'NSE',x['preClosePrice']]
 for s in t:data.setdefault(s,[s]+[None]*10+['Unavailable',None])
 ids=list(t.values())
 count=0
 for i in range(0,len(ids),50):
  try:
   for x in quotes(ids[i:i+50]):
    s=x['tradingSymbol'][:-3]
    if s not in t or not x.get('ltp') or not x.get('exchFeedTime'):continue
    old=data[s]
    data[s]=[s,x['ltp'],x['percentChange'],x['open'],x['high'],x['low'],x['tradeVolume'],x.get('52WeekHigh') or old[7],x.get('52WeekLow') or old[8],old[9],x['exchFeedTime'],'Angel One',x['close'],x.get('avgPrice'),x.get('lowerCircuit'),x.get('upperCircuit')]
    count+=1
  except Exception as e:print(type(e).__name__,flush=True)
  if i%500==0:print(i,count,flush=True)
  time.sleep(1.15)
 print('total,broker',len(data),count,flush=True)
 if count or not (cache/'market.json').exists():save('market.json',dict(rows=list(data.values()),updated=time.time(),broker=count,nse=len(raw)))
if __name__=='__main__':update()
