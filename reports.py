from stream import *
reports={'Announcements':('corporate-announcements?index=equities','an_dt symbol desc attchmntText'),'Calendar':('event-calendar','date symbol company purpose bm_desc'),'IPO':('ipo-current-issue','companyName issueStartDate issueEndDate issuePrice status segment'),'Pre-open':('market-data-pre-open?key=NIFTY','symbol previousClose lastPrice pChange totalTurnover lastUpdateTime')}
def report(k):
 url,fields=reports[k]
 file=cache/(k+'.json')
 if file.exists() and time.time()-file.stat().st_mtime<900:return json.loads(file.read_bytes())
 req=Request('https://www.nseindia.com/api/'+url,headers={'User-Agent':'Mozilla/5.0'})
 items=json.load(urlopen(req,timeout=25))
 if k=='Pre-open':items=[x['metadata'] for x in items['data']]
 result=dict(fields=fields.split(),rows=[[str(x.get(f) or '—')[:500] for f in fields.split()] for x in items],timestamp=time.time())
 if result['rows']:save(file.name,result)
 return result
if __name__=='__main__':
 import concurrent.futures
 def check(k):
  try:
   r=report(k);print(k,len(r['rows']),str(r['rows'][:1])[:150],flush=True)
  except Exception as e:print(k,type(e).__name__)
 with concurrent.futures.ThreadPoolExecutor(3) as pool:list(pool.map(check,reports))
def replay(token):
 if not token.isdigit() or not any(x['token']==token and x['instrumenttype']=='OPTIDX' and x['name'] in ('NIFTY','BANKNIFTY') for x in master()):raise ValueError()
 now=dt.datetime.now(dt.timezone(dt.timedelta(hours=5.5)))
 for days in (7,1):
  result=angel.call('get_candle_data',exchange='NFO',symboltoken=token,interval='FIVE_MINUTE',fromdate=str(now.date()-dt.timedelta(days=days))+' 09:15',todate=now.strftime('%Y-%m-%d %H:%M'))
  rows=result.get('data')
  if rows or '403' not in str(result.get('error')):break
 if not rows:raise ValueError('Candle history unavailable')
 return [[x[0][:16].replace('T',' '),*x[1:6]] for x in rows if '09:15'<=x[0][11:16]<'15:30']
