import unittest
from unittest.mock import patch
import strike_oi as s
class CloseTests(unittest.TestCase):
 def test_chain(self):
  rows=[(100,'CE',30,1.5,-10),(100,'PE',15,5,5)]
  with patch.object(s,'close_days',return_value=['20261224']),patch.object(s,'closing_book',return_value={('ABC','2026-12-29'):rows}):
   d=s.closing_chain('ABC','2026-12-29','')
   self.assertEqual(d['pcr'],.5)
   self.assertEqual(d['rows'][0],[100,30,-10,1.5,None,40,15,5,5,None,10])
   self.assertFalse(d['times'])
   self.assertEqual(s.close_summary([['ABC','2026-12-29',None,0,2,'No sample']],'20261224'),[[2,30,15,.5]])
   self.assertNotIn('rows',s.closing_chain('ABC','2026-12-30',''))
   with self.assertRaises(ValueError):s.closing_chain('ABC','2026-12-29','invalid')
class SampleTests(unittest.TestCase):
 def test_timestamp_rules(self):
  from option_samples import normalize
  def row(t,v):return {'time':t,'oi':v}
  a=row('2026-12-24T09:15:00+05:30',80)
  self.assertEqual(normalize('20261224',[a,a,row('2026-12-23T09:15:00+05:30',500),row('2026-12-24T15:30:00+05:30',12)]),[('09:15',80)])
  with self.assertRaises(ValueError):normalize('20261224',[a,row(a['time'],20)])
  with self.assertRaises(ValueError):normalize('20261224',[row('2026-12-24T09:16:00+05:30',100)])
class IndexTests(unittest.TestCase):
 def test_daily(self):
  import nse_indices
  a=dict(date='2026-12-23',open=100,high=103,low=97,close=101)
  self.assertEqual(nse_indices.candles([a,dict(a,high=99),dict(date='2026-12-24',close=102)]),[['2026-12-23',100,103,97,101,None]])
 def test_counts(self):
  import option_samples as o,tempfile
  from pathlib import Path
  with tempfile.TemporaryDirectory() as path,patch.object(o,'cache',Path(path)),patch.object(o,'tokens',return_value={('A','2026-12-29',100,'CE'):'33',('A','2026-12-29',100,'PE'):'44'}):
   (o.cache/'oi_reconciliation.csv').write_text('Report date,Intraday status,Symbol,Expiry\n20261224,No sample,A,2026-12-29\n')
   (o.cache/'oi5_20261224_33.json').write_text('[["10:00", 0]]')
   self.assertEqual(o.coverage('20261224'),[['A','2026-12-29',2,1,1,0,1]])
