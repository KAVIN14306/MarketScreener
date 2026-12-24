"""Local Windows login entry point. No browser or trades are initiated here."""
from pathlib import Path
import json, os, socket, subprocess, sys

root = Path(__file__).resolve().parent
os.chdir(root)
cache = root / 'cache'


def launch(script, args, logfile):
    with (cache / logfile).open('ab') as log:
        subprocess.Popen([str(Path(sys.executable).with_name('python.exe')), script, *args],
                         stdin=subprocess.DEVNULL, stderr=log, stdout=log,
                         creationflags=subprocess.CREATE_NO_WINDOW)


if __name__ == '__main__':
    with socket.socket() as sock:
        if sock.connect_ex(('127.0.0.1',8765)) != 0:
            launch('server.py', [], 'orbit_start.log')
    status = max(cache.glob('oi5status_????????.json'), default=None)
    if status:
        d = json.loads(status.read_bytes())
        day = d['day']
        if d['status']=='Running' and day.isdigit() and not (cache/('oi5stop_'+day)).exists():
            launch('option_samples.py', [day], 'oi_login.log')
