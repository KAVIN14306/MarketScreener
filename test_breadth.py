import unittest
from breadth import pain,extra

class Breadth(unittest.TestCase):
 def test_pain(self):
  self.assertIsNone(pain({100:[0,0]}))
  self.assertEqual(pain({90:[1,0],100:[100,100],110:[0,1]}),100)
 def test_delivery(self):
  bars=[(p,p+1,p-1,p,200,p-1,40) for p in range(1,254)]
  bars[-1]=(*bars[-1][:-1],95)
  avg,top,high,low,h,l,year,half=extra(bars)
  self.assertEqual([avg,top,high,low,h,l,year],[40,253,254,1,254,252,25200])
  self.assertIsNone(extra(bars[:15])[0])
  self.assertIsNone(extra(bars[:55])[1])
