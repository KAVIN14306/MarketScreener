import unittest,datetime as dt,tempfile,json
from pathlib import Path
from unittest.mock import patch
import scheduled as s,oi_history as oi

class ScanTest(unittest.TestCase):
 def test_condition(self):
  row=['ABC',80,1,None,100,2,0,0,0,80,55,'Breakout','Bull','Yes']
  rule=s.compile_rule('price above 70 and rs >= 80 AND breakout and stage 2 and ROE > 10')
  self.assertTrue(s.matches(row,{'ABC':['FY',15]},rule))
  self.assertFalse(s.matches(row,{},rule))
  self.assertFalse(s.matches(row,{'ABC':['FY',None]},rule))
  with self.assertRaises(ValueError):s.compile_rule('price > 5 or true')
 def test_alerts(self):
  j=dict(rule='price >= 50',symbols=['ABC'],events=[])
  data=dict(date='2026-12-21',rows=[['ABC',60],['XYZ',90]])
  s.record(j,data,{},1)
  s.record(j,data,{},2)
  self.assertEqual(len(j['events']),1)
  self.assertEqual(j['matches'],['ABC'])
  data['rows'][0][1]=30
  s.record(j,data,{},3)
  self.assertEqual(j['events'][0]['exited'],['ABC'])
 def test_manage(self):
  with patch.object(s,'jobs',{}),patch.object(s,'save'):
   book=json.loads(s.api(dict(action='create',minutes=15,rule='price > 1')))
   k=next(iter(book))
   self.assertFalse(json.loads(s.api(dict(action='toggle',id=k)))[k]['active'])
   self.assertTrue(json.loads(s.api(dict(action='now',id=k)))[k]['active'])
   self.assertEqual(json.loads(s.api(dict(action='remove',id=k))),{})
 def test_roll(self):
  with tempfile.TemporaryDirectory() as d,patch.object(oi,'cache',Path(d)):
   for day,expiry in [('20261221','2026-12-22'),('20261223','2026-12-29')]:
    (Path(d)/('oi_'+day+'.json')).write_text(json.dumps({'ABC':{expiry:[10,15,-1,2],'2027-01-01':[5,10,0,2]}}))
   self.assertEqual(oi.series('ABC','front')['rows'][1][1],'2026-12-29')
   self.assertEqual(oi.series('ABC')['rows'][0][2:6],[15,25,-1,4])
   self.assertEqual(oi.series('ABC')['gaps'],['2026-12-22'])
   self.assertEqual(len(oi.series('ABC','2026-12-22')['rows']),1)
 def test_inactive(self):
  row=dict(TradDt='2026-12-16',TckrSymb='ABC',XpryDt='2026-12-22',OptnTp='PE',OpnIntrst='100',ChngInOpnIntrst='-10',TtlTradgVol='0')
  self.assertEqual(oi.aggregate([row],dt.date(2026,12,16))['ABC']['2026-12-22'],[0,100,0,-10])
 def test_intraday(self):
  import zipfile
  with tempfile.TemporaryDirectory() as d,patch.object(oi,'cache',Path(d)),patch.object(oi,'save'),patch('feeds.angel.call') as call:
   with zipfile.ZipFile(Path(d)/'20261222','w') as z:
    z.writestr('day.csv','TradDt,TckrSymb,XpryDt,OptnTp,StrkPric,FinInstrmId\n2026-12-22,NIFTY,2026-12-22,CE,25500,58588\n')
   call.return_value={'data':[{'time':'2026-12-22T09:15:00+05:30','oi':123},{'time':'2026-12-21T09:15:00+05:30','oi':999}]}
   with patch.object(oi,'today',return_value=dt.date(2026,12,24)):
    self.assertEqual(oi.intraday('NIFTY','2026-12-22','2026-12-22',25500,'CE','5'),[('09:15',123)])
    self.assertEqual(call.call_args.kwargs['symboltoken'],'58588')
