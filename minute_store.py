"""Minute OHLC from received Angel One equity ticks. Times in IST."""
import datetime as dt
import math
import sqlite3
import threading
import time
from contextlib import closing
from feeds import cache

zone = dt.timezone(dt.timedelta(hours=5.5))
db = cache / 'orbit_minutes.sqlite'
lock = threading.Lock()
pending = {}
failure = ''


def record(symbol, ts, px):
    if not math.isfinite(px) or px <= 0:
        return
    t = dt.datetime.fromtimestamp(ts / 1000, zone)
    if t.weekday() >= 5 or not 555 <= t.hour * 60 + t.minute < 930:
        return
    key = (symbol, t.isoformat(' ', timespec='minutes')[:16])
    with lock:
        row = pending.setdefault(key, [px, px, px, px, ts])
        row[1] = max(row[1], px)
        row[2] = min(row[2], px)
        if ts >= row[4]:
            row[3:] = [px, ts]


def connect():
    con = sqlite3.connect(db, timeout=10)
    con.execute('CREATE TABLE IF NOT EXISTS candles(symbol TEXT, minute TEXT, o REAL,h REAL,l REAL,c REAL,stamp INTEGER,PRIMARY KEY(symbol,minute)) WITHOUT ROWID')
    return con


def flush():
    global failure
    with lock:
        batch = {key: tuple(values) for key, values in pending.items()}
    if not batch:
        return
    with closing(connect()) as con, con:
        con.executemany('''INSERT INTO candles VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(symbol,minute) DO UPDATE SET h=max(h,excluded.h),l=min(l,excluded.l),
        c=CASE WHEN excluded.stamp>=stamp THEN excluded.c ELSE c END,stamp=max(stamp,excluded.stamp)''',
                        [key + values for key, values in batch.items()])
    with lock:
        for key, values in batch.items():
            if tuple(pending[key]) == values:
                del pending[key]
    failure = ''


def run():
    global failure
    while True:
        time.sleep(10)
        try:
            flush()
        except sqlite3.Error as err:
            failure = type(err).__name__


def history(symbol, day):
    day = dt.date.fromisoformat(day) if day else dt.datetime.now(zone).date()
    with closing(connect()) as con:
        rows = con.execute('SELECT minute,o,h,l,c FROM candles WHERE symbol=? AND minute BETWEEN ? AND ? ORDER BY minute',
                           (symbol, str(day), str(day)+' 23:59')).fetchall()
        latest = con.execute('SELECT max(minute) FROM candles WHERE symbol=?',(symbol,)).fetchone()[0]
    return dict(rows=rows, day=str(day), latest=latest, error=failure, pending=len(pending))


def opening_range(day, width, now=None):
    """Scan complete opening windows using the last closed minute per stock."""
    if width not in (5, 15, 30):
        raise ValueError('Invalid opening interval')
    now = now or dt.datetime.now(zone)
    date = dt.date.fromisoformat(day) if day else now.date()
    start = dt.datetime.combine(date, dt.time(9,15), zone)
    fmt = '%Y-%m-%d %H:%M'
    first = start.strftime(fmt)
    end = (start+dt.timedelta(minutes=width)).strftime(fmt)
    until = min(now, start.replace(hour=15,minute=30)).strftime(fmt)
    rows = []
    excluded = 0
    with closing(connect()) as con:
        con.execute('CREATE INDEX IF NOT EXISTS by_minute ON candles(minute,symbol)')
        query = """WITH summary AS (
          SELECT symbol, count(CASE WHEN minute<?1 THEN 1 END) AS n,
          max(CASE WHEN minute<?1 THEN h END) AS top,
          min(CASE WHEN minute<?1 THEN l END) AS bottom, max(minute) AS last
          FROM candles WHERE minute>=?2 AND minute<?3 GROUP BY symbol)
          SELECT summary.symbol,n,top,bottom,last,c FROM summary JOIN candles
          ON candles.symbol=summary.symbol AND candles.minute=last ORDER BY summary.symbol"""
        for sym,n,high,low,last,close in con.execute(query,(end,first,until)):
            if n != width or last < end:
                excluded += 1
                continue
            side = 'Above' if close > high else 'Below' if close < low else 'Inside'
            rows.append([sym,side,high,low,close,last[-5:]])
    return dict(rows=rows, excluded=excluded, date=str(date))
