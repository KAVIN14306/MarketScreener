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
