import datetime as dt
import json
import math
import threading
import time
import requests
from feeds import cache, save
from research import zone

lock = threading.Lock()


def extract(data):
    caps = {}
    for row in data['data']:
        name, cap, currency = row['d']
        if (row['s'] == 'NSE:' + name and currency == 'INR' and
                isinstance(cap, (int, float)) and math.isfinite(cap) and cap > 0):
            caps[name] = cap
    return caps


def snapshot():
    with lock:
        path = cache / 'heatmap_caps.json'
        if path.exists() and time.time() - path.stat().st_mtime < 21600:
            return json.loads(path.read_bytes())
        try:
            payload = {'filter': [{'left': key, 'operation': 'equal', 'right': value}
                                  for key, value in [('exchange','NSE'), ('type','stock')]],
                       'columns': ['name','market_cap_basic','currency'], 'range': [0,5000]}
            response = requests.post('https://scanner.tradingview.com/india/scan', json=payload, timeout=15)
            response.raise_for_status()
            caps = extract(response.json())
            if not caps:
                raise ValueError()
            data = dict(caps=caps, note='TradingView total market cap · retrieved ' +
                        dt.datetime.now(zone).strftime('%d %b %Y %H:%M IST'))
            save(path.name, data)
            return data
        except (requests.RequestException, ValueError, KeyError, TypeError):
            if path.exists():
                data = json.loads(path.read_bytes())
                data['note'] = 'Stale · ' + data['note']
                return data
            return dict(caps={}, note='Market caps unavailable. Choose equal area.')
def financial_basis(raw):
    from annual import filename,results,lock as annual_lock
    with annual_lock:
        records=results.copy()
    raw={**{s:[None]*7 for s,a in records.items() if a},**raw}
    basis={}
    for s,values in raw.items():
        _,eps,equity,income,debt,revenue=values[:6]
        try:
            annual=(records[s] if s in records else json.loads(filename(s).read_bytes())) or {}
        except (OSError,ValueError):
            annual={}
        prior=annual.get('previous',{})
        current=annual.get('current',{})
        basis[s]=[eps,equity,prior.get('NetIncome'),current.get('NetIncome'),prior.get('OperatingRevenue'),annual.get('date'),current.get('StockholdersEquity'),prior.get('StockholdersEquity')]
        basis[s].extend([values[6] if len(values)>6 else None,income,current.get('OperatingRevenue')])
    return basis

def financial_snapshot():
    """Read public NSE ratios separately from primary filings."""
    with lock:
        path=cache/'financial_reference.json'
        if path.exists() and time.time()-path.stat().st_mtime<86400:
            cached=json.loads(path.read_bytes())
            if cached.get('version')==2:return cached
        columns=['name','type','currency','price_earnings_ttm','return_on_equity_fy','debt_to_equity_fy','total_revenue_yoy_growth_fy','net_income_yoy_growth_fy']
        columns+=['close','earnings_per_share_diluted_ttm','total_equity_fy','net_income_fy','total_debt_fy','total_revenue_fy','earnings_per_share_diluted_fy']
        try:
            r=requests.post('https://scanner.tradingview.com/india/scan',json={'filter':[{'left':'exchange','operation':'equal','right':'NSE'}],'columns':columns,'range':[0,10000]},timeout=25)
            r.raise_for_status()
            rows={};raw={}
            for item in r.json()['data']:
                s,kind,ccy,*values=item['d']
                if item['s']!='NSE:'+s or ccy!='INR' or kind not in ('stock','fund') or len(values)!=12:continue
                values=[v if type(v) in (float,int) and math.isfinite(v) else None for v in values]
                rows[s]=[kind]+values[:5]
                if kind=='stock':raw[s]=values[5:]
            if len(rows)<1000:raise ValueError()
            data=dict(version=2,rows=rows,basis=financial_basis(raw),retrieved=dt.datetime.now(zone).isoformat(timespec='minutes'))
            review=cache/'earnings_review.json'
            if review.exists():
                data['earningsReview']=json.loads(review.read_bytes())
            save(path.name,data)
            return data
        except (requests.RequestException,KeyError,TypeError,ValueError):
            if path.exists():return dict(json.loads(path.read_bytes()),stale=True)
            return dict(rows={},stale=True)
