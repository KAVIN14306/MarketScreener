import unittest,time
from unittest.mock import patch
import derivatives as d
class Paper(unittest.TestCase):
 def setUp(self):
  self.c=dict(exchange='NFO',symbol='TEST',key='NFO-1',lot=65)
  self.data=dict(mode='Above',side=1,lots=2,fees=10,level=100,stop=3,target=5,trail=2,loss=10000,hold=30,bars=2,limit=2,cooldown=60)
  self.before=d.book
  d.book=dict(fills=[],rules={})
 def tearDown(self):d.book=self.before
 def tick(self,r,p,t,fresh=True):
  d.evaluate(r,dict(time='24-Dec-2026 10:00:00',ts=t,price=p,fresh=fresh))
 def test_reentry(self):
  r=d.build(self.data,self.c)
  self.tick(r,100,1,False);self.assertNotIn('entry',r)
  self.tick(r,100,2);self.tick(r,106,3)
  self.assertEqual(r['net'],770)
  self.tick(r,101,55);self.assertNotIn('entry',r)
  self.tick(r,101,64);self.tick(r,97,65)
  self.assertFalse(r['active'])
  self.assertEqual(r['net'],240)
 def test_short_mcx(self):
  r=d.build(dict(self.data,mode='Below',side=-1,point=100),dict(self.c,exchange='MCX'))
  self.tick(r,100,1);self.tick(r,94,2)
  self.assertEqual(r['net'],1190)
 def test_channel(self):
  r=d.build(dict(self.data,mode='Channel'),self.c)
  for i,p in enumerate([100,98,101,104,101]):self.tick(r,p,(i+1)*60)
  self.assertEqual(d.book['fills'][0][2],'Trailing stop')
 def test_cap(self):
  r=d.build(dict(self.data,loss=50),self.c)
  self.tick(r,100,1);self.tick(r,99,2)
  self.assertFalse(r['active'])
 def test_manual(self):
  q=dict(fresh=True,price=10,ts=time.time(),time='24-Dec-2026 10:00:00')
  with patch.object(d,'catalog',return_value={'NFO-1':self.c}),patch.object(d,'quote',return_value=q),patch.object(d,'persist'):
   d.action(dict(self.data,mode='Manual',action='start',symbol='TEST',key='NFO-1'))
   k=next(iter(d.book['rules']))
   q['price']=12
   d.action(dict(action='close',id=k))
   self.assertEqual(d.book['rules'][k]['net'],250)
 def test_invalid(self):
  with self.assertRaises(ValueError):d.build(dict(self.data,point=0),dict(self.c,exchange='MCX'))
  with self.assertRaises(ValueError):d.build(dict(self.data,lots=1.2),self.c)
