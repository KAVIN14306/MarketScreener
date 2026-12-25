"""Audit five-minute coverage against the exact NSE contract plan and dated volume."""
import os,csv,io,json,zipfile,time,sys,datetime as dt
from collections import Counter
from option_samples import cache,sample_count,normalize,angel,save


def audit(day):
    plan=json.loads((cache/f'oi5plan_{day}.json').read_bytes())
    job=json.loads((cache/f'oi5status_{day}.json').read_bytes())
    assert len(plan['todo'])==job['total']
    with zipfile.ZipFile(cache/day) as z, z.open(z.namelist()[0]) as f:
        lookup={r['FinInstrmId']:r for r in csv.DictReader(io.TextIOWrapper(f,encoding='utf-8-sig')) if r['OptnTp'] in ('CE','PE')}
    existing={f.stem.split('_')[-1]:f for f in cache.glob('oi5_'+day+'_*.json')}
    rows=[]
    for i,(_,symbol,strike,side,token) in enumerate(plan['todo']):
        r=lookup[token]
        assert (r['TckrSymb'],float(r['StrkPric']),r['OptnTp'],r['XpryDt'])==(symbol,strike,side,plan['targets'][symbol])
        volume=int(float(r['TtlTradgVol']))
        count=sample_count(existing[token]) if token in existing else 0
        status='Full' if count==75 else 'Partial' if count else 'Pending' if i>=job['checked'] else 'Traded without samples' if volume else 'No trades or samples'
        rows.append([symbol,r['XpryDt'],strike,side,token,volume,r['OpnIntrst'],count,status])
    out=cache/f'oi_audit_{day}.csv'
    tmp=out.with_suffix(f'.{os.getpid()}.tmp')
    with tmp.open('w',newline='') as f:
        w=csv.writer(f)
        w.writerow(['Underlying','Expiry','Strike','Side','Token','NSE volume','Closing OI','Samples','Coverage'])
        w.writerows(rows)
    tmp.replace(out)
    print(job['status'],job['checked'],Counter(r[-1] for r in rows),sum(r[-2] for r in rows),flush=True)
    return job,rows


if __name__=='__main__':
    day='20261224'
    job,rows=audit(day)
    if '--retry' in sys.argv:
        date=dt.datetime.strptime(day,'%Y%m%d').strftime('%Y-%m-%d')
        for row in rows:
            if row[-1]!='Traded without samples':continue
            token=row[4]
            name='oi5_'+day+'_'+token+'.json'
            if (cache/name).exists():continue
            if (cache/('oi5stop_'+day)).exists():break
            time.sleep(5)
            reply=angel.call('get_oi_data',exchange='NFO',symboltoken=token,interval='FIVE_MINUTE',fromdate=date+' 09:15',todate=date+' 15:30')
            if reply.get('error')=='Invalid Bad Request':
                print(token,'rejected',flush=True)
                continue
            if reply.get('error'):
                print('Broker error, stopping retry',flush=True)
                break
            try:points=normalize(day,reply.get('data') or [])
            except (KeyError,ValueError,TypeError):
                print('Invalid response',token,flush=True)
                continue
            if points and not (cache/name).exists():save(name,points)
            print(token,len(points),flush=True)
        job,rows=audit(day)
    if '--follow' in sys.argv:
        while job['status']=='Running':
            time.sleep(90)
            job,rows=audit(day)
            if time.time()-(cache/f'oi5status_{day}.json').stat().st_mtime>300:break
