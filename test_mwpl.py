import datetime as dt
import io
import zipfile
from mwpl import parse_report

day=dt.date(2026,12,24)
out=io.BytesIO()
with zipfile.ZipFile(out,'w') as z:
    z.writestr('combineoi_24122026.csv','Date, ISIN, Scrip Name, NSE Symbol, MWPL, Open Interest, Future Equivalent Open Interest, Limit for Next Day\n24-DEC-2026,ABC,Example,ABC,1000,1200,850,No Fresh Positions\n')
row=parse_report(out.getvalue(),day)['ABC']
assert row==['ABC',85,1000,850,1200,'No Fresh Positions']
print('MWPL uses equivalent OI and retains the exchange restriction')
