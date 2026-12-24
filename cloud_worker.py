"""Private cloud recorder. No public listener, order interface or Windows bridge."""
import datetime as dt
import os
import signal
import threading
import time
from pathlib import Path
import minute_store
import stream


def broker_session():
    import logging
    logging.disable(logging.CRITICAL)
    import pyotp
    from SmartApi import SmartConnect
    key = os.environ['ANGEL_API_KEY']
    client = os.environ['ANGEL_CLIENT_ID']
    api = SmartConnect(api_key=key)
    result = api.generateSession(client, os.environ['ANGEL_PIN'],
                                 pyotp.TOTP(os.environ['ANGEL_TOTP_SECRET']).now())
    if not result.get('status'):
        raise ConnectionError('Broker login unavailable')
    return {'Authorization': result['data']['jwtToken'], 'x-api-key': key,
            'x-client-code': client, 'x-feed-token': api.getfeedToken()}


def main():
    mount = Path(os.getenv('ORBIT_DATA_DIR') or os.environ['RAILWAY_VOLUME_MOUNT_PATH'])
    if mount != Path('/data') or not mount.is_dir():
        raise RuntimeError('Mount a persistent volume at /data')
    for key in ('ANGEL_API_KEY','ANGEL_CLIENT_ID','ANGEL_PIN','ANGEL_TOTP_SECRET'):
        if not os.getenv(key):
            raise RuntimeError('Missing sealed variable ' + key)
    minute_store.db = mount / 'orbit_minutes.sqlite'
    minute_store.history('RELIANCE','')
    stop = threading.Event()
    signal.signal(signal.SIGTERM, lambda *_: stop.set())
    stream.session = broker_session
    threading.Thread(target=minute_store.run, daemon=True).start()
    started = None
    while not stop.is_set():
        now = dt.datetime.now(minute_store.zone)
        if started and started != now.date():
            minute_store.flush()
            os.execv(os.sys.executable, [os.sys.executable, '-u', __file__])
        if not started and now.weekday()<5 and 910 <= now.hour*100+now.minute < 1531:
            started = now.date()
            threading.Thread(target=stream.stream,daemon=True).start()
        print('IST',now.isoformat(timespec='minutes'),'connected',stream.ticks([])['connected'],
              'buffered',len(minute_store.pending),'storage',minute_store.failure or 'ready',flush=True)
        stop.wait(60)
    minute_store.flush()


if __name__ == '__main__':
    main()
