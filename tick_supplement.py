"""Conservative research supplement from Kaggle vaibhav9401/nifty-raw-ticks-YYYY-MM-DD."""
import csv,datetime as dt,sys,json,time,zlib
from pathlib import Path
from collections import defaultdict
from minute_archive import contracts,fetch,validate,cache

def recover(day):
    import duckdb
    f=cache/('ticks_'+day+'.csv.gz')
    complete=f.exists()
    if not complete:f=f.with_suffix('.part')
    if not f.exists():return [],0,None,0
    data=f.read_bytes()
    parts=[]
    while data:
        doc=zlib.decompressobj(31)
        parts.append(doc.decompress(data))
        data=doc.unused_data
    raw=b''.join(parts)
    if not raw:return [],0,None,0
    if complete and not doc.eof:raise ValueError('Incomplete gzip')
    mapping=duckdb.execute("""select instrument_token,exchange_token,strike,instrument_type,lot_size
          from read_parquet(?) where name='NIFTY' and segment='NFO-OPT' and expiry='2026-12-22'""",
          [str(cache/('tokens_'+day+'.parquet'))]).fetchall()
    refs={(r['FinInstrmId'],float(r['StrkPric']),r['OptnTp'],int(float(r['NewBrdLotQty']))):r
          for r in contracts(dt.date.fromisoformat(day)) if r['TckrSymb']=='NIFTY' and r['XpryDt']=='2026-12-22'}
    targets={}
    for token,exchange,strike,kind,lot in mapping:
        r=refs.get((str(exchange),strike,kind,lot))
        if not r:continue
        original=fetch(r,offline=True).get('rows',[])
        if not 0<len(original)<min(375,int(r['TtlNbOfTxsExctd'])):continue
        targets[str(token)]=(r,{x[0] for x in original},lot)
    previous={};buckets=defaultdict(list);bad=set()
    last=''
    for line in raw[:raw.rfind(b'\n')].decode().splitlines():
        token,t,px,qty,vol,exchange=line.split(',')
        if token not in targets:continue
        r,old,lot=targets[token]
        stamp=(dt.datetime.fromisoformat(t)+dt.timedelta(minutes=330)).strftime('%Y-%m-%d %H:%M')
        last=max(last,stamp)
        delta=int(vol)-previous.get(token,0)
        previous[token]=int(vol)
        if stamp in old or stamp[:10]!=day or not '09:15'<=stamp[11:]<'15:30':continue
        key=(token,stamp)
        if delta!=int(qty) or delta<=0 or delta%lot or exchange<t:bad.add(key)
        buckets[key].append((float(px),delta))
    print('observed',day,last,'gap hits',len(buckets),'uncertain',len(bad),flush=True)
    result=defaultdict(list)
    for (token,stamp),observations in buckets.items():
        if (token,stamp) in bad or (not complete and stamp>=last):continue
        r,old,lot=targets[token]
        prices=[x[0] for x in observations]
        bar=[stamp,prices[0],max(prices),min(prices),prices[-1],sum(x[1] for x in observations)//lot]
        try:validate([bar],r)
        except ValueError:continue
        result[token].append(['NIFTY','2026-12-22',int(float(r['StrkPric'])),r['OptnTp'],lot,*bar])
    rows=[]
    for token,values in result.items():
        r,old,_=targets[token]
        if len(values)+len(old)<=int(r['TtlNbOfTxsExctd']):rows.extend(values)
    return sorted(rows),len(targets),last,len(buckets)

def write(days):
    output=cache/'nifty_tick_supplement.csv'
    temp=output.with_suffix('.tmp')
    allrows=[];progress=[]
    for day in days:
        rows,n,last,hits=recover(day)
        complete=(cache/('ticks_'+day+'.csv.gz')).exists()
        progress.append([day,'Complete' if complete else 'Reading' if last else 'Waiting',last[-5:] if last else None,n,hits,len(rows)])
        print(day,n,len(rows),flush=True)
        allrows.extend(rows)
    with temp.open('w',newline='') as f:
        w=csv.writer(f)
        w.writerow('symbol,expiry,strike,type,lot,timestamp,open,high,low,close,volume'.split(','))
        w.writerows(sorted(allrows))
    temp.replace(output)
    status=cache/'tick_progress.json'
    tmp=status.with_suffix('.tmp')
    tmp.write_text(json.dumps(dict(rows=progress,updated=time.time(),added=len(allrows))))
    tmp.replace(status)
    return all(r[1]=='Complete' for r in progress)

if __name__=='__main__':
    sys.path.insert(0,str(cache/'reader'))
    days=['2026-12-'+str(n) for n in (16,17,18,21,22)]
    previous=None;changed=time.monotonic()
    while True:
        current=[(f.name,f.stat().st_size) for f in sorted(cache.glob('ticks_*.csv.*')) if f.exists()]
        if current!=previous:
            changed=time.monotonic()
            try:
                if write(days):break
                previous=current
            except (OSError,ValueError,zlib.error) as e:print(type(e).__name__,flush=True)
        if '--watch' not in sys.argv:break
        if time.monotonic()-changed>3600 and '--persistent' not in sys.argv:break
        time.sleep(180)
