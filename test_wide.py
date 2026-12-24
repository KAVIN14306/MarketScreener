import unittest,datetime as dt
import seasonal as s,intraday_oi as oi
from unittest.mock import patch

class SeasonalTest(unittest.TestCase):
 def test_boundaries(self):
  today=dt.date(2026,1,10)
  months=list(s.months(today))
  self.assertEqual((months[0],months[-1]),(dt.date(2025,12,31),dt.date(2015,12,31)))
  m=2025*12+1
  data={m-1:{'A':20},m:{'A':25},m+2:{'A':15},m+12:{'A':19}}
  result=s.calculate(data,3,0,'A',today)
  self.assertEqual(result,[['A',1,1,100.0,25.0,25.0,25.0,25.0,0.0,[[2025,25.0]]]])
 def test_rolling(self):
  m=2026*12+12
  data={i:{'A':i} for i in range(m-40,m+1)}
  rows=s.calculate(data,3,0,'A',dt.date(2026,12,24))
  self.assertEqual(len(rows),12)
  self.assertTrue(all(r[2]==3 for r in rows))
  self.assertEqual(next(r for r in rows if r[1]==12)[9][-1][0],2025)
 def test_statistics(self):
  self.assertEqual(s.summarize([(1,-10),(2,0),(3,10)]),[3,33.3,0,0,-10,10,8.16])

class OITest(unittest.TestCase):
 def test_delta(self):
  a=['2026-12-29',100,1000,'10:01:00','2026-12-29',100,25,40,'10:01:01','10:01:00']
  b=['2026-12-29',102,980,'10:05:00','2026-12-29',100,29,47,'10:05:00','10:01:00']
  def check():return oi.compare({'rows':{'A':b}},{'A':a})[0][11:]
  self.assertEqual(check(),[2,-20,4,None,'Short covering'])
  b[5]=110
  self.assertIsNone(check()[2])
  b[0]='2027-01-27'
  self.assertEqual(check(),[None,None,None,None,'No baseline'])
 def test_quotes(self):
  q=dict(symbolToken='1',exchFeedTime='23-Dec-2026 15:30:00',ltp=90,opnInterest=100)
  with patch.object(oi.time,'sleep'),patch.object(oi.angel,'call',return_value={'data':{'fetched':[q]}}):
   self.assertEqual(oi.read_quotes(['1'],dt.date(2026,12,24)),{})
   self.assertEqual(oi.read_quotes(['1'],dt.date(2026,12,23))['1'][1],100)
 def test_nearest(self):
  r=dict(exch_seg='NFO',instrumenttype='FUTSTK',token='1',name='ABC',expiry='29DEC2026')
  f,o=oi.universe([r,dict(r,expiry='24NOV2026'),dict(r,expiry='25JAN2027',token='2')],dt.date(2026,12,24))
  self.assertEqual(f['ABC'][1],'1')

class LegacyTest(unittest.TestCase):
 def test_legacy_date(self):
  import zipfile,io,tempfile
  from pathlib import Path
  z=io.BytesIO()
  with zipfile.ZipFile(z,'w') as data:
   data.writestr('a.csv','SYMBOL,SERIES,CLOSE,TIMESTAMP\n'+''.join('A'+str(i)+',EQ,12.5,30-NOV-2016\n' for i in range(100))+'OLD,EQ,15,29-NOV-2016\n')
  with tempfile.TemporaryDirectory() as d,patch.object(s,'cache',Path(d)),patch.object(s,'pull',return_value=z.getvalue()),patch.object(s.time,'sleep'),patch.object(s,'save') as save:
   s.month_end(dt.date(2016,11,30))
   self.assertEqual(save.call_args.args[0],'season_201611.json')
   self.assertEqual(len(save.call_args.args[1]['rows']),100)
   self.assertNotIn('OLD',save.call_args.args[1]['rows'])
