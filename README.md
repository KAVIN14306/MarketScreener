# Orbit Market Screener

On this Windows machine run Start.cmd to open http://127.0.0.1:8765/. The server needs Python 3.13, the local Codex market-mcp bridge and the configured NSE and Angel One MCP clients. Credentials stay outside the repository. The web routes only read market data. Paper fills, alerts and watchlists use browser storage on this origin.

## Market data

The NSE universe merges NSE capital market EQ rows and Angel One instruments ending in -EQ. The default Traded screen hides zero volume entries. All EQ includes indicative values and ETFs. This is not a list of all exchange segments. Prices, including quotes for inactive symbols, may be stale. Use Feed IST and Source. The assembly time is local to Orbit.

During weekday market hours the backend polls in batches of 50, then publishes the completed snapshot. The browser checks every 30 seconds. A full pass takes minutes. The fallback NSE catalog refreshes at most every 15 minutes. Run python market.py with the server stopped for a manual rebuild. Local caches are excluded from Git.

Select a row to load up to five three-month chunks of daily NSE history, five-minute broker bars or corporate actions. Daily charts show the latest 65 bars. Technical scans use the current filtered list at launch. A full scan can take hours. Narrow by sector sample, watchlist or liquidity for faster results. Missing data is counted. The legacy 50-stock views and index pulse use a separate Yahoo snapshot updated by python refresh.py. NSE indices shows official daily index data.

The option chain requests up to 50 contracts nearest spot for a selected index and expiry. PCR covers displayed strikes only. Simulations omit spreads, taxes and slippage. No automatic orders. The paper account starts with one million virtual rupees. Tab alerts need the universe view. Background rules are under Bots & alerts.

## Streaming and research

Install websocket-client from requirements.txt. Orbit uses the existing local Angel One package for an authenticated Smart Stream connection. Orbit requests up to three 1,000-token sockets for mapped NSE EQ instruments. If capacity drops, other symbols rotate every 45 seconds and enabled rules take priority. The dashboard distinguishes currently received symbols from unique symbols since startup. Unmapped instruments use snapshots. Socket rotation can miss intervening ticks. LTP and change in the table can update from packets less than 60 seconds old. Other fields, breadth, filters and the rest of the universe use paced snapshots. Trading-session performance remains unverified.

FII/DII shows provisional cash totals from NSE and stores dates fetched locally. Exchange news provides searchable announcements, events, IPO records and pre-open data when available. These reports are requested when opened.

Greeks use a European Black-Scholes model with a fixed 6% annual rate, zero dividend yield and expiry at 15:30 IST. IV is solved from the premium and underlying spot at the quoted time. These may be asynchronous. Estimates outside the solver range are omitted. Expiry P&L uses one lot per leg. Option replay uses up to seven calendar days of 5-minute candles for a listed contract, with simulated fills at close.

## Coverage gaps

Full Phoenix feature parity has not been reached. Annual coverage depends on published INR statements. Expired options use daily data. Live order execution remains outside this build. No real order routes are exposed.

## Bots & alerts

The local server must stay running. Browser tabs can close. No rules are enabled by default. Choose a mapped symbol and enable a rule explicitly. Alerts fire once and can be rearmed. Price conditions evaluate the first qualifying fresh tick. Percent alerts use the snapshot at creation. The server plays a Windows system sound and stores the last 500 events under cache. External delivery is off until you pair Telegram.

Paper bots simulate long positions with independent per-rule risk limits and no capital reservation. Breakout and pullback use price crossings. The EMA rule samples the first tick seen each minute and requires 21 samples. Signals use regular-session broker timestamps with a 60-second freshness bound. Exit thresholds are checked on each observed tick. A pause, connection gap, holiday or missing tick can leave a virtual position open. The 15:20 exit requires a tick before 15:30. Manual paper holdings are separate. Rules, simulated fills and event history are local. Run python -m unittest test_automation for synthetic checks.

## Research

