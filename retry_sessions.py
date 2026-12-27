"""Retry partial options in single-session windows using NSE contract identities."""
import csv
import datetime as dt
import json
from feeds import cache, save
from minute_archive import contracts, fetch
from audit_minutes import audit


def recover():
    prior = cache / 'rechecked644.csv'
    with prior.open() as f:
        pending = {(r['Session'], float(r['Strike']), r['Type']): int(r['Bars'])
                   for r in csv.DictReader(f) if 0 < int(r['Bars']) < 375}
    expiry = '2026-12-22'
    work = []
    for day in sorted({x[0] for x in pending}):
        for r in contracts(dt.date.fromisoformat(day)):
            if r['TckrSymb'] == 'NIFTY' and r['XpryDt'] == expiry:
                key = day, float(r['StrkPric']), r['OptnTp']
                if key in pending:
                    work.append((key, r))
    assert len(work) == len(pending)
    state = dict(total=len(work), checked=0, added=0, errors=0, failures=[], status='Running')
    for (day, strike, side), r in sorted(work, key=lambda x: -pending[x[0]]):
        try:
            result = fetch(r, dict(start=day, end=day))
            rows = result['rows']
            state['added'] += len(rows) - pending[day, strike, side]
        except BlockingIOError:
            state['status'] = 'Rate limited'
            state['paused_at'] = [day, strike, side]
            break
        except (ValueError, KeyError, ConnectionError) as exc:
            state['errors'] += 1
            state['failures'].append([day, strike, side, type(exc).__name__])
        state['checked'] += 1
        state['updated'] = dt.datetime.now().isoformat(timespec='seconds')
        save('session_retry.json', state)
    else:
        state['status'] = 'Finished'
    save('session_retry.json', state)
    audit('NIFTY', expiry, '2026-12-16', expiry, prior, cache/'single_day_audit.csv')


if __name__ == '__main__':
    recover()
