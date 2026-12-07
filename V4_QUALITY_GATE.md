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
