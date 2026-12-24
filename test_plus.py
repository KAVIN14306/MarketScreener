import unittest,datetime as dt
from unittest.mock import patch
import lab_plus as lab
import minute_archive as m

class ArchiveTests(unittest.TestCase):
 def test_bound(self):
  with self.assertRaises(ValueError):lab.coverage('NIFTY','2025-10-02','2025-01-01','2025-10-01')
 def test_offline(self):
  r=dict(FinInstrmId='1234567890123456',TradDt='2025-03-03',TckrSymb='TEST',XpryDt='2025-03-06',StrkPric='100',OptnTp='CE',NewBrdLotQty='25')
  with patch.object(m.angel,'call',return_value={'data':[]}) as call,patch.object(m.cancel,'wait',return_value=False):
   self.assertIn('error',m.fetch(r,offline=True))
   call.assert_not_called()
   batch=dict(start='2025-03-03',end='2025-03-06')
   m.fetch(r,batch)
   m.fetch(dict(r,TradDt='2025-03-04'),batch)
   call.assert_called_once()
 def test_regime(self):
  with patch('studio.prices',return_value=[[str(i),0,0,0,i+1] for i in range(201)]):
   rows=lab.regimes('test')
   self.assertEqual(rows[-1][4],'Uptrend')
   self.assertEqual(rows[-1][3],101.5)
