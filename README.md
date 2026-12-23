# Orbit Market Screener

Run Start.cmd on Windows with Python 3.13 and open http://127.0.0.1:8765/. Run python refresh.py to refresh historical data after close and reload the page. The local cache updates only after all series succeed.

The watchlist lives in browser storage. The 50 equities are a selected sample. History uses Yahoo daily bars. The trend filter checks moving average alignment, a rising 200-session average and proximity to annual extremes. Backtests ignore dividends, taxes and slippage.

Angel One quotes require the local ~/.codex/market-mcp/bridge.py installation and Claude Desktop settings. The web server only requests predefined NSE quotes. No keys or quotes are tracked.
