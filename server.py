from market import *
import minute_store,mwpl
import nse_indices,option_samples,valuation,strike_oi,exchange_changes
import scheduled,oi_history,intraday_oi,seasonal
import annual,derivatives,minute_archive,clearing
import automation,research as datasets,alerts_tg
from stream import stream,ticks,flows
from greeks import estimate
from reports import report,replay
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit,parse_qs
import webbrowser
zone=dt.timezone(dt.timedelta(hours=5.5))
now=lambda:dt.datetime.now(zone)
path=cache/'market.json'
def refresh():
 while True:
  try:
   if not path.exists() or time.time()-path.stat().st_mtime>86400 or (now().weekday()<5 and 915<=int(now().strftime('%H%M'))<=1535):update()
  except Exception as e:print(type(e).__name__,flush=True)
  time.sleep(15 if 915<=int(now().strftime('%H%M'))<=1535 else 600)
def history(s):
 if not re.fullmatch('[A-Z0-9&-]{1,25}',s):raise ValueError()
 f=cache/('bars_'+s+'.json')
 if f.exists() and time.time()-f.stat().st_mtime<18000:return json.loads(f.read_bytes())
 end='today';rows={}
 for _ in range(5):
  z=bhav.call('get_stock_history',symbol=s,endDate=end,months=3)
  if not z.get('data'):break
  for x in z['data']:
   if x['series']=='EQ' and x['close']>0:rows[x['date']]=[x[k] for k in ('date','open','high','low','close','volume')]
  end=str(dt.date.fromisoformat(z['from_date'])-dt.timedelta(days=1))
  time.sleep(.18)
 result=sorted(rows.values())
 if result:save(f.name,result)
 return result
def options(s,expiry):
 m=master()
 contracts=[x for x in m if x['exch_seg']=='NFO' and x['instrumenttype'] in ('OPTIDX','OPTSTK') and x['name']==s]
 if not contracts:raise ValueError()
 token={'NIFTY':'99926000','BANKNIFTY':'99926009','FINNIFTY':'99926037','MIDCPNIFTY':'99926074','NIFTYNXT50':'99926013'}.get(s)
 if not token:token=next(x['token'] for x in m if x['exch_seg']=='NSE' and x['symbol']==s+'-EQ')
 dates=sorted({x['expiry'] for x in contracts if dt.datetime.strptime(x['expiry'],'%d%b%Y').date()>=now().date()},key=lambda v:dt.datetime.strptime(v,'%d%b%Y'))
 if expiry not in dates:expiry=dates[0]
 spot=quotes([token])[0]['ltp']
 chain={x['token']:[float(x['strike'])/100,x['symbol'][-2:],int(x['lotsize'])] for x in contracts if x['expiry']==expiry}
 ids=sorted(chain,key=lambda k:abs(chain[k][0]-spot))[:50]
 time.sleep(1.2)
 rows=[chain[x['symbolToken']]+[x['ltp'],x['opnInterest'],x['exchFeedTime']] for x in quotes(ids,'NFO')]
 return dict(tokens=[next(k for k in ids if chain[k]==v[:3]) for v in sorted(rows)],spot=spot,expiry=expiry,dates=dates,rows=[v+[estimate(spot,expiry,v)] for v in sorted(rows)])
def research(s,kind):
 if kind=='indices':return bhav.call('get_index_snapshot',date='today',filter='')['indices']
 if not re.fullmatch('[A-Z0-9&-]{1,25}',s):raise ValueError()
 today=now().date()
 if kind=='actions':return bhav.call('get_corporate_actions',symbol=s,fromDate=str(today-dt.timedelta(days=730)),toDate=str(today))['actions']
 token=next(x['token'] for x in master() if x['exch_seg']=='NSE' and x['symbol']==s+'-EQ')
 data=angel.call('get_candle_data',exchange='NSE',symboltoken=token,interval='FIVE_MINUTE',fromdate=str(today-dt.timedelta(days=7))+' 09:15',todate=now().strftime('%Y-%m-%d %H:%M'))['data']
 return [[x[0][:16].replace('T',' '),*x[1:6]] for x in data if x[0][:10]==data[-1][0][:10] and '09:15'<=x[0][11:16]<'15:30']
