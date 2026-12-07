# V4 evidence desk — release gates

Comparison is task-specific, not a claim of market leadership. Existing V3 feeds are not certified live by this patch.

| Dimension | Reference | V4 status / required evidence |
|---|---|---|
| Exchange fidelity | Binance USD-M public API | Read-only adapter, exchange timestamps, stale suppression; live deployment probe pending |
| Charting | TradingView | V3 chart workspace retained; no parity claim |
| Derivatives | CoinGlass | Binance mark/funding scanner; cross-exchange OI and licensed liquidation heatmap not connected |
| Wallets | Hyperdash | V3 tracked wallet modules retained; no parity claim |
| Portfolio | Manual ledger | Position edit, full-close journal, stale equity gate, exposure/stress; no private exchange sync, no partial fill support |
| Research | Reproducible quant tests | One fixed hypothesis; chronological holdout, fees/slippage/adverse funding scenario. Missing actual funding, benchmark, walk-forward, portfolio simulation and delisting controls |
| AI analyst | Evidence-grounded AI | Deterministic evidence brief only; no model endpoint or automated recommendation |
| 24/7 | Existing ChatGPT AI Trading Desk | No integration or duplicate scheduler; browser polling stops on unmount |
| Privacy | Private account data | Public repo contains code only, local unencrypted ledger; existing DB privilege update migration required |
| UI/UX | Desktop and mobile | Responsive scoped CSS, keyboard focus; actual browser visual/interaction audit pending |

Release gate: CI unit tests, build and SSR smoke must pass; test mobile and desktop in browser, probe real feed with timestamps, apply and test DB privilege migration, inspect local ledger behavior and verify account isolation. Main is not altered.

### V4.1 — research and derivatives depth
- Fixed-rule holdout now includes cash and unlevered long-price benchmarks, double-cost sensitivity and three temporal block diagnostics. A research gate can reject weak hypotheses; a pass only calls for forward testing. Repeated holdout inspection is not independent proof.
- Manual scan supports 1–8 selected symbols with closed-bar freshness, explicit missing-data states and cancellation on provider throttling. No notifications or orders.
- Binance 4h OI statistics and settled funding snapshots distinguish contract units and USDT value. Cross-exchange depth remains missing.
- CoinGlass official documentation confirms that the aggregated liquidation map endpoint is limited to Professional/Enterprise and its model intensity is not a currency amount. No key, purchase, or fake heatmap added. Reference: https://docs.coinglass.com/reference/liquidation-aggregated-map
- Binance market data contract reference: https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Open-Interest-Statistics
- AI model call is still unconfigured; no paid inference or account credential is introduced.

### V4.2 — prospective research enrollment
- Benchmark: [TradingView forward testing](https://www.tradingview.com/support/solutions/43000562362-what-are-strategies-backtesting-and-forward-testing/) updates simulated strategy results with real-time data; [QuantConnect research guide](https://www.quantconnect.com/docs/v2/writing-algorithms/key-concepts/research-guide) recommends future-data testing and live paper trading. This implementation deliberately targets a narrower, locked-window prospective experiment rather than claiming either platform's live emulator parity.
- A user can register a fixed strategy before any scored bar starts, lock the next strictly future UTC boundary, 180 bars, strategy version and simulation costs, and manually score only the complete future window. No edited parameters, overlapping same-symbol/timeframe windows, retroactive enrollment or early scores in normal UI use. Missing candles are errors. Frozen v1 simulator; warmup precedes scored entries. A change to the strategy or simulator semantics must preserve this version's behavior or version and migrate the trial system.
- The account-scoped local trial book stores registration/result summaries, not exchange positions; no external model/credential, trade execution, DB changes, server scheduler or cloud synchronization. Device clock/localStorage are not a trustworthy independent timestamp or tamper-proof ledger. Cross-symbol outcomes are dependent; this is not independent proof of edge. No trials or prospective results yet. Manual evaluation requires complete recent history (up to 1,500 bars); live paper execution, immutable server-backed registration, actual historical funding, and multi-market evaluation remain gaps.
- Unit checks cover strict future enrollment, fixed windows, stale/mismatched quotes, early evaluation, missing/duplicate candles, simulator parity, post-window exclusion, overlapping enrollment, result overwrite protection and zero-trade behavior. Browser interaction and live feed audit still pending.

### V4.3 — historical portfolio risk
- Benchmark: QuantConnect's [portfolio construction interface](https://www.quantconnect.com/docs/v2/writing-algorithms/algorithm-framework/portfolio-construction/key-concepts) uses time-aligned historical returns and covariance as optimizer inputs. THE LAB now computes aligned return covariance/correlation and empirical fixed-notional signed P&L scenarios; it does not optimize weights or claim parity with a brokerage or portfolio risk engine.
- [Binance USD-M mark price klines](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Mark-Price-Kline-Candlestick-Data) are the source. Fixed 99-candle daily request, sequential per symbol, maximum 12 symbols. Require 91 exact closed UTC daily mark closes for 90 returns and fresh marks at capture. No partial result, imputation, incomplete bars, or provider restriction bypass. Explicit per-panel consent before sending public contract symbols; amounts and results remain local.
- Daily P&L standard deviation, worst observed day, mean worst five days, signed/gross exposure and correlation matrix. Equity ratio only with fresh recorded equity. No fee/funding, intraday liquidation, cross-margin model, calibrated probability, live forecast, or proof of edge. Fixed 90-day window and 12-symbol limit are engineering defaults, not optimized parameters. Results are dated snapshots; changes to position records/equity invalidate the displayed calculation. CI fixtures are synthetic; browser/live provider probe still required.
- Tests: no lookahead, alignment, gaps, duplicates, stale marks, missing history, hedge cancellation, direction, gross/net separation, constant series, sample tail arithmetic, and request universe limit. AI integration remains blocked on cost/credential/consent architecture; no provider call or charge added.
