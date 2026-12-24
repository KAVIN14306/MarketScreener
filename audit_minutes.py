"""Verify a local archive against an earlier Orbit coverage export."""
import csv,datetime as dt
from lab_plus import coverage
from feeds import cache

def audit(symbol,expiry,start,end,prior,output):
 with prior.open(encoding='utf-8-sig') as f:
  before={(r['Session'],float(r['Strike']),r['Type']):int(r['Bars']) for r in csv.DictReader(f)}
 d=coverage(symbol,expiry,start,end)
 rows=d['rows']
 if set(before)!={tuple(r[:3]) for r in rows}:raise ValueError('Session sets differ')
 report=[]
 for r in rows:
  old=before[tuple(r[:3])]
  if old>r[3]:raise ValueError('Minute count decreased')
  report.append([*r,old,r[3]-old])
 with output.open('w',newline='') as f:
  w=csv.writer(f)
  w.writerow(['Session','Strike','Type','Bars','First IST','Last IST','NSE volume','Broker volume sum','Daily open','Daily high','Daily low','Daily close','Daily OI','OI change','NSE executions','Minimum idle minutes','Maximum extra traded minutes','Previous bars','Added bars'])
  w.writerows(report)
 print(dict(total=len(rows),daily=sum(None not in r[8:14] for r in rows),bars=sum(r[3] for r in rows),full=sum(r[3]==375 for r in rows),partial=sum(0<r[3]<375 for r in rows),missing=sum(not r[3] for r in rows),new=sum(r[-2]==0 and r[3]>0 for r in report),partial_improved=sum(0<r[-2]<375 and r[-1]>0 for r in report),added=sum(r[-1] for r in report),matching_volume=sum(r[6]==r[7] for r in rows)))

if __name__=='__main__':
 audit('NIFTY','2026-12-22','2026-12-16','2026-12-22',cache/'coverage_dec22.csv',cache/'reconciled_dec22.csv')