Fundamentals joins the dated NSE P/E file to Yahoo Finance annual INR statements by ticker. The server loads the list progressively, prioritizes exact symbol searches and reuses local files for 24 hours. Keep the server running for initial coverage. An unavailable value fails its active filter. Earnings yield is a reciprocal of positive symbol P/E. Surveillance shows original ASM and GSM records and dated F&O bans. Reports are cached for an hour. Check report dates as cached data can remain after network errors. Multiple rows can refer to one symbol.

Expired options uses daily NSE FO archives from July 2024 onward, up to 15 calendar days ending on an expiry. Only contracts with volume on expiry and at least one earlier traded session appear. This selection uses future liquidity and is unsuitable for evaluating a strategy across an unbiased historical universe. Entry is at open, exit at close or expiry intrinsic value. The result ignores slippage, margin and delivery obligations. Costs are user supplied.

## Telegram

Use Telegram-Setup.cmd with a dedicated BotFather bot. Paste the token only in the hidden local prompt, press Start in the opened Telegram chat, then verify your private recipient. The token and chat ID are protected by Windows DPAPI in %LOCALAPPDATA%/Orbit/telegram.dpapi. Pairing forwards new server rule events including symbol, level, time and simulated P&L. Stop delivery by removing the pairing file. Delivery failures are reported in Bots & alerts. No automatic retries. Tests mock the Telegram service.

## Annual screening

ROE uses net income over average shareholders' equity. ROCE uses EBIT over average total assets less current liabilities. Both require positive opening and closing denominators. Debt to equity is total debt over closing equity. Growth compares operating revenue or net income to a positive prior value, with fiscal year ends 350 to 380 days apart. A negative current profit is allowed. Raw values determine matches. Click a row for the inputs in INR crore. Financial institutions can have missing or non-comparable metrics. CSV includes all matches at export time. The available statement set can grow while a scan is open.

Fundamentals uses the NSE EQUITY_L directory, including BE and BZ listings, and joins P/E where available. The annual figures come from Yahoo Finance INR statements. Checked includes empty responses. Complete requires all five metrics and does not guarantee a common fiscal year. The Quality preset sets minimum ROE and ROCE of 15% and maximum debt/equity of 0.5. Growth sets minimum revenue growth of 15% and profit growth of 20%. These editable examples are screening criteria only.

## Market lab

Run `python history_cache.py` to backfill roughly 405 calendar days on a new installation. Orbit checks for the latest NSE close on demand. Missing or special weekend sessions and unadjusted corporate actions can affect results. Time machine uses up to 260 archived sessions ending on the selected date. Simple RSI uses the last 14 changes. RS ranks distinct rounded 63-bar returns. The Stage 2 trend filter requires a rising 200-bar average below the 150-bar average, 50-bar average and close in that order. Range signals compare closing price with the preceding 55 highs and lows. Select a metric and use Add range for each condition. Named screens stay in this browser. Saving the same name replaces the previous criteria.

Futures positioning uses the signs of daily price and OI changes. PCR aggregates corresponding option OI by symbol and expiry. Sector rotation uses one year of daily index data from NSE Bhavcopy MCP. Click a row to view valuation history and monthly returns. Option chain uses Angel One to display paired strikes and aligned 5-minute straddle closes. A rejected weekly history request can fall back to the previous calendar day through now. Always check displayed dates and timestamps.

## Chart Studio

Install requirements including TA-Lib 0.8.4. Open Chart Studio, enter an NSE symbol without the .NS suffix and load the daily chart. This view uses up to ten years of Yahoo Finance price history cached for one hour. It is separate from the Angel One live feed. Market sessions in progress can change. Monthly price returns compare consecutive month-end closes. Summary statistics omit the current month and missing observations.

Choose up to five studies. Search by name or group, adjust the period where supported and press Add study. Other parameters use library defaults. The 222 choices include 61 candlestick patterns. Pattern scores are TA-Lib outputs. Drawings are local to this browser and symbol. Drag to draw or use Text with the label field. The channel has fixed 2% offsets. Undo removes the newest drawing.

