import unittest
import automation as a
class Rules(unittest.TestCase):
 def setUp(self):
  self.t=int(a.dt.datetime(2026,12,23,10,tzinfo=a.zone).timestamp()*1000)
  self.r=dict(id='demo',symbol='TEST',kind='Breakout',level=100,active=True,qty=2,target=5,stop=2,trail=1,limit=1,loss=100,pnl=0,cooldown=60)
  self.orig=a.book
  a.book={'events':[]}
 def tearDown(self):a.book=self.orig
 def tick(self,p,seconds):
  return a.evaluate(self.r,self.t+1000*seconds,p)
 def test_cross(self):
  self.tick(99,0);self.tick(101,1);self.tick(104,2);self.tick(102,3)
  self.assertEqual(self.r['pnl'],2)
  self.assertEqual(a.book['events'][0]['reason'],'Trailing stop')
  self.tick(98,90);self.tick(101,91)
  self.assertNotIn('entry',self.r)
 def test_alert(self):
  self.r.update(kind='Rise %',level=2,base=100)
  self.tick(101,0);self.tick(103,1);self.tick(104,2)
  self.assertEqual(len(a.book['events']),1)
 def test_session(self):
  self.r.update(kind='Below')
  self.assertFalse(self.tick(80,-7200))
  self.assertFalse(self.tick(81,21600))
  self.assertTrue(self.r['active'])
 def test_cross_ema(self):
  self.r.update(kind='EMA cross')
  for i in range(25):self.tick(100,60*i)
  self.tick(102,1500)
  self.assertEqual(self.r['entry'],102)
 def test_daily_cap(self):
  self.r.update(loss=2)
  self.tick(99,0);self.tick(100,1);self.tick(98,2)
  self.assertEqual(a.book['events'][0]['reason'],'Daily loss cap')
 def advanced(self,kind):
  self.r.update(kind=kind,interval=1,fastN=2,slowN=3,rsiN=2,minRSI=50,hold=2,startAt=930,endAt=1500)
 def test_channel(self):
  self.advanced('Channel breakout')
  for i,p in enumerate([99,99,100,101]):self.tick(p,i*60)
  self.assertEqual(self.r['entry'],101)
  self.tick(101,300)
  self.assertEqual(a.book['events'][0]['reason'],'Time exit')
 def test_trend(self):
  self.advanced('Trend + RSI')
  for i,p in enumerate([102,99,99,103]):self.tick(p,i*60)
  self.assertEqual(self.r['entry'],103)
 def test_window(self):
  self.advanced('Channel breakout')
  self.r['startAt']=1100
  for i,p in enumerate([99,99,100,101]):self.tick(p,i*60)
  self.assertNotIn('entry',self.r)
if __name__=='__main__':unittest.main()
