import unittest
from annual import calculate
class AnnualTests(unittest.TestCase):
 def setUp(self):
  self.old=dict(OperatingRevenue=200,NetIncome=10,StockholdersEquity=80,TotalAssets=150,CurrentLiabilities=50)
  self.new=dict(OperatingRevenue=250,NetIncome=15,StockholdersEquity=120,TotalAssets=250,CurrentLiabilities=50,EBIT=30,TotalDebt=60)
 def metrics(self,prior='2025-03-31'):
  return calculate({prior:self.old,'2026-03-31':self.new})['metrics']
 def test_complete(self):
  self.assertEqual(self.metrics(),[15,20,.5,25,50])
 def test_loss(self):
  self.old['NetIncome']=-1
  self.new['TotalDebt']=0
  self.assertEqual(self.metrics(),[15,20,0,25,None])
 def test_missing(self):
  self.new.pop('EBIT')
  self.assertEqual(self.metrics(),[15,None,.5,25,50])
 def test_gap(self):
  self.assertEqual(self.metrics('2024-03-31'),[None,None,.5,None,None])
 def test_falling_profit(self):
  self.new['NetIncome']=-5
  self.assertEqual(self.metrics(),[-5,20,.5,25,-150])