## Advanced paper rules

Under Bots & alerts, Trend + RSI uses an upward simple moving average crossover. Channel breakout requires the first observed sample in an interval to exceed the preceding slow-window sample high and the fast average. Both require a minimum simple RSI. Samples use clock-aligned intervals and skip missing ticks. State warms up each session. Entry times use IST and exclude the end time. Earlier risk exits, maximum holding time and session exits depend on incoming ticks. A paused rule cannot exit. Long-only simulated fills exclude fees and slippage. Enabling a rule is manual and never sends a broker order.

## Intraday charts and Portfolio Lab

Chart Studio supports 5, 15, 30 and 60 minute bars. Angel One five-minute history is grouped from 09:15 IST per session, including a shorter final interval where applicable. While the chart is open it samples the latest WebSocket price every five seconds. A tick under 45 seconds old is marked live. Sampled highs and lows can miss trades, new bars lack volume until the next broker refresh, and missing ticks leave the last candle visible. Drawings are saved separately per symbol and timeframe.

Portfolio Lab accepts up to ten NSE symbols. Drag signal cards into Entry or Exit or use the add buttons. Edit the comparisons and select all or any entry conditions. Any exit condition can close a position. Save setup stores one configuration locally. Simulations use daily history only and do not activate automation. Each symbol has a separate equal starting allocation. Signals at close fill at the next available open with whole shares and user-specified basis points charged on each side. The comparison buys at the first available open. Both curves mark holdings at close and carry prior values across gaps. Returns are price-only, without slippage, taxes beyond entered costs, or dividends. Selected symbols introduce selection bias. Data before the selected period can warm up indicators. A partial session can affect the final valuation.

Run `node test_portfolio.js` to check fills, fees, date boundaries, benchmark and drawdown.

## IPO tracker, Pre-market and Sentiment

IPO tracker uses NSE current issues and the upcoming calendar. The calendar can return no rows. Dates classify the issue window in IST and do not verify whether orders are accepted. Closed records come only from previously captured current issues. Stars are local to the browser. Pre-market shows the NSE all-series auction with final or indicative prices, relative gaps and buy minus sell quantity divided by total quantity. Check the displayed auction timestamp. Sentiment measures breadth among traded symbols in the rolling Orbit snapshot, including ETFs. The institutional flow panel has its own date.

## Options research

Option chain offers six same-expiry presets, adjustable lots, net Greeks and expiry payoff over nonnegative spot prices. Expired options includes a two-to-eight-leg daily replay on the existing 2–15 calendar day archive. It uses the first underlying close for preset selection and defaults to the following session. Choose entry open or close and a shared exit date. Only dates observed across all legs contribute to the marked P&L and drawdown. Costs are subtracted once. Expiry uses intrinsic value. Independent quotes may not represent simultaneous fills. A strictly positive or negative payoff everywhere triggers an inconsistency warning. Selection requires expiry-day volume and introduces hindsight bias. No broker orders, margin, slippage or physical delivery are simulated.

Run `node test_strategy.js` and `python -m unittest test_pulse` for the new checks.

## Minute replay

Select Minute replay or choose an archived contract in Expired options and open its selected entry session. The default example is NIFTY 25500 CE on 22 December 2026. Orbit resolves the instrument ID from the session-specific NSE derivatives archive. It requests ONE_MINUTE candles from Angel One, checks their range against the NSE daily contract and caches successful responses under cache. Coverage varies. Missing minutes are skipped and daily bars are never expanded into a synthetic intraday path. A CSV can supply one session with columns timestamp,open,high,low,close,volume. Use YYYY-MM-DD HH:MM IST. CSV contract identity and lot size are user supplied.

Play reveals one observation per second at 1x. Long, Short and Exit simulate at the next available recorded open. Restart and seek clear the temporary practice ledger. Open positions remain marked at close. No trades are sent.

## Derivatives desk

