# The Lab Terminal — v3

A monitoring-only crypto market-intelligence terminal — perps, spot, derivatives,
smart-money flows, news & sentiment — built on **free, keyless public feeds**
(Hyperliquid, CoinGecko, CryptoCompare, Frankfurter/ECB, US Treasury).

> **Monitoring only — no execution.** Nothing in this app can place, size, cancel,
> or sign an order, and there is no wallet-signing path anywhere in the code.
> Every panel labels its source, freshness and latency, and degrades gracefully
> when a feed is unreachable.

v3 rebuilds the shell on a **composable tiling workspace**: a global store drives
the focused symbol/wallet, panels are arranged into saveable workspaces, and one
click in any panel cross-filters the whole terminal.

---

## Quick start (local)

Requires **Node 18+**.

```bash
npm install
npm run dev          # → http://localhost:5173
```

Build & preview a production bundle:

```bash
npm run build        # → dist/
npm run preview      # serve dist/ locally
```

The composable-workspace design demo (isolated, separate bundle):

```bash
npm run demo         # → http://localhost:5173 (workspace-demo.html)
npm run build:demo   # → dist-demo/
```

---

## Backend (Supabase) — only needed for auth/invites/saved prefs

The terminal authenticates with Supabase and stores per-user preferences
(watchlist, tracked wallets, alert rules, saved workspaces) in a single `prefs`
JSON blob, protected by Row-Level Security.

To point it at **your own** Supabase project:

1. Create a project at supabase.com.
2. Run `supabase/schema.sql` in the Supabase SQL editor (creates the `profiles`
   table, RLS policies and the invite-code flow).
3. In `src/lib/supabase.js`, set:
   - `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the anon key is browser-safe — access
     is controlled entirely by RLS),
   - `ADMIN_EMAIL` — the single account allowed to generate invite codes.

The feeds and the whole terminal UI work without any of this; auth only gates the
landing → invite → dashboard flow and the cloud-synced prefs.

---

## Deploy (Vercel)

Import the repo on vercel.com → it auto-detects **Vite**:

- Build command: `npm run build`
- Output directory: `dist`

The serverless relays in `api/` (`leaderboard.js`, `news.js`, `us10y.js`) deploy
automatically alongside the static site — they're thin CORS/best-effort proxies
for feeds that block direct browser calls. No environment variables are required
for the default configuration.

---

## Verifying

Two headless checks run without a browser or network (they use realistic mock data
shaped exactly like the live feeds):

```bash
# indicator math (VWAP / EMA / SMA) — pure unit tests
./node_modules/.bin/esbuild verify/indicators.test.js --bundle --platform=node \
  --format=cjs --outfile=/tmp/ind.cjs && node /tmp/ind.cjs

# every default workspace renders with populated data + degrades while loading
./node_modules/.bin/esbuild src/workspace/__demo__/smoke.real.jsx --bundle \
  --platform=node --format=cjs --jsx=automatic --loader:.css=empty \
  --outfile=/tmp/smoke.cjs && node /tmp/smoke.cjs
```

> Live-feed behaviour, Supabase auth and the Vercel `/api` relays can only be
> verified with network access — i.e. on your machine / deployment, not in the
> build sandbox. The checks above prove the app composes, renders populated, and
> never crashes before data arrives.

---

## Project layout

```
src/
  store/terminal.js        global store (focus, settings, workspaces) — zero-dep
  data/DataProvider.jsx    runs shared feeds once, exposes them via context
  workspace/               composable tiling workspace (grid, tiles, registry)
    panels.jsx             registers every real panel as a workspace tile
  panels/                  the panels themselves (overview, charts, derivatives,
                           smartMoney, news, alerts) — reused from v2
  alerts/engine.js         monitoring-only alert-rule engine
  components/              shared UI (Panel, Num, charts, ConnectionStrip, …)
  hooks/data.js            all feed hooks (Hyperliquid, CoinGecko, …)
  lib/indicators.js        pure VWAP / EMA / SMA math (unit-tested)
  design/                  tokens.css, v3.css (shell + motion), motion-reference.html
api/                       Vercel serverless feed relays
supabase/schema.sql        DB schema + RLS + invite flow
verify/                    headless test entrypoints
```

See `ARCHITECTURE.md` for how the workspace, store and data layer fit together,
and `CHANGELOG.md` for what changed in v3.

## V4 Evidence Desk (development branch)
Open **Evidence Desk** in the terminal header. Binance USD-M public scanner, manually recorded portfolio & stress analysis, fixed breakout research simulation, actual-close journal, and a deterministic evidence brief. No orders, AI calls, authenticated exchange sync or fabricated signals. Ledger is local to the browser/account, unencrypted; don't use on a shared device. Never enter API secrets. Existing V3 workspaces remain unchanged. Vite dev supports the read-only Binance relay; live connectivity depends on deployment location/access restrictions. `npm test` runs pure engine and ledger tests; `npm run test:render` renders the real workspace headlessly. Apply `supabase/migrations/20261207_profile_permissions.sql` to the existing database after review before release; code commit does not migrate the deployed database.

### V4.1 research and signal intelligence
The Evidence Desk includes a manual, rate-bounded research scan and a Binance derivatives snapshot. Research shows an unlevered long price proxy, cash, double-cost sensitivity and three temporal blocks. All candidates remain unvalidated; no automatic trading or background alerts. Provider restrictions are surfaced, never bypassed.

### V4.2 prospective research
Register a 180-bar future window in the Evidence Desk before the first scored bar. The locked strategy/costs are evaluated only when the full window has closed, using complete Binance candles and a preceding warmup. Local manual research record only: no backdated registration via normal UI, no actual orders, no server-backed tamper proof or proven edge.

### V4.3 historical portfolio risk
Portfolio & risk can replay 90 aligned closed daily Binance mark returns across up to 12 recorded contracts after explicit consent to public symbol requests. The snapshot shows signed exposure, correlation and observed tail scenarios; all private position arithmetic stays in the browser. Not a liquidation or probability model.

### V4.4 account access
Preview management links from commit statuses are not terminal URLs. Use the deployment's Visit link with authorized Vercel access; do not bypass deployment protection. Account routing now distinguishes session/profile errors from signed-out state and offers password recovery completion. Supabase redirect allowlist, profile permissions migration, real login/reset and browser audit must be verified before production release.

### V4.9 public data verification
The keyless relay supports raw 4h/1d/1w Binance USD-M candles and bounded REST depth snapshots (100 default, 500/1000 optional; no cache). It is not the full continuously synchronized order book. Run `npm run probe:public` to make four actual BTCUSDT relay calls, validate closed OHLCV and exchange depth timestamps, and return nonzero for unavailable/stale data. A separate best-effort CI job runs the same probe; fixture CI success does not certify live connectivity. A provider access or rate-limit restriction stops the probe, never bypassed. This tests the relay handler's upstream access from the runner, not a deployed HTTP URL. Weekly/depth endpoints are available to future desk clients; existing UI is unchanged. No credentials, order routes, or paid feeds. See Binance USD-M Market Data reference: https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data .
