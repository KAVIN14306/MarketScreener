import json,urllib.request as http, concurrent.futures as cf,datetime as dt,pathlib
groups={'Indices':'^NSEI ^NSEBANK ^BSESN ^INDIAVIX','Banking':'HDFCBANK ICICIBANK AXISBANK SBIN KOTAKBANK INDUSINDBK BANKBARODA','Technology':'INFY TCS HCLTECH TECHM WIPRO PERSISTENT','Auto':'MARUTI M&M EICHERMOT HEROMOTOCO BOSCHLTD','Energy':'RELIANCE ONGC NTPC POWERGRID COALINDIA BPCL','Healthcare':'SUNPHARMA CIPLA DRREDDY APOLLOHOSP DIVISLAB','Consumer':'ITC HINDUNILVR TITAN NESTLEIND BRITANNIA TRENT','Metals':'TATASTEEL JSWSTEEL HINDALCO','Finance':'BAJFINANCE BAJAJFINSV SHRIRAMFIN HDFCLIFE SBILIFE','Industrials':'LT BEL ADANIENT ADANIPORTS ULTRACEMCO GRASIM BHARTIARTL'}
def fetch(item):
 s,g=item
 try:
  ticker=s if s.startswith('^') else s+'.NS'
  req=http.Request('https://query1.finance.yahoo.com/v8/finance/chart/'+ticker+'?range=2y&interval=1d',headers={'User-Agent':'Mozilla/5.0'})
  x=json.load(http.urlopen(req,timeout=30))['chart']['result'][0]
  q=x['indicators']['quote'][0]
  rows=[[str(dt.datetime.fromtimestamp(t+19800,dt.timezone.utc).date()),*[round(q[k][i] or 0,2) for k in ('open','high','low','close','volume')]] for i,t in enumerate(x['timestamp']) if q['close'][i] and q['open'][i]]
  if len(rows)>220:return [s,g,rows]
 except Exception as e: print(s,str(e)[:65],flush=True)
if __name__=='__main__':
 with cf.ThreadPoolExecutor(4) as pool:
  data=list(filter(bool,pool.map(fetch,[(s,g) for g,v in groups.items() for s in v.split()])))
 print(len(data),'series')
 if len(data)==sum(len(v.split()) for v in groups.values()):
  path=pathlib.Path('quotes.js')
  path.with_suffix('.tmp').write_text('window.quotes='+json.dumps(data,separators=(',',':')))
  path.with_suffix('.tmp').replace(path)