Select NFO or MCX and Futures or Options. Enter a trading symbol prefix and choose Find contracts. Search returns up to 100 matches. Narrow the prefix for additional strikes. Check expiry, side, number of lots and costs. For NFO the instrument master supplies the lot multiplier. MCX uses a symbol reference table for INR per quoted point per lot. Unknown symbols require manual entry. A wrong multiplier changes the simulated result.

Manual tickets and automated paper rules use an independent local ledger in cache/paper_derivatives.json. No broker order API is used. Cash and margin are not reserved. Expired open tickets become inactive until a paper settlement is recorded. The app does not simulate funds, exercise, physical delivery, slippage, order-book liquidity or automatic session closing.

Bots poll while the server runs. Quotes older than 45 seconds are ignored. Each active contract adds polling latency. Above and Below test a level on fresh quotes. Channel compares against the prior N first-observed minute samples in the same session. Risk controls include price stop, target, trailing stop, holding time, total entries, cooldown and a cumulative per-rule loss cap. All exits require fresh observations. Gaps, outages and sampling can cause a larger loss. Stop an idle rule or use Exit & stop for an open rule. Rules persist across server restarts.

Checks include `python -m unittest test_derivatives` and `node test_minutes.js`.

### Margin estimates and expiry

In Derivatives desk select exchange, contract, lots and direction. Use the current limit price or edit the scenario price. Estimate margin uses the selected leg when the basket is empty. Otherwise only the listed legs are submitted. The local interface accepts up to 20 legs. Estimates call Angel One SmartAPI estimate_margin, never the order API. Results depend on the product, price, contract and broker rules at request time. No cash is blocked and paper positions are not checked against a collateral balance.

Preview settlement uses the selected entry, costs and a final reference price. For options the reference is the underlying settlement price. The terminal premium is intrinsic value. For futures enter the final contract price. For individual stock expiry the signed delivery illustration is separate from P&L. No physical transfer, daily variation margin, exercise fees, taxes, penalties or MCX futures devolvement are posted. An expired paper ticket can be closed once from its row. NFO can use the expiry-day NSE archive after matching contract ID, expiry, instrument, lot and strike where applicable. Manual final prices are labelled as scenarios. MCX requires a manual final reference. Check the reference before confirming.

MCX point values in clearing.py are a static mapping, not live exchange specifications. They include values inferred from the published commodity calculator using normal margin divided by the quoted price and margin fraction, rounded to the corresponding contract multiple. Recheck the reference when trading units change. Options use the corresponding underlying point value.

