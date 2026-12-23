import unittest
from unittest.mock import patch,Mock
import alerts_tg as tg
class TelegramTests(unittest.TestCase):
 def test_unpaired(self):
  with patch.object(tg,'location') as loc,patch.object(tg,'outbox') as q:
   loc.exists.return_value=False
   tg.enqueue([{'kind':'demo'}])
   q.put.assert_not_called()
 def test_private_delivery(self):
  import win32crypt
  from tempfile import TemporaryDirectory
  from pathlib import Path
  with TemporaryDirectory() as d,patch.object(tg,'location',Path(d)/'test'),patch.object(tg,'call') as call,patch.object(tg,'outbox') as box:
   tg.location.write_bytes(win32crypt.CryptProtectData(b'["test",42]','Orbit',None,None,None,0))
   box.get.side_effect=[dict(symbol='DEMO',kind='Above',ts=1770000000000,price=50,reason='Alert triggered',pnl=None),StopIteration]
   with self.assertRaises(StopIteration):tg.notify()
   self.assertEqual(call.call_args.kwargs['chat_id'],42)
   self.assertIn('DEMO',call.call_args.kwargs['text'])
   self.assertEqual(call.call_args.args[1],'sendMessage')
