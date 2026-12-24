"""Paper-only margin estimates and terminal payoff scenarios."""
import datetime as dt,csv,io,zipfile,json,math
from feeds import angel,cache
from research import daily,today

# Rupees per quoted price point per contract. Reference sources in README.
POINTS=dict(ALUMINI=1000,ALUMINIUM=5000,COPPER=2500,COTTON=25,COTTONOIL=500,
 CRUDEOIL=100,CRUDEOILM=10,ELECDMBL=50,GOLD=100,GOLDGUINEA=1,GOLDM=10,
 GOLDPETAL=1,GOLDTEN=1,KAPAS=200,LEAD=5000,LEADMINI=1000,MCXBULLDEX=15,
 MCXMETLDEX=40,MENTHAOIL=360,NATGASLITE=500,NATGASMINI=250,NATURALGAS=1250,
 NICKEL=250,SILVER=30,SILVER100=10,SILVERM=5,SILVERMIC=1,STEELREBAR=5,
 SUNOIL=500,ZINC=5000,ZINCMINI=1000,CARDAMOM=100)

def point(c):
 return c['lot'] if c['exchange']=='NFO' else POINTS.get(c.get('name'))

def value(x,zero=False):
 v=float(x)
 if not math.isfinite(v) or v<0 or (not zero and v==0) or v>1e10:raise ValueError()
 return v

def position(c,d):
 lots=value(d['lots'])
 if not lots.is_integer() or lots>1000 or d['side'] not in (1,-1) or d['symbol']!=c['symbol']:raise ValueError()
 return int(lots)

def margin(catalog,d):
 product=d['product']
 if product not in ('CARRYFORWARD','INTRADAY') or not 1<=len(d['legs'])<=20:raise ValueError()
 basket=[]
 for leg in d['legs']:
  c=catalog[leg['key']]
  qty=position(c,leg)*c['lot']
  basket.append(dict(exchange=c['exchange'],token=c['key'].split('-')[1],tradeType='BUY' if leg['side']==1 else 'SELL',qty=str(qty),price=str(value(leg['price'])),orderType='LIMIT',productType=product))
 r=angel.call('estimate_margin',positions=json.dumps(basket))
 if not r.get('success'):return dict(error='Broker estimate unavailable. Check contract, product and price.')
 data=r['data']
 return dict(total=value(data['totalMarginRequired'],True),components=data.get('marginComponents') or {},product=product,legs=len(basket))

def payoff(c,entry,reference,side,lots,fees,multiplier):
 p=value(reference);entry=value(entry);fees=value(fees,True)
 option=c['kind'].startswith('OPT')
 factor=-1 if c['symbol'].endswith('PE') else 1
 exitprice=max(0,(p-value(c['strike']))*factor) if option else p
 units=side*lots*value(multiplier)
 physical=c['kind'] in ('OPTSTK','FUTSTK')
 shares=units*factor if physical and (not option or exitprice>0) else 0
 return dict(reference=p,exit=exitprice,net=round((exitprice-entry)*units-fees,2),shares=shares,
  deliveryCash=round(-shares*(c['strike'] if option else p),2),point=multiplier)

def scenario(catalog,d):
 c=catalog[d['key']]
 lots=position(c,d)
 return payoff(c,d['price'],d['reference'],d['side'],lots,d['fees'],point(c) or d['point'])

def official(c):
 day=dt.date.fromisoformat(c['expiry'])
 if c['exchange']!='NFO' or day>=today():raise ValueError()
 daily(day)
 with zipfile.ZipFile(cache/day.strftime('%Y%m%d')) as z,z.open(z.namelist()[0]) as raw:
  for r in csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig')):
   if r['TradDt']!=c['expiry'] or r['XpryDt']!=c['expiry'] or r['TckrSymb']!=c['name'] or r['FinInstrmId']!=c['key'].split('-')[1]:continue
   if c['kind'].startswith('OPT') and (float(r['StrkPric'])!=c['strike'] or r['OptnTp']!=c['symbol'][-2:]):continue
   if int(float(r['NewBrdLotQty']))!=c['lot']:raise ValueError()
   return value(r['SttlmPric'])
 raise ValueError()