References include [Angel One margin API](https://smartapi.angelone.in/docs/ResponseStructure), [NSE Clearing settlement prices](https://www.nseclearing.in/clearing-settlement/equity-derivatives/settlement-price), [commodity calculator](https://zerodha.com/margin-calculator/Commodity/), [commodity units](https://support.zerodha.com/category/trading-and-markets/trading-faqs/general/articles/how-can-i-trade-commodity-options-in-zerodha) and [cardamom specification](https://upstox.com/commodity-market-trading/mcx-cardamom-price/).

### Historical minute coverage

Minute replay → Expired minute archive takes one underlying and expiry plus a start and end date. Leave both strike bounds empty for all traded strikes. Both includes calls and puts. The server runs one batch at a time, pausing between requests. Stop requests take effect between calls. Run the same selection to reuse complete sessions and retry gaps. The latest job replaces the previous report. Cached bars remain in the local cache directory. Reports include unreadable archive days such as weekends. Coverage CSV exports the visible filter. The 375-minute threshold is a regular-session benchmark. Illiquid contracts, short sessions and missing provider data can all produce fewer bars. No missing prices are synthesized.

The licensed CSV library accepts plain UTF-8 files up to 25 MB each. Columns are symbol,expiry,strike,type,lot,timestamp,open,high,low,close,volume. Use ISO expiry dates and ascending IST timestamps per contract and session. Local imports are stored in browser IndexedDB and kept separate from broker data. Only import market data you have permission to use. Select a row to replay. The library does not verify the contract against the exchange.

### Archive lab and daily research

Archive lab compares the broker cache with positive-volume CE and PE entries in locally available NSE derivatives reports. Each row identifies one day and contract. Missing daily reports are listed separately. Recheck after a download. The CSV includes both absent and short records. A weekly request groups sessions for one token. Existing validated bars take precedence on merge. Browser-only licensed imports stay separate.

Select a call and put to test one lot of each at minute closes. The test requires matching lots and every minute from entry through exit. Stops and targets use combined cash P&L after the chosen round-trip cost. Skipped days are excluded. This paper calculation assumes fills at the displayed closes.

Market history includes daily NIFTY regimes, India VIX, NSE participant contracts and Stage 2 transitions. Market lab shows rotation from 21 and 63 session index ratios. Rule scanner accepts conditions such as "RS above 70 and RSI >= 55" or "ROE >= 15 and debt below 1". Historical scans exclude current annual metrics. The saved expression stays in this browser.

Run python -m unittest test_plus and node test_plus.js for the archive and research tests.

### Continuous daily OI and scheduled rules

Open Market history and choose all expiries, nearest expiry or a dated series. The server checks the last 45 calendar days hourly and retains older local snapshots. Each close aggregates NSE F&O open interest and reported changes across all strikes, including contracts with outstanding interest and no volume. The nearest expiry switches without adjustment. PCR divides put OI by call OI. Missing weekdays include market holidays. A line connects observed values only. This is daily history.

Rule scanner can schedule up to 12 rules against the latest published NSE equity close. Leave the scope blank for the whole universe or use up to 200 comma-separated symbols. The server runs scans every 15, 30, 60 or 240 minutes even with the browser closed. The interval controls polling of daily data. Each rule retains its first baseline and subsequent changes, up to 25 events. Missing annual metrics exclude those stocks. Updated filings and data availability can change membership. Run & enable resumes a paused rule. All scan results stay on this machine.

Archive lab exports daily OHLC, volume, OI and OI change alongside broker minute counts. Compare volume as a diagnostic only. Daily reports cannot reconstruct missing intraday trades. The optional audit_minutes.py script compares the NIFTY December 22 audit with the earlier local coverage_dec22.csv and writes reconciled_dec22.csv under cache.
In Archive lab choose 1 min OI or 5 min OI and select a contract row. Orbit looks up its NSE session token and requests available Angel One OI. Broker samples are cached separately from price bars.

### Signal history and archive quality

Rule scanner → Signal history tests technical rules or one of four studies over up to 60 recent NSE sessions. The end date selects the last signal date within the latest 65 sessions. A Stage 2 entry requires a previous negative state. The Stage 2 candle study checks for a hammer, bullish engulfing or bullish 55-session breakout. RSI crossings compare adjacent sessions. Each outcome uses the next session open and the selected holding session close less round-trip basis points. Raw prices are unadjusted. Missing fills and pending exits are excluded. Individual signals may overlap. Summaries cover all observations, the table shows the latest 2,000.

Option chain → 5-minute straddle displays daily combined premiums and the sum of both legs' volume-weighted typical bar prices. This estimate uses available bars and resets each day. Minute replay shows unobserved minutes on the time axis and lists gaps. An absent minute can mean no trades.

Archive lab → Supplement missing test minutes accepts the Minute replay library CSV format, up to 25 MB total. Supplements are ephemeral and matched by symbol, expiry, strike, option type and session. Broker bars win overlaps. The import rejects out-of-range prices and checks available broker lot sizes. CSV-only lots must be independently verified. This does not change the server archive or coverage report.

### Intraday OI

Open Intraday OI to inspect sequential Angel One FULL quotes for each available NSE front future and one call/put pair at the nearest option expiry. The strike is chosen by proximity to the futures quote. Orbit captures one batch during weekday market hours, then waits five minutes before the next batch. Snapshots are recorded locally while the server runs. Individual feed times can differ. The session starts with the first saved snapshot, which can be later than market open. Data does not include all strikes.

Compare with the previous or first snapshot, filter by buildup, sort changes, export rows or select an underlying to view its timeline. Deltas require the same expiry and, for options, the same strike with a newer quote time. Classification is based on the sign of changes in futures price and OI. Zero change is flat. Stock and index contract sizes differ. The pair PCR covers only the selected strike.

### Advanced seasonality

Use Seasonality for completed-month returns from NSE equity reports. Month-end files include EQ, BE and BZ symbols. The 10-year window needs 121 monthly files including the initial close. Each observation requires both adjacent month ends. The scanner shows sample count, positive frequency, average, median, extremes and population standard deviation. Export includes all filtered results. The first 300 are displayed. A selected symbol opens the yearly heatmap. Missing report months are listed. This unadjusted series can be distorted by corporate actions and ticker changes.

Relative seasonality separately uses Chart Studio daily closes via Yahoo Finance. Stock and benchmark must share both month-end dates. The current partial month is excluded. Relative performance is the difference in percentage points. This source may have fewer observations than the NSE archive.

Run python -m unittest test_wide and node test_wide.js for the additional checks.

### All strikes OI and surveillance changes

All strikes OI collects listed CE and PE quotes in batches of up to 50 per expiry during market hours. The server rotates front expiries, prioritises NIFTY and BANKNIFTY and accepts a queue of up to 12 requests. The queue lasts only while the server runs. Collection time depends on symbol size, broker response and rate limits. The page shows quote timestamps and coverage. Select a strike to inspect its timeline. Missing quotes do not count as zero. Chain PCR and max pain require complete coverage. Prior close uses the latest earlier local NSE report, identified by its date. First and previous snapshot comparisons skip unchanged feed timestamps.

Surveillance compares consecutive available reports. Ban dates are exchange trade dates. ASM and GSM history starts with local dated observations. A change in surveillance code appears as removal and addition. An absent report is not an empty list.

The front-expiry coverage table lists all currently available underlyings and the most recent saved sample for each expiry. Filter by coverage and export CSV. Complete means every listed contract in that individual sample had a quote. The background rotation checks unsampled front expiries before previously recorded ones, then the oldest saved sample first. Manual requests and the NIFTY and BANKNIFTY refresh schedule still have priority.

Archive lab compares session bars with the NSE execution count. On a regular 375-minute day, fewer than 375 executions guarantee some minutes without trades. The upper bound for additional traded minutes assumes each observed bar represents a trade. It does not guarantee that a missing candle exists. The volume mismatch filter is a diagnostic and does not alter prices or volumes.

### Closing chains and selected historical OI

All strikes OI → NSE closing chain reads the dated NSE derivatives bhavcopy. OI change is the exchange field, and closing prices carry no invented intraday timestamp. Choose a strike to view any saved Angel One five-minute OI. Nearby-strike pairs from the broad intraday monitor are labelled separately. The inventory and CSV show closing coverage independently of intraday sweep coverage.

The historical batch runs as a separate local process while the computer is awake. It reads target symbols from the dated local oi_reconciliation.csv, identifies tokens in that same NSE session and collects strikes in rounds near the observed futures price first. It saves each nonempty series locally and skips saved contracts on reruns. The dashboard reports progress and can stop the job. A broker limit or interrupted process may leave a partial archive. No fills are invented.

Nifty valuation reads daily NSE index history in 12-month pages through the configured Bhavcopy feed. A historical end date restricts the percentile window. Only positive observed values are counted and the percentile measures the share strictly below the latest observed ratio in that window.

### Index directory and five-minute coverage

Open Chart Studio and expand NSE index directory to sort by daily change, name, P/E or dividend yield, filter by name and export CSV. Select a row for historical daily candles, drawings and indicators. Only valid published OHLC rows are charted. Index series with only closing values can appear in the directory without a candle chart.

All strikes OI → saved five-minute observations shows file-based coverage separately from the number of requests checked. A symbol counts as covered when at least one strike has one observation. Expand the table and export CSV to see the breakdown. The 75-sample column counts regular-session series without interpolating gaps. A successfully checked contract can have no returned series.

## Market calendar

Open Market calendar to search NSE company meetings, disclosures, IPO dates, Angel One NFO expiries and Economic Times headlines. Latest news clears date filters. Export CSV saves the filtered list. The combined snapshot refreshes on access after 15 minutes. Check source times before using cached entries. The policy schedule is static and uses meeting end dates in each authority's local calendar.

## Sector map

Choose an index or F&O stocks and a return window. The map uses total market capitalization in INR from TradingView with a six-hour cache. Stocks without a matching cap are omitted in weighted mode. Equal area includes them. Select a tile to inspect its industry. Sector table averages remain equal-weighted.

## Multi-leg minute backtesting

In Archive lab, choose an expiry and range, then check the archive. Set session times in the paired test controls. Choose up to four legs in Multi-leg options. Signed quantity includes the contract lot size. The ATM estimate uses the smallest absolute call-put difference among available entry-minute closes. Offsets use strike points. Nearest premium selects only among available contracts, so sparse archives can change selection. Missing active minutes exclude the whole session. Charges apply per completed leg including re-entries. Results assume fills at minute closes and exclude slippage, liquidity constraints and margin. The retry counter tracks the December 22 NIFTY batch independently of the selected expiry.

## Local continuity

The current Windows account uses an Orbit Market Screener shortcut in the Startup folder. It runs orbit_login.py on sign-in. Remove the shortcut to disable auto-start. The launcher starts the loopback server if offline and resumes the newest interrupted Running OI batch unless stopped. It does not schedule a new all-contract batch every day. A saved contract plan fixes the order for retries. An overlapping contract is rechecked at restart.

Saved minutes stores received equity tick OHLC in cache/orbit_minutes.sqlite every ten seconds during regular weekday hours. Follow today rolls over by IST. Choose a date or Latest saved day for history. Export CSV saves the displayed symbol. Keep the cache folder and monitor disk space. Closing the browser is fine. Power loss may lose pending writes. Sleep, missing subscriptions, disconnections and invalid broker credentials leave gaps. This is local storage with no cloud backup. The theme is browser-local.

## Private cloud recorder

The Railway configuration is for one background recorder with no public web domain. It does not deploy the Windows dashboard or sync data back to the PC. Use a persistent volume mounted at /data, disable sleeping, and enable provider backups before relying on it. Use one active feed deployment to avoid competing broker sessions. Check plan limits and recurring costs first.

The worker requires ANGEL_API_KEY, ANGEL_CLIENT_ID, ANGEL_PIN and ANGEL_TOTP_SECRET as private service variables. Use only an approved private environment. Storing the PIN and TOTP seed together gives the environment account login capability. Never put them in the repo or chat. The worker uses the official SmartAPI Python client for authentication. Local MCP credentials are not transferred. Confirm broker access from the deployment region before enabling continuous capture.

Verify the mounted database survives a restart and confirm fresh timestamps in market hours before treating a deployment as live. Storage is /data/orbit_minutes.sqlite. The recorder stores regular-session equity OHLC from received ticks, with a maximum of 3,000 mapped names. Use a SQLite online backup for extraction. Off-hours and disconnected periods produce no synthetic bars. No cloud options backfill runs in this container.

## Opening range scanner

Open Saved minutes and choose 5, 15 or 30 minutes. The scanner uses locally recorded equity ticks, omits symbols with gaps in the opening interval and compares the latest recorded completed minute close against the opening high and low. The IST column identifies stale readings. Export scan saves the displayed results.

## Navigation and intraday scans

Use Ctrl+K to find a tool, Enter to open the first match and Pin page to keep a shortcut in this browser. The Intraday scanner refreshes the local market snapshot every 30 seconds while visible. Gap fill means the session range reached the previous close. Gap and go requires an unfilled gap and a price beyond the open in the direction of the gap. Click a column to sort or export the filtered results. Check the feed timestamp on each row.

## Intraday reference levels

Scanners > Intraday compares each matching quote against the previous available NSE archive. Select a count to filter above the prior high, below the prior low or at least twice normal volume. The scanner checks the prior close and suppresses unmatched levels. RVOL uses 15 full prior archived sessions. RSI uses the last 14 simple changes including the quote. The trend line shows recent daily closes plus the quote. Historical prices are unadjusted. A cached quote is not a live trading signal.

## Archive coverage and replay

In Archive lab, select a date card to filter contract rows. Export summary reports broker coverage. Match saved CSV library reads the current browser's Orbit minute library. It uses only supplemental positive-volume minutes for matching partial sessions, checks lot size, NSE daily bounds and the session execution limit, and leaves broker files intact. Matching replaces the active test supplement when it finds additional bars. CSV provenance remains the user's responsibility. Tests use all selected archive dates even when the table has a day filter.

Minute replay highlights observed times on a 375-minute strip. Selecting a recorded minute restarts practice from that point. Jumping to an absent minute leaves practice positions unchanged. Export practice trades saves the current simulation.

## Multi-leg performance report

Archive lab shows a running net P&L curve and end-of-session drawdown from the prior peak including a zero starting balance. Profit factor divides positive daily net totals by the absolute value of negative daily totals. It is undefined without a losing day. Month, weekday and expiry splits include only tested days. Skips do not count as flat days. Daily results and breakdowns export separately. Intraday losses may exceed end-of-session drawdown.

## Synchronized paper replay

Options > Archive lab > Multi-leg replay runs up to four fixed strikes from the same contract expiry on a shared 09:15–15:29 IST clock. Load a session after choosing legs. Queue entry or exit for individual legs or groups, then advance the clock. Orders fill at the next minute open or cancel if unavailable. An absent close makes open P&L unavailable. Fees apply once per round trip. Open positions remain marked at the end and only closed trades export. Loading again resets the simulation. No broker orders are submitted.

## Exchange limits and independent archive checks

Surveillance > F&O ban shows the two most recent available NSE combined reports. Usage uses futures-equivalent OI. The next-day field is the exchange value. The 80 percent view is a display filter. Verify dates before relying on cached data.

For research only, public_ticks.py streams the five public vaibhav9401/nifty-raw-ticks-YYYY-MM-DD Kaggle datasets for Dec 16–22, 2026. Network transfer is approximately 14.5 GB. Use only once per workspace. Install DuckDB for the optional local reader. Run tick_supplement.py --watch to compare available snapshots every three minutes while inputs change. It stops after all five files finish or after an hour without file changes. Archive lab shows the last comparison for NIFTY Dec 22. The output cache/nifty_tick_supplement.csv can be used with the licensed CSV panel after review. These are sampled trade updates, not a complete exchange tape. The check assumes UTC source timestamps, matches contract metadata, filters out overlapping broker minutes, rejects inconsistent last quantities and applies NSE price and execution bounds. No broker data is overwritten. A gap may simply represent no trades.

## Compare and archive diagnostics

Research > Compare charts five stocks and Nifty 50 on common trading dates. The chart normalizes each series to the same starting close and labels excess returns in percentage points. Use the period selector or export the displayed daily changes. Same-industry suggestions come from the first stock and replace the last slot if all five are occupied. Individual table periods use each symbol's latest daily close. The price returns exclude dividends.

Options > Archive lab shows the December tick comparison, estimated file progress, saved OI and a searchable contract audit. Run python audit_oi.py to regenerate cache/oi_audit_20261224.csv locally. The optional --follow mode updates the audit while the batch runs. The optional --retry mode requests missing five-minute histories only where the NSE reported volume. Reports with zero trades can still have closing OI. Never substitute that daily figure for a missing minute. Use checked minutes in paper tests accepts only the separate, verified supplement and replaces the active test overlay.

Options > All strikes OI > NSE closing chain displays saved five-minute data after selecting a strike. Change requires consecutive observations. PCR requires positive call OI and an observed put value. In multi-leg backtests slippage is an optional basis-point cost applied to both entry and exit notionals on each round trip. It affects net results only. Stop and target triggers still use observed prices.
