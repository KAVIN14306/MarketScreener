# Orbit Market Screener

On this Windows machine run Start.cmd to open http://127.0.0.1:8765/. The server needs Python 3.13, the local Codex market-mcp bridge and the configured NSE and Angel One MCP clients. Credentials stay outside the repository. The web routes only read market data. Paper fills, alerts and watchlists use browser storage on this origin.

## Market data

The NSE universe merges NSE capital market EQ rows and Angel One instruments ending in -EQ. The default Traded screen hides zero volume entries. All EQ includes indicative values and ETFs. This is not a list of all exchange segments. Prices, including quotes for inactive symbols, may be stale. Use Feed IST and Source. The assembly time is local to Orbit.

During weekday market hours the backend polls in batches of 50, then publishes the completed snapshot. The browser checks every 30 seconds. A full pass takes minutes. The fallback NSE catalog refreshes at most every 15 minutes. Run python market.py with the server stopped for a manual rebuild. Local caches are excluded from Git.

Select a row to load up to five three-month chunks of daily NSE history, five-minute broker bars or corporate actions. Daily charts show the latest 65 bars. Technical scans use the current filtered list at launch. A full scan can take hours. Narrow by sector sample, watchlist or liquidity for faster results. Missing data is counted. The legacy 50-stock views and index pulse use a separate Yahoo snapshot updated by python refresh.py. NSE indices shows official daily index data.

The option chain requests up to 50 contracts nearest spot for a selected index and expiry. PCR covers displayed strikes only. Simulations omit spreads, taxes and slippage. No automatic orders. The paper account starts with one million virtual rupees. Alerts display only in the open NSE universe view.

## Streaming and research

Install websocket-client from requirements.txt. Orbit uses the existing local Angel One package for an authenticated Smart Stream connection. Visible rows, alert symbols and watchlist entries share a 200-symbol limit. The newest active tab controls subscriptions. LTP and change in the table can update from packets less than 60 seconds old. Other fields, breadth, filters and the rest of the universe use paced snapshots. Trading-session performance remains unverified.

FII/DII shows provisional cash totals from NSE and stores dates fetched locally. Exchange news provides searchable announcements, events, IPO records and pre-open data when available. These reports are requested when opened.

Greeks use a European Black-Scholes model with a fixed 6% annual rate, zero dividend yield and expiry at 15:30 IST. IV is solved from the premium and underlying spot at the quoted time. These may be asynchronous. Estimates outside the solver range are omitted. Expiry P&L uses one lot per leg. Option replay uses up to seven calendar days of 5-minute candles for a listed contract, with simulated fills at close.

## Coverage gaps

Full Phoenix feature parity has not been reached. Regulatory lists, fundamental screens, complete expired-contract archives, automated strategies and background notifications remain outstanding. No real order routes are exposed.
