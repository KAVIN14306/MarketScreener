import datetime as dt
import json, time, threading, requests
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
from feeds import cache, save
from research import zone, today
from market import master
from reports import report
from pulse import pulse

lock = threading.Lock()
host = 'economictimes.indiatimes.com'
rss = 'https://' + host + '/markets/rssfeeds/1977021501.cms'


def headlines(raw):
    if b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():
        raise ValueError('Invalid feed')
    for item in ET.fromstring(raw).iter('item'):
        link = item.findtext('link', '').strip()
        try:
            url = urlsplit(link)
            if url.scheme != 'https' or url.netloc != host:
                continue
            stamp = parsedate_to_datetime(item.findtext('pubDate', '')).astimezone(zone)
            yield [stamp.date().isoformat(), 'News', stamp.strftime('%H:%M IST'),
                   item.findtext('title', '').strip(), link]
        except (TypeError, ValueError, OverflowError):
            continue


def press():
    response = requests.get(rss, timeout=12, headers={'User-Agent':'Mozilla/5.0'})
    response.raise_for_status()
    rows = list(headlines(response.content))
    if not rows:
        raise ValueError('Empty feed')
    data = dict(rows=rows, timestamp=time.time())
    save('et_press.json', data)
    return data


def expiries(records):
    groups = defaultdict(set)
    for r in records:
        if r.get('exch_seg') == 'NFO' and r.get('expiry'):
            groups[r['expiry']].add(r['name'])
    for expiry, names in groups.items():
        try:
            date = dt.datetime.strptime(expiry, '%d%b%Y').date()
        except ValueError:
            continue
        yield [date.isoformat(), 'Expiry', str(len(names)) + ' NFO symbols',
               ', '.join(sorted(names)), '']


def calendar_rows(key, rows):
    if key == 'et_press':
        yield from rows
        return
    if key == 'master':
        yield from expiries(rows)
        return
    for row in rows:
        for idx in ([3,4] if key.startswith('pulse_') else [0]):
            try:
                day = dt.datetime.strptime(row[idx].split()[0], '%d-%b-%Y').date()
                if idx:
                    kind, symbol, detail = ('IPO opens' if idx == 3 else 'IPO closes'), row[0], row[1]
                elif key == 'Calendar':
                    kind, symbol, detail = 'Meeting', row[1], row[3] + ' · ' + row[2]
                else:
                    kind, symbol, detail = 'Disclosure', row[1], ' '.join(row[0].split()[1:]) + ' ' + row[2]
                yield [day.isoformat(), kind, symbol, detail, '']
            except (IndexError, ValueError, AttributeError):
                continue


def source(key):
    path = cache / (key + '.json')
    try:
        if key == 'master':
            data = dict(rows=master(), timestamp=path.stat().st_mtime)
        elif key == 'et_press':
            data = press()
        elif key.startswith('pulse_'):
            data = pulse(key[6:])
        else:
            data = report(key)
    except Exception:
        if not path.exists():
            return [], key + ' unavailable'
        saved = json.loads(path.read_bytes())
        data = dict(rows=saved, timestamp=path.stat().st_mtime) if key == 'master' else saved
        data['stale'] = True
    ts = data['timestamp']
    stale = data.get('stale') or time.time()-ts > (86400 if key == 'master' else 1800)
    return list(calendar_rows(key, data['rows'])), key + (' cached ' if stale else ' ') + dt.datetime.fromtimestamp(ts, zone).strftime('%d %b %H:%M')


def snapshot():
    with lock:
        path = cache / 'event_desk.json'
        if path.exists() and time.time()-path.stat().st_mtime < 900:
            return json.loads(path.read_bytes())
        rows, status = [], []
        with ThreadPoolExecutor(6) as pool:
            for result, note in pool.map(source, ['Calendar','Announcements','pulse_issues','pulse_upcoming','master','et_press']):
                rows.extend(result)
                status.append(note)
        for end in ['2026-04-08','2026-06-05','2026-08-05','2026-10-07','2026-12-04','2027-02-05']:
            rows.append([end,'Policy','RBI','MPC meeting ends (scheduled)','https://www.rbi.org.in/Scripts/FS_PressRelease.aspx?prid=62422'])
        for end in ['2027-01-27','2027-03-17','2027-04-28','2027-06-09','2027-07-28','2027-09-15','2027-10-27']:
            rows.append([end,'Policy','Fed','FOMC meeting ends (tentative US date)','https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'])
        data = dict(rows=sorted(set(map(tuple,rows))), status=status, today=today().isoformat())
        save(path.name,data)
        return data
