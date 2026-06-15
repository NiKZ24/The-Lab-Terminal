# Changelog

## v3.0.0 — Composable workspace, elevated motion

v3 keeps every v2 feed, panel and safety guarantee and rebuilds the shell around a
composable tiling workspace with a global store and a single shared data layer.
**Still monitoring-only — no execution path was added.** All work was verified at
runtime with headless renders against realistic, feed-shaped data (not just a
successful build).

### Phase 1 — Spine
- **Zero-dependency global store** (`store/terminal.js`) built on
  `useSyncExternalStore` with selector subscriptions + shallow-equality, holding
  focused symbol, focused wallet, settings, and workspaces (order + per-workspace
  tile layouts).
- **Composable tiling workspace** (`workspace/`): a panel **registry**, a resizable/
  draggable **grid**, per-tile **error boundaries**, an **add-panel palette**, and
  saveable/duplicatable/renamable workspaces (the last workspace can't be deleted).
- **Elevated design tokens** (`design/tokens.css`) — same near-black monochrome
  identity, refined.
- Isolated demo bundle (`npm run demo`) that never touches the production build.

### Phase 2 — Integration
- **Central data provider** (`data/DataProvider.jsx`) runs the shared feeds
  (markets, whales, leaderboard, positioning, news, F&G, macro, spot) **once** and
  exposes them via context — replacing v2's prop-drilling. Panels that own their
  feeds (order book, tape, funding history, chart, wallet profile) are unchanged.
- **Every v2 panel is now a workspace tile** (`workspace/panels.jsx`), reading the
  focused symbol/wallet from the store. Adding a panel to the product is one
  `registerPanel` call.
- **Store ↔ prefs persistence bridge**: focus, settings and saved layouts ride the
  existing per-user Supabase `prefs` blob — no schema change, no prefs regression.
- `Dashboard.jsx` rewritten as `DataProvider → DashboardInner`: it now owns only
  the chrome (command palette, header, alerts, account, wallet profile) and hands
  the body to the workspace grid. Auth, invite gate, sound, keyboard shortcuts
  (⌘K, `/`, number keys → workspaces) and the wallet-profile slideover are
  preserved. Opening a wallet now flows through `store.selWallet`.
- ✅ Verified: all 5 default workspaces render with populated data **and** degrade
  gracefully in the loading state; production build = 1578 modules; logo untouched.

### Phase 3 — Charting
- **VWAP** (session, volume-weighted) and **EMA(21)** overlays added to the native
  Hyperliquid candle chart, drawn in neutral analytical tones kept distinct from
  the green/red signal colours, with a small legend. TradingView mode + interval
  controls retained.
- Indicator math extracted to **pure, unit-tested functions** (`lib/indicators.js`).
- ✅ Verified: 9/9 indicator unit tests; chart panel renders in the Charting
  workspace.

### Phase 4 — Alerts, health & resilience
- **Alert-rule engine extracted** to `alerts/engine.js` as a first-class hook
  (price, % move, funding APR, OI change, whale open/flip). Monitoring-only — rules
  observe and *notify* (toast + log + optional sound); none can act on the market.
- **Connection-health strip** (`components/ConnectionStrip.jsx`): per-feed
  live/connecting/unreachable state with latency and age, derived honestly from
  each hook's real fields — shown compactly in the header and available as an
  addable workspace panel.
- ✅ Verified: health panel + all smart-money panels render populated and on empty
  feeds without crashing.

### Phase 5 — Polish, accessibility & docs
- **v3 app shell + motion** (`design/v3.css`): full-width header + scrolling
  workspace, a faint ambient field, a quiet staggered tile-entrance, smoother
  focus — additive over the v2 stylesheet, no identity recolour. Live prices keep
  their value-flash.
- **Reduced-motion respected** (system setting) and **visible keyboard focus**
  throughout; responsive down to mobile.
- **Animated motion reference** included at `design/motion-reference.html` (a
  self-contained demo of the intended motion language; all data simulated).
- New docs: refreshed `README.md`, this `CHANGELOG.md`, and a v3 section in
  `ARCHITECTURE.md`. `package.json` → 3.0.0 with `demo` / `build:demo` scripts.

### Known limits / next steps (honest)
- **Live feeds, Supabase auth and the Vercel `/api` relays require network access**
  to verify end-to-end — do that on your machine / deployment. The sandbox checks
  prove composition, populated rendering and graceful degradation only.
- Heavy compute still runs on the main thread; moving alert evaluation / cohort
  aggregation to a Web Worker is a clean next step (not faked here).
- Large tables aren't virtualised yet; fine at current row counts, worth adding if
  the leaderboard/positions grow.