class Handler(BaseHTTPRequestHandler):
 def do_POST(self):
  host=self.headers.get('Host')
  if self.path not in ('/oi5-stop','/strike-request','/study','/scans','/rules','/paper-derivatives','/margin','/settlement','/backfill') or host not in ('127.0.0.1:8765','localhost:8765') or self.headers.get('Origin')!='http://'+host or self.headers.get('Content-Type')!='application/json':return self.send_error(403)
  try:
   n=int(self.headers['Content-Length'])
   if not 0<n<8192:raise ValueError()
   payload=json.loads(self.rfile.read(n))
   if self.path in ('/margin','/settlement','/backfill'):
    try:
     if self.path=='/backfill':
      if payload.get('stop'):minute_archive.cancel.set()
      else:minute_archive.start(payload)
      data=minute_archive.status()
     else:
      fn=clearing.margin if self.path=='/margin' else clearing.scenario
      data=json.dumps(fn(derivatives.catalog(derivatives.today()),payload),allow_nan=False).encode()
    except Exception:return self.send_error(400)
   elif self.path=='/paper-derivatives':
    try:
     derivatives.action(payload)
     data=derivatives.snapshot()
    except Exception:return self.send_error(400)
   elif self.path=='/oi5-stop':data=json.dumps(option_samples.stop(payload['date'])).encode()
   elif self.path=='/strike-request':data=json.dumps(strike_oi.enqueue(payload['s'],payload['expiry'])).encode()
   elif self.path=='/study':
    import studies
    data=json.dumps(studies.run(payload),allow_nan=False).encode()
   elif self.path=='/scans':data=scheduled.api(payload)
   else:data=automation.api(payload)
  except (ValueError,KeyError,TypeError,AttributeError,OverflowError):return self.send_error(400)
  self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(data)
 def do_GET(self):
  if self.headers.get('Host') not in ('127.0.0.1:8765','localhost:8765') or self.headers.get('Sec-Fetch-Site')=='cross-site':return self.send_error(403)
  u=urlsplit(self.path);name=u.path
  q=parse_qs(u.query);s=q.get('s',[''])[0]
  mime='application/json'
  try:
   if name=='/tick-progress':
    report_path=cache/'tick_progress.json'
    progress=json.loads(report_path.read_bytes()) if report_path.exists() else {}
    downloads=cache/'ticks-download.log'
    percents={}
    if downloads.exists():
     for line in downloads.read_text(errors='replace').splitlines():
      fields=line.split()
      if len(fields)==3 and fields[1].isdigit():
       try:percents[fields[0]]=min(99.9,max(0,float(fields[2])))
       except ValueError:continue
    for row in progress.get('rows',[]):
     row.append(100 if row[1]=='Complete' else percents.get(row[0],0))
    checkpoint=cache/'oi5status_20261224.json'
    if checkpoint.exists():
     job=json.loads(checkpoint.read_bytes())
     manifest=cache/'oi5plan_20261224.json'
     if manifest.exists():
      listed={row[-1] for row in json.loads(manifest.read_bytes())['todo']}
      job['saved']=sum(1 for f in cache.glob('oi5_20261224_*.json') if f.stem.split('_')[-1] in listed and f.stat().st_size>2)
     progress['oi']={k:job.get(k) for k in ['checked','total','saved','updated','status']}
     if job.get('status')=='Running' and time.time()-checkpoint.stat().st_mtime>180:progress['oi']['status']='No recent update'
    data=json.dumps(progress).encode()
   elif name=='/oi-audit':
    import csv
    audit_path=cache/'oi_audit_20261224.csv'
    with audit_path.open(newline='') as af:
     reader=csv.reader(af)
     head=next(reader)
     data=json.dumps(dict(head=head,rows=list(reader),updated=audit_path.stat().st_mtime)).encode()
   elif name=='/tick-supplement':
    data=(cache/'nifty_tick_supplement.csv').read_bytes()
    mime='text/csv'
   elif name=='/mwpl':data=json.dumps(mwpl.snapshot(),allow_nan=False).encode()
   elif name=='/day-baseline':
    from insights import day_baseline
    data=json.dumps(day_baseline(q['date'][0]),allow_nan=False).encode()
   elif name=='/opening-range':data=json.dumps(minute_store.opening_range(q.get('date',[''])[0],int(q.get('width',['15'])[0]))).encode()
   elif name=='/saved-minutes':data=json.dumps(minute_store.history(s,q.get('date',[''])[0])).encode()
   elif name=='/financial-reference':
    import heatmap
    data=json.dumps(heatmap.financial_snapshot()).encode()
   elif name=='/market-caps':
    import heatmap
    data=json.dumps(heatmap.snapshot()).encode()
   elif name=='/market-events':
    import market_events
    data=json.dumps(market_events.snapshot()).encode()
   elif name=='/nse-indices':data=json.dumps(nse_indices.snapshot(),allow_nan=False).encode()
   elif name=='/oi5-progress':data=json.dumps(option_samples.progress()).encode()
   elif name=='/oi5-series':data=json.dumps(option_samples.series(q['date'][0],s,q['expiry'][0],q['strike'][0])).encode()
   elif name=='/valuation':data=json.dumps(valuation.read(),allow_nan=False).encode()
   elif name=='/strike-history':data=json.dumps(strike_oi.history(s,q['expiry'][0],q.get('date',[''])[0],q.get('sample',[''])[0],q.get('base',['close'])[0]),allow_nan=False).encode()
   elif name=='/strike-list':data=json.dumps(strike_oi.menu()).encode()
   elif name=='/exchange-changes':data=json.dumps(exchange_changes.history(s)).encode()
   elif name=='/season-grid':data=json.dumps(seasonal.report(s,int(q['years'][0]),int(q['month'][0])),allow_nan=False).encode()
   elif name=='/oi-market':data=json.dumps(intraday_oi.history(q.get('date',[''])[0],s,q.get('base',['previous'])[0])).encode()
   elif name=='/scans':data=scheduled.api()
   elif name=='/contract-oi':data=json.dumps(oi_history.intraday(s,*[q[k][0] for k in ('expiry','date','strike','kind','frame')])).encode()
   elif name=='/oi-history':data=json.dumps(oi_history.series(s,q.get('expiry',[''])[0])).encode()
   elif name in ('/coverage','/participants','/regimes'):
    import lab_plus
    if name=='/coverage':result=lab_plus.coverage(s,q['expiry'][0],q['start'][0],q['end'][0])
    elif name=='/participants':result=lab_plus.flows(s)
    else:result=lab_plus.regimes(int(time.time()/3600))
    data=json.dumps(result,allow_nan=False).encode()
   elif name=='/backfill':data=minute_archive.status()
   elif name=='/contracts':data=json.dumps(derivatives.search(q['exchange'][0],q['kind'][0],s)).encode()
   elif name=='/contract-quote':data=json.dumps(derivatives.quote(derivatives.catalog(derivatives.today())[s])).encode()
   elif name=='/paper-derivatives':data=derivatives.snapshot()
   elif name=='/entry-quotes':data=json.dumps(minute_archive.entry_quotes(s,q['expiry'][0],q['date'][0],q['clock'][0])).encode()
   elif name=='/retry-status':
    retry_file=cache/'session_retry.json'
    data=retry_file.read_bytes() if retry_file.exists() else b'{}'
   elif name=='/minute-day':data=json.dumps(minute_archive.retrieve(s,q['expiry'][0],q['strike'][0],q['kind'][0],q['date'][0])).encode()
   elif name in ('/directory','/world'):
    from breadth import directory,global_markets
    data=json.dumps(directory() if name=='/directory' else global_markets()).encode()
   elif name=='/pulse':
    from pulse import pulse
    data=json.dumps(pulse(s),allow_nan=False).encode()
   elif name=='/studio':
    from studio import studio
    data=json.dumps(studio(s,q.get('ind',[''])[0],int(q.get('frame',['0'])[0])),allow_nan=False).encode()
   elif name=='/market':data=path.read_bytes()
   elif name in ('/actions','/indices','/intraday'):data=json.dumps(research(s,name[1:])).encode()
   elif name=='/report':data=json.dumps(report(s)).encode()
   elif name=='/replay':data=json.dumps(replay(s)).encode()
   elif name=='/desk':
    from insights import report as desk_report
    data=json.dumps(desk_report(s)).encode()
   elif name=='/annual':data=annual.snapshot(s)
   elif name=='/research':data=json.dumps(datasets.report_data(s)).encode()
   elif name=='/expired':data=json.dumps(datasets.expired(s,q['expiry'][0],int(q['days'][0]))).encode()
   elif name=='/telegram':data=json.dumps(dict(paired=alerts_tg.location.exists(),status=alerts_tg.status)).encode()
   elif name=='/rules':data=automation.api()
   elif name=='/ticks':data=json.dumps(ticks([v for v in s.split(',') if re.fullmatch('[A-Z0-9&-]{1,25}',v)])).encode()
   elif name=='/flows':data=json.dumps(flows()).encode()
   elif name=='/history':data=json.dumps(history(s)).encode()
   elif name=='/options':data=json.dumps(options(s,q.get('expiry',[''])[0])).encode()
   elif name=='/quotes':
    d=json.loads(path.read_bytes())
    data=json.dumps({a[0]:[a[1],a[10]] for a in d['rows'] if a[11]=='Angel One'}).encode()
   elif name in ('/','/recordings.js','/heatmap.js','/events.js','/strikes.js','/wide.js','/studio.js','/portfolio.js','/radar.js','/derivatives.js','/clearing.js','/plus.js','/pulse.js','/strategy.js','/bots.js','/insights.js','/research.js','/index.html','/app.js','/pro.js','/quotes.js'):
    f=root/('index.html' if name=='/' else name[1:])
    data=f.read_bytes();mime='text/html' if f.suffix=='.html' else 'text/javascript'
   else:return self.send_error(404)
  except Exception as e:
   print(type(e).__name__,flush=True)
   return self.send_error(503)
  self.send_response(200);self.send_header('Content-Type',mime+'; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
if __name__=='__main__':
 srv=ThreadingHTTPServer(('127.0.0.1',8765),Handler)
 threading.Thread(target=valuation.run,daemon=True).start()
 threading.Thread(target=strike_oi.run,daemon=True).start()
 threading.Thread(target=mwpl.run,daemon=True).start()
 threading.Thread(target=exchange_changes.run,daemon=True).start()
 threading.Thread(target=intraday_oi.run,daemon=True).start()
 threading.Thread(target=seasonal.run,daemon=True).start()
 threading.Thread(target=scheduled.run,daemon=True).start()
 threading.Thread(target=oi_history.run,daemon=True).start()
 threading.Thread(target=derivatives.run,daemon=True).start()
 threading.Thread(target=annual.update,daemon=True).start()
 threading.Thread(target=alerts_tg.notify,daemon=True).start()
 threading.Thread(target=automation.run,daemon=True).start()
 threading.Thread(target=minute_store.run,daemon=True).start()
 threading.Thread(target=stream,daemon=True).start()
 threading.Thread(target=refresh,daemon=True).start()
 if '--open' in sys.argv:webbrowser.open('http://127.0.0.1:8765/')
 srv.serve_forever()

