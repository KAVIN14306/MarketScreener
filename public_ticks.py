"""Stream public December tick snapshots, retaining only traded updates locally."""
import requests, re, json, time, gzip, concurrent.futures
from pathlib import Path

root=Path('cache')
url='https://www.kaggle.com/api/v1/datasets/download/vaibhav9401/nifty-raw-ticks-{0}/{0}.'
def collect(day):
    dictionary=root/('tokens_'+day+'.parquet')
    if not dictionary.exists():
        res=requests.get(url.format(day)+'parquet',timeout=45)
        res.raise_for_status()
        if not res.content.startswith(b'PAR1') or not res.content.endswith(b'PAR1'):
            raise ValueError('Invalid instrument file')
        dictionary.write_bytes(res.content)
    file=root/('ticks_'+day+'.csv.gz')
    if file.exists():return
    tmp=file.with_suffix('.part')
    with requests.get(url.format(day)+'jsonl',stream=True,timeout=90) as response:
        response.raise_for_status()
        expected=int(response.headers['Content-Length'])
        if response.status_code!=200 or expected<10000000:raise ValueError('Unexpected response')
        seen={}
        n=0
        size=0
        with gzip.open(tmp,'wt',compresslevel=1) as out:
            for raw in response.iter_lines(chunk_size=262144):
                size+=len(raw)+1
                if b'"last_trade_time": "' not in raw:continue
                tick=json.loads(raw.split(b', "depth":')[0]+b'}') if b', "depth":' in raw else json.loads(raw)
                token=tick['instrument_token']
                volume=tick.get('volume_traded',0)
                if not volume or volume<=seen.get(token,0):continue
                seen[token]=volume
                t=tick['last_trade_time']
                if not t.startswith(day):continue
                print(token,t,tick['last_price'],tick['last_traded_quantity'],volume,tick['exchange_timestamp'],sep=',',file=out)
                n+=1
                if n%20000==0:print(day,n,round(size/expected*100,1),flush=True)
        if abs(size-expected)>1 or not n:raise ValueError('Incomplete file')
        tmp.replace(file)
        print(day,'complete',n,flush=True)

def download(day):
    for attempt in range(3):
        try:
            collect(day)
            return
        except Exception as err:
            print(day,type(err).__name__,flush=True)
            time.sleep(15*(attempt+1))
if __name__=='__main__':
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        list(pool.map(download,['2026-12-'+str(x) for x in (22,21,18,17,16)]))
