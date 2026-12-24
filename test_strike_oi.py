import unittest
from unittest.mock import patch
import datetime as dt
import strike_oi as s
class StrikeTest(unittest.TestCase):
 def test_partial(self):
  d=s.calculate([[100,'CE',0,1,'11:00:00'],[100,'PE',None,None,None]],{})
  self.assertIsNone(d['pcr'])
  self.assertIsNone(d['maxPain'])
  self.assertEqual(d['received'],1)
  self.assertIsNone(d['rows'][0][6])
 def test_baseline(self):
  d=s.calculate([[100,'CE',4,2,'10:00:00'],[100,'PE',6,1,'10:02:00']],{(100,'CE'):(5,'10:00:00'),(100,'PE'):(3,'09:59:00')})
  self.assertEqual(d['pcr'],1.5)
  self.assertEqual(d['maxPain'],100)
  self.assertIsNone(d['rows'][0][2])
  self.assertEqual(d['rows'][0][7],3)
 def test_catalog(self):
  x=dict(exch_seg='NFO',instrumenttype='OPTIDX',name='NIFTY',symbol='NIFTY100CE',token='1',expiry='29DEC2026',strike='10000')
  d=s.catalog([x,dict(x,token='2',expiry='22DEC2026')],dt.date(2026,12,24))
  self.assertEqual(d['NIFTY']['2026-12-29'],{'1':[100,'CE']})
  self.assertEqual(len(d['NIFTY']),1)
 def test_rotation(self):
  from pathlib import Path
  book={'A':{'2026-12-29':{}},'Z':{'2026-12-29':{}},'B':{'2026-12-29':{}}}
  with patch.object(s,'last_seen',return_value={(k,'2026-12-29'):Path('strikeoi_'+k+'_2026-12-29_20261224_'+t+'.json') for k,t in [('A','150000'),('B','123000')]}):
   self.assertEqual([x[0] for x in s.rotation(book)],['Z','B','A'])
 def test_trade_limits(self):
  from lab_plus import limits
  self.assertEqual(limits(4,2),[4,371,2])
  self.assertEqual(limits(500,375),[500,0,0])
  self.assertEqual(limits(None,2),[None,None,None])
