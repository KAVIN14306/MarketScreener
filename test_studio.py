import unittest,studio,math,json
class Studies(unittest.TestCase):
 def test_calendar(self):
  months=studio.seasons([[d,0,0,0,c,1] for d,c in [('2023-12-29',100),('2024-01-02',104),('2024-01-31',110),('2024-03-30',111)]])
  self.assertAlmostEqual(months[2024][0],10)
  self.assertIsNone(months[2024][2])
 def test_library(self):
  rows=[['',x,x+1,x-1,x+.2,100+i] for i in range(510) for x in [100+math.sin(i/4)+i*.1]]
  self.assertGreaterEqual(sum(v[0]!='Pattern Recognition' for v in studio.library.values()),100)
  for name in studio.library:
   with self.subTest(name=name):
    out=studio.studies(rows,[name])
    self.assertTrue(out)
    for _,_,values in out:self.assertEqual(len(values),len(rows))
    json.dumps(out,allow_nan=False)
  self.assertAlmostEqual(studio.studies(rows,['SMA:3'])[0][2][2],sum(r[4] for r in rows[:3])/3,5)
  with self.assertRaises(ValueError):studio.studies(rows,['SMA:0'])

class Intervals(unittest.TestCase):
 def test_session_alignment(self):
  rows=[['2026-12-23 09:15',100,105,95,102,30],['2026-12-23 09:25',102,108,101,107,70],['2026-12-23 09:30',107,109,105,106,40],['2026-12-23 15:30',10,10,10,10,1],['2026-12-24 09:15',110,111,110,111,None]]
  r=studio.aggregate(rows,15)
  self.assertEqual(len(r),3)
  self.assertEqual(r[0],['2026-12-23 09:15',100,108,95,107,100])
  self.assertEqual(len(studio.aggregate(rows,60)),2)
  self.assertRaises(ValueError,studio.aggregate,rows,7)
