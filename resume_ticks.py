"""Resume compressed snapshots by locating the last preserved trade in a verified HTTP range."""
from public_ticks import root,url
import time,requests,json,zlib,gzip,concurrent.futures,os

def resume(day):
    path=root/('ticks_'+day+'.csv.gz')
    if path.exists():return
    part=path.with_suffix('.part')
    raw=b''
    if part.exists():
        data=part.read_bytes()
        chunks=[]
        while data:
            doc=zlib.decompressobj(31)
            chunks.append(doc.decompress(data))
            data=doc.unused_data
        raw=b''.join(chunks)
        raw=raw[:raw.rfind(b'\n')+1]
    seen={}
    last=None
    for line in raw.splitlines():
        cols=line.split(b',')
        if len(cols)!=6:raise ValueError('Invalid checkpoint')
        seen[int(cols[0])]=int(cols[4])
        last=line
    n=raw.count(b'\n')
    logfile=root/'ticks-download.log'
    logs=logfile.read_text().splitlines() if logfile.exists() else []
    checkpoints=[float(p[2]) for p in (l.split() for l in logs) if len(p)==3 and p[0]==day and p[1].isdigit() and int(p[1])<=n]
    base=max(0,max(checkpoints,default=0)-1)
    endpoint=url.format(day)+'jsonl'
    with requests.get(endpoint,headers={'Range':'bytes=0-1023'},stream=True,timeout=50) as probe:
        if probe.status_code!=206:raise ValueError('Range unavailable')
        size=int(probe.headers['Content-Range'].split('/')[-1])
        tag=probe.headers.get('ETag')
    start=int(size*base/100)
    pending=b''
    writer=None
    try:
        while start<size:
            end=min(size-1,start+16*1024*1024-1)
            for attempt in range(5):
                try:
                    r=requests.get(endpoint,headers={'Range':f'bytes={start}-{end}'},timeout=100)
                    if r.status_code!=206 or r.headers.get('Content-Range')!=f'bytes {start}-{end}/{size}' or len(r.content)!=end-start+1 or (tag and r.headers.get('ETag')!=tag):raise ValueError('Range mismatch')
                    break
                except (requests.RequestException,ValueError):
                    if attempt==4:raise
                    time.sleep(5*(attempt+1))
            lines=(pending+r.content).split(b'\n')
            pending=lines.pop()
            if start and start==int(size*base/100):lines=lines[1:]
            if end==size-1 and pending:lines.append(pending)
            for item in lines:
                if b'"last_trade_time": "' not in item:continue
                tick=json.loads(item.split(b', "depth":')[0]+b'}') if b', "depth":' in item else json.loads(item)
                t=tick['last_trade_time']
                if not t.startswith(day):continue
                token=tick['instrument_token'];volume=tick.get('volume_traded',0)
                if not volume:continue
                line=','.join(map(str,[token,t,tick['last_price'],tick['last_traded_quantity'],volume,tick['exchange_timestamp']])).encode()
                if last:
                    if line==last:last=None
                    continue
                if volume<=seen.get(token,0):continue
                if writer is None:
                    tmp=part.with_suffix('.resume')
                    with gzip.open(tmp,'wb',compresslevel=1) as f:f.write(raw)
                    os.replace(tmp,part)
                    writer=gzip.open(part,'ab',compresslevel=1)
                seen[token]=volume
                writer.write(line+b'\n');n+=1
            start=end+1
            if writer:writer.flush()
            if not last:
                with (root/'ticks-download.log').open('a') as log:print(day,n,round(start*100/size,1),file=log)
            elif start>size*(base+8)/100:raise ValueError('Last trade not located')
    finally:
        if writer:writer.close()
    if last or not n:raise ValueError('No matching trades')
    part.replace(path)
    print(day,'complete',n,flush=True)

def worker(day):
    try:
        resume(day)
        return True
    except requests.RequestException as e:
        print(day,type(e).__name__,flush=True)
        return False
    except Exception as e:
        print(day,type(e).__name__,str(e)[:85],flush=True)
        return True
if __name__=='__main__':
    days=['2026-12-'+str(i) for i in (21,22,18,17,16)]
    delay=60
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        while days:
            results=list(pool.map(worker,days))
            days=[day for day,ok in zip(days,results) if not ok]
            if days:
                print('Network unavailable. Retrying',days,'in',delay,'seconds',flush=True)
                time.sleep(delay)
                delay=min(900,delay*2)
