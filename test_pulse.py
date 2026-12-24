import unittest
from pulse import auction,issues
class Pulse(unittest.TestCase):
 def test_auction(self):
  a=dict(totalBuyQuantity=300,totalSellQuantity=100,finalPrice=110)
  raw=dict(data=[dict(metadata=dict(symbol='ABC',previousClose=100),detail=dict(preOpenMarket=a))])
  r=auction(raw)['rows'][0]
  self.assertEqual((r[4],r[9]),(10,50))
  a.update(totalBuyQuantity=0,totalSellQuantity=0,finalPrice=0)
  r=auction(raw)['rows'][0]
  self.assertIsNone(r[4])
  self.assertIsNone(r[9])
 def test_retention(self):
  x=dict(companyName='A',issueStartDate='01-May-2026',noOfTime='0')
  old=issues([x],[])['rows']
  self.assertEqual(old[0][7],0)
  self.assertEqual(issues([],old)['rows'],old)
  self.assertEqual(len(issues([x],old)['rows']),1)
  self.assertFalse(issues({},[],True)['rows'])
