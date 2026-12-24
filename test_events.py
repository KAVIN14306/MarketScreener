import unittest
from market_events import headlines, expiries, calendar_rows

class CalendarTests(unittest.TestCase):
    def test_feed(self):
        item = '<item><title>Update</title><link>https://economictimes.indiatimes.com/a</link><pubDate>Thu, 24 Dec 2026 20:00:00 GMT</pubDate></item>'
        feed = '<rss>' + item + item.replace('.com/', '.com.example/') + '</rss>'
        rows = list(headlines(feed.encode()))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0][:3], ['2026-12-25','News','01:30 IST'])

    def test_expiry(self):
        r = dict(name='ABC', expiry='29DEC2026', exch_seg='NFO')
        self.assertEqual(list(expiries([r,r,dict(r,exch_seg='MCX',name='OTHER')])),
                         [['2026-12-29','Expiry','1 NFO symbols','ABC','']])

    def test_ipo(self):
        rows = list(calendar_rows('pulse_issues', [['ABC','Name','EQ','22-Dec-2026','24-Dec-2026']]))
        self.assertEqual([r[:2] for r in rows], [['2026-12-22','IPO opens'],['2026-12-24','IPO closes']])
