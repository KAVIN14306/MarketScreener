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
