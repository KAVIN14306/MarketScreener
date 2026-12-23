# Orbit Market Screener

On this Windows machine run Start.cmd to open http://127.0.0.1:8765/. The server needs Python 3.13, the local Codex market-mcp bridge and the configured NSE and Angel One MCP clients. Credentials stay outside the repository. The web routes only read market data. Paper fills, alerts and watchlists use browser storage on this origin.

## Market data

The NSE universe merges NSE capital market EQ rows and Angel One instruments ending in -EQ. The default Traded screen hides zero volume entries. All EQ includes indicative values and ETFs. This is not a list of all exchange segments. Prices, including quotes for inactive symbols, may be stale. Use Feed IST and Source. The assembly time is local to Orbit.

During weekday market hours the backend polls in batches of 50, then publishes the completed snapshot. The browser checks every 30 seconds. A full pass takes minutes. The fallback NSE catalog refreshes at most every 15 minutes. Run python market.py with the server stopped for a manual rebuild. Local caches are excluded from Git.

Select a row to load up to five three-month chunks of daily NSE history, five-minute broker bars or corporate actions. Daily charts show the latest 65 bars. Technical scans use the current filtered list at launch. A full scan can take hours. Narrow by sector sample, watchlist or liquidity for faster results. Missing data is counted. The legacy 50-stock views and index pulse use a separate Yahoo snapshot updated by python refresh.py. NSE indices shows official daily index data.

The option chain requests up to 50 contracts nearest spot for a selected index and expiry. PCR covers displayed strikes only. Simulations omit spreads, taxes and slippage. No automatic orders. The paper account starts with one million virtual rupees. Alerts display only in the open NSE universe view.

## Coverage gaps

Full Phoenix feature parity has not been reached. Missing feeds include institutional flows, fundamentals, news, IPO and regulatory lists, expired contract history and reliable Greeks. Options replay, historical options backtesting, background notifications and automated bots are outstanding. No tick stream or live-session validation. Scans and calculations are independent approximations.
