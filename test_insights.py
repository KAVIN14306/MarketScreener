import unittest
from insights import signals,change

class Signals(unittest.TestCase):
 def test_missing(self):
  row=signals([(1,2,1,2,5,0,None)])
  self.assertEqual(row[1:3],[None,None])
  self.assertEqual(row[4:11],[None]*7)
  self.assertIsNone(row[12])
 def test_trend(self):
  bars=[(x,x+1,x,x+1,10,x,50) for x in range(1,223)]
  row=signals(bars)
  self.assertEqual(row[4],1)
  self.assertEqual(row[7],change(223,160))
  self.assertEqual(row[9:13],[100,'Breakout','Bull','Yes'])
 def test_decline(self):
  bars=[(x,x,x-1,x-1,0,x,0) for x in range(300,70,-1)]
  row=signals(bars)
  self.assertIsNone(row[4])
  self.assertEqual(row[9:13],[0,'Breakdown','Bear','No'])
