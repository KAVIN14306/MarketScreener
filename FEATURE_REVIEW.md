# Orbit feature review

Scope is the 51 entries on the [Phoenix public guide index](https://phoenixscreener.com/features). This is a functional comparison of public descriptions. Private screens and proprietary calculations were not verified.

| Area | Orbit tools and coverage | Remaining differences |
| --- | --- | --- |
| Overview, charts, heatmap | Morning brief, Chart Studio, Sector map, NSE universe. Daily and sampled intraday equities, studies, drawings and industry tiles. | Equal-size tiles. No full index chart suite or cap-weighted tile sizes. |
| Market pulse and brief | Sentiment, Morning brief. Eight domestic and global cues, daily stage transitions, breadth, breakouts, announcements and cash flows. | No five-year regime history. Global data is delayed or partial. |
| Valuation, fund flows | Market lab index history, FII / DII. One year of index values and locally captured cash flows. | No continuous 1999-onward P/E or participant derivatives series. |
| Market structure, rotation and performance | Sector map has Nifty 500, Nifty 50, Bank Nifty and F&O membership, daily to annual equal-weight returns, RS, Stage 2 and 252-bar ranges. Market lab ranks index returns. | Current members only, unadjusted history. No historic membership or relative rotation quadrant history. |
| News and calendar | Exchange news, calendar and IPO tracker. | No comprehensive press, macro or central-bank calendar. |
| Ban, surveillance, delivery, pre-open, IPO | Surveillance, Market lab, Pre-market and IPO tracker. Delivery compares with 20 previous bars. | No MWPL proximity history, complete surveillance change log or historical IPO listing returns. |
| Intraday | Intraday shows all mapped stock derivatives underlyings with gap, broker average, turnover quantity and circuit bands where available. Select one for opening range and 15-minute volume. | No simultaneous opening range history across every symbol. |
| Chain, payoff, PCR, buildup, straddles and OI | Stock and index chains, Greeks, strategy presets, max pain, PCR, expiry payoff, futures positioning, paired 5-minute closes and manual OI snapshot changes. | Live chain limited to 50 near-spot contracts. Daily max pain uses archived strikes. No broker margin estimator, continuous OI history or straddle VWAP. |
| Stage, historical stages, candles, RS, momentum, highs and breakout quality | Market lab historical scans, Stock radar presets and Morning brief entries. | Simplified moving-average trend. Cross-sectional RS, no Mansfield or lifetime history. No full transition dates and subsequent returns. Quality score is Orbit's own heuristic. |
| Stock, custom, RSI, volume, breakdown and low-price screens | Stock radar combines technical and financial thresholds. Market lab supports saved ranges. Intraday shows circuit bands. | No natural-language builder, automatic backtest of every saved filter or full intraday scan history. |
| Growth, guru screens, seasonality | Fundamentals, Stock radar and Compare. Trend and growth proxies. Scan up to 25 specified symbols for a month. | Incomplete issuer statements, no exact proprietary rules or market-wide multi-year seasonal scan. |
| Strategy, options testing and replay | Portfolio Lab historical cash simulations. Expired options uses up to 15 calendar days of daily data per expiry. Minute replay resolves individual NSE session tokens and uses available one-minute broker bars or local CSV. Option chain also supports recent five-minute bars. | No continuous expired minute archive or automatic portfolio strategy deployment. |
| Bots and practice trading | Bots & alerts simulates equity rules. Paper & journal simulates equities. | Derivatives desk supports independent paper positions and level or channel bots on NFO and MCX. No margin, settlement, shared cash account or live execution. |
| Lists, journal, comparison and savings | My lists, Journal notes, Compare and Calculators. Setup results, five-stock comparison, monthly contribution, lump sum, annual step and goal projection. | Browser-local records. Journal results are entered manually. |
| Live and close alerts | Server-side price rules plus six selectable daily events across browser lists. | Close checks run with Orbit open every 15 minutes. No guarantee of external notifications. |

## Data notes

Nifty membership comes from Nifty Indices constituent CSV files. Industry labels outside the Nifty 500 can be missing. Morning Brief uses Yahoo Finance daily bars, NSE archives and local feeds. Securities with missing data are omitted from averages. A 252-bar range needs 252 observations. The quality score combines RS, relative volume, trend, close above resistance and candle close location. It is not a probability. Journal notes, named lists and OI samples remain in the browser. Option refresh clears strategy legs after confirmation.
