import datetime as dt
import csv,io,zipfile,math,threading,time
from research import cache,base,pull,today

def parse_report(raw,day):
    result={}
    stamp=day.strftime('%d%m%Y')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        data=z.read('combineoi_'+stamp+'.csv').decode('utf-8-sig')
    for row in csv.DictReader(io.StringIO(data),skipinitialspace=True):
        if row['Date'].upper()!=day.strftime('%d-%b-%Y').upper():raise ValueError('Date mismatch')
        limit=int(row['MWPL'])
        eq=float(row['Future Equivalent Open Interest'])
        if not math.isfinite(eq) or eq<0 or limit<=0:raise ValueError('Invalid MWPL')
        result[row['ISIN']]=[row['NSE Symbol'],100*eq/limit,limit,eq,int(row['Open Interest']),row['Limit for Next Day'].strip()]
    if not result:raise ValueError('Empty file')
    return result

def snapshot():
    found=[]
    for d in sorted((dt.datetime.strptime(f.stem[-8:],'%d%m%Y').date() for f in cache.glob('combineoi_????????.zip')),reverse=True):
        try:items=parse_report((cache/d.strftime('combineoi_%d%m%Y.zip')).read_bytes(),d)
        except (ValueError,KeyError,zipfile.BadZipFile):continue
        found.append((str(d),items))
        if len(found)==2:break
    if not found:return dict(rows=[])
    prev=found[1][1] if len(found)>1 else {}
    rows=[]
    for isin,(s,p,m,e,o,t) in found[0][1].items():
        delta=round(p-prev[isin][1],2) if isin in prev else None
        rows.append([s,round(p,2),delta,t,m,round(e,2),o])
    return dict(rows=sorted(rows,key=lambda r:-r[1]),date=found[0][0],prior=found[1][0] if prev else None)

def run():
    while True:
        for i in range(8):
            d=today()-dt.timedelta(days=i)
            name=d.strftime('combineoi_%d%m%Y.zip')
            path=cache/name
            if d.weekday()>4 or path.exists():continue
            try:
                raw=pull(base+'archives/nsccl/mwpl/'+name)
                parse_report(raw,d)
                tmp=path.with_suffix('.tmp')
                tmp.write_bytes(raw)
                tmp.replace(path)
            except Exception as e:
                if getattr(getattr(e,'response',None),'status_code',None) in (403,429):break
            time.sleep(4)
        time.sleep(3600)
