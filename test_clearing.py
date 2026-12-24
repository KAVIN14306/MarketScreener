import unittest,json
from unittest.mock import patch
import clearing as c, derivatives as d, minute_archive as m
class Clearing(unittest.TestCase):
 def setUp(self):
  self.contract=dict(exchange='NFO',symbol='TESTPE',key='NFO-11',kind='OPTSTK',strike=100,lot=25,expiry='2025-01-01')
 def test_put(self):
  p=c.payoff(self.contract,3,90,1,2,10,25)
  self.assertEqual((p['net'],p['shares'],p['deliveryCash']),(340,-50,5000))
 def test_call(self):
  x=dict(self.contract,symbol='TESTCE')
  self.assertEqual(c.payoff(x,2,99,-1,1,0,25)['net'],50)
  self.assertEqual(c.payoff(x,2,110,-1,1,0,25)['net'],-200)
 def test_mcx(self):
  x=dict(exchange='MCX',kind='FUTCOM',symbol='GOLDFUT',name='GOLD')
  self.assertEqual(c.point(x),100)
  self.assertEqual(c.payoff(x,100,95,-1,2,5,c.point(x))['net'],995)
  self.assertIsNone(c.point(dict(x,name='UNKNOWN')))
 def test_margin(self):
  payload=dict(product='INTRADAY',legs=[dict(key='NFO-11',symbol='TESTPE',lots=2,side=-1,price=100)])
  with patch.object(c.angel,'call',return_value={'success':True,'data':{'totalMarginRequired':500}}) as call:
   self.assertEqual(c.margin({'NFO-11':self.contract},payload)['total'],500)
   self.assertEqual(call.call_args.args[0],'estimate_margin')
   leg=json.loads(call.call_args.kwargs['positions'])[0]
   self.assertEqual((leg['qty'],leg['tradeType']),('50','SELL'))
 def test_final(self):
  r=dict(contract=self.contract,entry=3,net=0,point=25,side=1,lots=2,fees=10,id='test',opened=1,cooldown=1,count=1,limit=1,active=False)
  with patch.object(d,'book',{'rules':{'test':r},'fills':[]}),patch.object(d,'persist'),patch.object(c,'official',return_value=90):
   d.action(dict(action='settle',id='test',official=True))
   self.assertEqual(r['net'],340)
   self.assertNotIn('entry',r)
   self.assertRaises(ValueError,d.action,dict(action='settle',id='test',reference=90))
 def test_archive(self):
  ref=dict(TradDt='2026-12-22',HghPric=10,LwPric=3)
  bar=['2026-12-22 09:15',5,7,4,6,0]
  self.assertEqual(m.validate([bar],ref),[bar])
  self.assertRaises(ValueError,m.validate,[bar,bar],ref)
  self.assertRaises(ValueError,m.validate,[bar],dict(ref,HghPric=6))
