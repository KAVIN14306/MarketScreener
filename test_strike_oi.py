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
