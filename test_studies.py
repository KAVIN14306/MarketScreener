import unittest
import studies as st

class StudiesTest(unittest.TestCase):
 def setUp(self):
  self.row=['ABC',100,5,35,100,2,2,3,4,80,35,'Breakout','Bull','Yes',225,'Engulfing',True,105,80,28]
 def test_patterns(self):
  prior=self.row[:];prior[13]='No'
  self.assertEqual(st.enrich([(97,99,88,90),(89,105,80,100)],self.row,prior),['Engulfing',True,105,80,35])
  self.assertTrue(st.qualify(self.row,'candle',30,[]))
  self.assertTrue(st.qualify(self.row,'entry',30,[]))
  self.assertTrue(st.qualify(self.row,'up',30,[]))
  self.assertFalse(st.qualify(self.row,'down',30,[]))
 def test_next_session(self):
  frames=[('a',{},{}),('b',{'ABC':self.row},{}),('c',{}, {'ABC':[110,130,100,121,400]})]
  d=st.study(frames,'rule',st.compile_rule('stage 2 and RSI > 30'),1,1,20,30,'b')
  self.assertEqual(d['mean'],9.8)
  self.assertEqual(d['rows'][0][-3:],[110,121,9.8])
  self.assertEqual(st.study(frames,'entry',[],1,5,0,30,'b')['skipped'],1)
 def test_annual(self):
  with self.assertRaises(ValueError):st.run(dict(mode='rule',rule='ROE > 1',sessions=1,hold=1,cost=1,threshold=50))
