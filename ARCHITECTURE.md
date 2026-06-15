# The Lab Terminal — v3 Architecture & Build Plan

*Crypto market-intelligence terminal · monitoring-only · free/keyless data*

This document is the think-first deliverable for the next-gen build. It states
what is being built and why, the information architecture, the design language,
the module layout, the global-state design, an **honest** data-reliability table,
the phased plan, and how the work is verified. Phase 1 (the architectural spine)
is complete and verified; everything after it builds on this foundation.

---

## 1. Understanding & non-negotiables

The Lab is a "Bloomberg-of-crypto" read-only terminal: live perps, funding, open
interest, order books, trade tape, on-chain whale/clearinghouse data, macro
context, news and sentiment — for **watching markets, not trading them**.

v2 is already a strong, resilient ~3,900-line terminal: a polished monochrome
design system, a mature data layer (`src/hooks/data.js`) with reconnecting
WebSockets and multi-source fallbacks, Supabase auth + invite-gating +
per-user prefs, and honest labelling throughout. The job here is **not** a
rewrite — it is a genuine capability leap on top of that base, without
regressing any of it.

These constraints are treated as hard and are never traded away for polish:

1. **Monitoring only.** No order placement, no execution, no wallet signing, no
   transaction construction. Read, compute, visualise, alert. Nothing else.
2. **Honest data only.** Never fabricate a number. Every panel states its
   **source, age, and freshness**, and degrades visibly (stale / unavailable)
   rather than inventing a value. Derived or session-relative figures are
   labelled as such.
3. **Free & keyless.** Only public endpoints that need no API key
   (Hyperliquid public API, CoinGecko public, alternative.me, public Treasury
   data). No paid feeds, no secrets in the client.
4. **Logo is untouched.** `src/assets/logo.png` / `public/favicon.png` are not
   modified. (Confirmed: the production build still emits the identical
   `logo-*.png`.)
5. **Visual identity preserved.** Near-black monochrome; green/red reserved for
   data signal only; one cool-white accent; monospace tabular figures. The
   look is *formalised and elevated*, not reinvented.
6. **Stack discipline.** Vite + React, Supabase for auth/prefs, Vercel
   serverless under `/api`, no heavy dependencies without justification.
7. **No regressions.** Auth, invite gate, prefs persistence, every data feed,
   and the monitoring-only posture all keep working.

### The leap

The headline change is **how the terminal is composed**. v2 has five fixed tabs
that thread `selSym` / settings / wallet state through props to each panel. v3
replaces that with:

- a **composable tiling workspace** — every panel is a movable, resizable,
  removable tile; users compose their own workspaces and switch between them;
  layouts are saved per user; and
- a **global cross-filter store** — set the symbol once (anywhere) and every
  panel that cares reacts, with no prop-drilling and no whole-tree re-render.

That spine is what Phase 1 delivers and what every later phase plugs into.

---

## 2. Information architecture

v2 tabs map onto v3 default **workspaces** so nothing feels lost — but each is
now fully composable:

| Workspace | Default panels |
|---|---|
| **Overview** | Watchlist · Macro & Regime · Scanner (top movers) · Spot snapshot |
| **Charting** | Full-width chart (symbol-reactive) |
| **Smart Money** | Tracked wallets · Global leaderboard · Cohort positioning · Open positions · Liquidation map |
| **Derivatives** | Order book · Whale tape · Funding history · Funding monitor · Open interest |
| **News & Sentiment** | News wire · Fear & Greed · Headline bias · Hot topics |

A workspace is an ordered list of tiles. Each tile is `{ panel, w, h }`: a
registered panel key, a column span `w ∈ {4, 6, 8, 12}`, and a height preset
`h ∈ {sm, md, lg, xl}`. The grid flows in array order across a 12-column track,
so "reorder a panel" is just "reorder the array" — no x/y packing, no overlap
maths, predictable on every screen, and trivially serialisable for persistence.
Users can add panels from a grouped palette, duplicate or reset workspaces, and
create their own. On narrow viewports tiles collapse to full width.

> **Why discrete widths instead of free pixel-drag resize?** It keeps layouts
> coherent (no 1px-misaligned columns), serialises to a tiny JSON blob, and
> reads well at every breakpoint. Free-form `react-grid-layout`-style resize is
> a deliberate open option — see §7, it is a one-component swap because the
> store already abstracts placement.

---

## 3. Design language

The brief pins the visual identity, so the design move is **elevate, don't
reinvent**: the existing look is formalised into an explicit token layer that
later phases build against, while staying within the same restrained palette.

- **Surface:** near-black, layered by a small elevation ramp
  (`--bg` → `--bg2` → `--bg3`), separated by hairline borders rather than
  shadows. Calm, dense, screen-after-screen legible.
- **Colour = signal, not decoration.** Green/red mean *up/down / long/short*
  and nothing else. A single cool-white accent marks focus and interaction.
  Neutral greys carry all structure.
- **Type:** a monospace face for all figures with **tabular numerals**, so
  columns of prices and sizes line up to the digit; a clean sans for labels and
  prose. A compact type scale and spacing scale keep density without noise.
- **Motion:** quick and functional (a brief value-flash on data update); fully
  neutralised under `prefers-reduced-motion`.
- **Accessibility baseline:** visible `:focus-visible` rings, stated text
  contrast targets, semantic colours that also differ in shape/label so meaning
  never rests on colour alone. (Full a11y pass lands in Phase 5.)

These live as CSS custom properties in `src/design/tokens.css` (elevation,
hairlines, text, semantic up/down, accent, type/space/radius scales, motion
durations, a z-index ladder). They are additive over the v2 stylesheet — they
formalise the same values rather than replacing them, so nothing regresses.

---

## 4. Module & file structure

Phase 1 adds a self-contained `src/` foundation. Nothing in the existing app was
modified yet — these modules stand alone until Phase 2 wires them into the
Dashboard.

```
src/
  design/
    tokens.css            design tokens (elevation, semantic, type/space, motion, z-ladder)
  store/
    terminal.js           zero-dep external store + selector hook + actions + persistence bridge
  workspace/
    registry.js           panel registry: registerPanel / getPanel / panelGroups
    workspace.css         12-col grid, width/height presets, arrange-mode + drag styles
    Tile.jsx              one tile: width/height classes, per-tile error boundary, arrange controls
    WorkspaceGrid.jsx     orchestrator: workspace tabs, arrange toggle, add-panel palette, DnD reorder
    __demo__/             ⟵ verification harness only, NOT shipped
      demoPanels.jsx      realistic mock-data stand-ins registering all 19 default panels
      Demo.jsx            browser harness root (injects v2 CSS + tokens + workspace.css)
      main.jsx            browser entry for the harness
      smoke.jsx           headless render verifier (Node) — see §6
workspace-demo.html       harness HTML entry  (production index.html untouched)
vite.demo.config.js       isolated harness build config  (production vite.config.js untouched)
```

Existing v2 modules that Phase 2+ reuse unchanged: `hooks/data.js` (the data
layer), `auth/prefs.jsx` (`usePref` per-user JSONB blob), `lib/*`, `api/*`
(Vercel CORS relays), `components/index.jsx` (`Panel`, `Num`, `Pct`, etc.).

---

## 5. Global-state design

**Choice: a tiny external store via React 18 `useSyncExternalStore`, not React
Context.** `src/store/terminal.js` is ~50 lines of store machinery plus the
terminal's state shape and actions, with zero runtime dependencies.

**Why not Context?** A workspace can mount any panel anywhere, and many panels
read the selected symbol. With Context, changing the symbol re-renders every
consumer in the tree at once — fine for five fixed tabs, wasteful for fifteen
live, polling panels. The store gives **selector subscriptions**: a component
re-renders only when the exact slice it reads changes. Set the symbol → only the
chart, order book, funding-history (the symbol-reactive panels) re-render; the
grid, the toolbar, and unrelated panels do not. (This is asserted directly in
the smoke test: switching to `SOL` updates the chart and order book and nothing
forces a full-grid re-render.)

**State shape**

```
{
  selSym,            // the globally-focused symbol — the primary cross-filter
  selWallet,         // the globally-focused wallet (smart-money panels)
  editMode,          // arrange mode on/off
  settings,          // { sound, chartMode, interval }
  workspaces: {
    order: [...ids], // tab order
    active: id,
    map: { id: { id, name, tiles: [ { id, panel, w, h } ] } },
  },
}
```

**Actions** are the single write API (`setSym`, `setWallet`, `setEditMode`,
`setSetting`, `addTile` / `removeTile` / `stepTileWidth` / `stepTileHeight` /
`moveTile`, `setActiveWorkspace`, `newWorkspace` / `renameWorkspace` /
`duplicateWorkspace` / `deleteWorkspace`, `resetWorkspaces`). Invariants live
here, not in the UI — e.g. **the last workspace can never be deleted** (verified
in the smoke test), and widths only ever land on the discrete ladder.

**Persistence is a bridge, not a coupling.** The store knows nothing about
Supabase. `persistenceBridge(saved, setSaved)` connects it to the *existing*
per-user prefs blob (`usePref("terminal")` from `auth/prefs.jsx`): on load it
hydrates the store from saved state; thereafter it debounce-saves only the
persisted slices back through the same mechanism v2 already uses. Saved layouts
ride the exact path prefs already ride, so persistence does not regress and adds
no new storage surface. (Wired into the Dashboard root in Phase 2.)

---

## 6. How this is verified

The brief is explicit that a clean build is **not** proof. Phase 1 is verified
three ways, all reproducible offline:

1. **Headless runtime render** — `src/workspace/__demo__/smoke.jsx`
   `renderToStaticMarkup`s the real `WorkspaceGrid` for **every** workspace with
   populated data and asserts on the output. This catches what a build cannot:
   a lucide icon used in JSX but not imported throws *here*, as does any data
   shape the panels don't expect. It checks: every default panel resolves from
   the registry; each workspace renders the expected tiles; the store
   cross-filters (`setSym('SOL')` → chart + order book follow); arrange mode
   renders its toolbar and per-tile controls; and the empty-workspace and
   unknown-panel fallbacks render instead of crashing. **Result: 12/12 pass.**
2. **Demo browser bundle** — `vite build --config vite.demo.config.js` compiles
   the exact browser code path (both CSS files + the injected v2 stylesheet +
   the workspace). **Result: clean, 1507 modules.**
3. **Production build unchanged** — `npm run build` still succeeds with the new
   modules present, with the identical chunk split and the **same logo asset**.
   **Result: clean, 1566 modules, no regression.**

Reproduce:

```bash
# 1) headless render check
npx esbuild src/workspace/__demo__/smoke.jsx --bundle --platform=node \
  --format=cjs --jsx=automatic --outfile=/tmp/ws_smoke.cjs && node /tmp/ws_smoke.cjs

# 2) browser harness (open dist-demo/ or `vite --config vite.demo.config.js`)
vite build --config vite.demo.config.js

# 3) production build (unchanged)
npm run build
```

> **Honest limit of this environment.** This was assembled in a sandbox with no
> network access to the live data providers (Hyperliquid, CoinGecko,
> alternative.me, Treasury) or to Supabase. So the *spine* is verified here with
> realistic mock data; the **live feeds and the Vercel/Supabase wiring are
> verified on your side** by running the dev server and the real Dashboard. The
> Phase-1 panels are deliberately mock stand-ins (`__demo__/demoPanels.jsx`) —
> the real, already-working v2 data panels port onto this spine in Phase 2.

---

## 7. Phased plan

Each phase ends at a clean build **and** a runtime render check, and never
regresses the constraints in §1.

- **Phase 1 — Spine (done, verified).** Design tokens, global store + selector
  hook + actions + persistence bridge, panel registry, the tiling
  `WorkspaceGrid` + `Tile` with arrange/drag/resize and saved workspaces, and
  the three-way verification harness.
- **Phase 2 — Port the real panels.** Register the existing v2 panels
  (`src/panels/*`, `src/hooks/data.js`) as workspace tiles reading the store
  instead of props; wire the default workspaces to today's tabs; mount
  `persistenceBridge` in the Dashboard root so layouts save per user; remove the
  fixed-tab prop-drilling. The live data layer is reused as-is.
- **Phase 3 — Advanced charting.** Native canvas price chart with VWAP, funding
  and OI overlays, an order-book depth heatmap, CVD derived from the trade tape,
  and liquidation levels for the tracked-wallet cohort (clearly labelled).
  TradingView stays available as an alternative chart mode.
- **Phase 4 — Alerting & performance.** First-class alert-rule engine
  (price / funding / OI-Δ / positioning), command-driven actions, heavy compute
  moved to a Web Worker, virtualised long tables, and a connection-health /
  latency strip surfacing the freshness model the panels already track.
- **Phase 5 — Polish & docs.** Full accessibility pass (reduced-motion, focus
  order, contrast), responsive refinement, and the shipped README + this
  architecture doc + the changelog.

### Open decision for you

Discrete-width tiling (the current spine) vs. free-form pixel-drag resize
(`react-grid-layout`). The store abstracts placement, so this is a contained
swap — flagged as a genuine choice rather than decided silently.

---

## 8. Data reliability

The spirit of the honesty constraint: **state the provenance and confidence of
every number, and never fabricate the ones free/keyless data can't give.** Each
panel renders its source + freshness; this table is the master reference.

### Reliable — first-party / authoritative

| Data | Source | Notes |
|---|---|---|
| Perp marks, funding, OI, 24h vol | Hyperliquid `metaAndAssetCtxs` | ~6s poll, first-party |
| Candles / OHLCV | Hyperliquid `candleSnapshot` | first-party |
| Order book (L2) | Hyperliquid `l2Book` | first-party depth |
| Live trades / tape | Hyperliquid WebSocket | reconnecting stream |
| Funding history | Hyperliquid `fundingHistory` | first-party series |
| Per-wallet positions & fills | Hyperliquid `clearinghouseState` / `userFills` | **exact, not estimates** |
| Global market cap, dominance, spot | CoinGecko public `/global`, `/simple/price` | first-party |
| Fear & Greed index | alternative.me | daily |
| US 10Y yield | public Treasury data (via `/api` relay) | daily |

### Best-effort — can break; degrades visibly

| Data | Source | Notes |
|---|---|---|
| Global trader leaderboard | Hyperliquid stats endpoint | undocumented; may change without notice |
| DXY (dollar index) | computed from ECB reference rates | labelled **"calc"**, not an official DXY print |
| News wire | CryptoCompare → RSS fallbacks | multi-source; shows which source per item |

### Derived / session-relative — labelled as such

| Data | Basis | Why labelled |
|---|---|---|
| OI change (Δ) | session-relative | no free historical OI series → measured from session start |
| Liquidation map | tracked-wallet cohort only | **not market-wide**; a cohort view by construction |
| Cohort positioning long/short | tracked wallets | a sample, explicitly not total-market |
| Headline sentiment / bias | keyword heuristic | a heuristic, marked "heuristic" |

### Not possible on free/keyless data — never faked

True market-wide liquidation feed · full historical OI series across venues ·
market-wide aggregate OI by venue · cross-venue consolidated order flow. These
are surfaced as **unavailable** with a one-line reason, never invented.

---

## 9. Changelog

**v3 · Phase 1 — Architectural spine**
- Added a global terminal store (`src/store/terminal.js`): React 18
  `useSyncExternalStore` with selector subscriptions, the full action API, and a
  Supabase-prefs persistence bridge. Zero new runtime dependencies.
- Added a panel registry (`src/workspace/registry.js`) — panels self-register;
  the palette, default layouts, and tile renderer all read from it.
- Added the composable tiling workspace (`WorkspaceGrid.jsx`, `Tile.jsx`,
  `workspace.css`): movable / resizable / removable tiles on a 12-col flow grid,
  multiple saved workspaces, arrange mode with drag-reorder + keyboard reorder +
  add-panel palette + duplicate / reset, and a per-tile error boundary.
- Formalised the design system into explicit tokens (`src/design/tokens.css`),
  within the existing monochrome identity (additive, no regression).
- Added a three-way verification harness (`src/workspace/__demo__/`,
  `workspace-demo.html`, `vite.demo.config.js`): headless runtime render check
  (12/12 pass), demo browser bundle, and confirmation the production build is
  unchanged. Harness files are isolated and not shipped.
- Logo and production entry untouched; production build verified identical chunk
  split and identical logo asset.

---

# v3 Integration (how the workspace, store and feeds connect)

The Phase-1 spine (store + workspace + tokens) is now wired into the live app.

## Data flow

```
App.jsx
└─ PrefsProvider                         (per-user Supabase prefs blob)
   └─ Dashboard = DataProvider           (runs shared feeds ONCE)
      └─ DashboardInner                  (chrome only: header, palette, alerts, profile)
         └─ WorkspaceGrid                (renders the active workspace's tiles)
            └─ Tile → registry.render()  (each tile = a real panel wrapper)
               └─ <RealPanel … />        (reads store for focus, context for data)
```

- **`DataProvider`** calls the shared hooks (`useMarkets`, `useWhales`,
  `useLeaderboard`, `usePositioning`, `useNews`, `useFng`, `useMacro`, `useSpot`)
  exactly once and exposes them — plus the prefs-backed collections (watchlist,
  wallets, rules, log) and `settings` — through `DataCtx`. Self-contained panels
  (order book, tape, funding history, chart, wallet profile) keep calling their
  own hooks.
- **`workspace/panels.jsx`** registers each real panel as a thin tile wrapper. A
  wrapper reads the focused symbol/wallet from the store (subscribing only if the
  panel actually uses it) and the feeds from `useData()`, then renders the
  unchanged v2 panel component. The focused symbol is the cross-filter: clicking a
  row anywhere calls `actions.setSym`, and only the panels that depend on it
  re-render.
- **`store.selWallet`** is the "open wallet profile" signal — leaderboard /
  positions rows set it; `DashboardInner` renders the profile slideover from it.

## Persistence

`DataProvider` mounts `persistenceBridge(saved, setSaved)` against
`usePref("terminal", null)`: it hydrates the store from the saved blob on load and
debounce-saves focus + settings + workspace layouts back. The other prefs keys
(`watchlist`, `wallets`, `rules`, `log`) are untouched, so v2 prefs migrate as-is.

## Alerts (monitoring-only)

`alerts/engine.js` exposes `useAlertEngine({ markets, whales, rules, rulesReady,
wallets, setRules, fireAlert })`, called from `DashboardInner`. It evaluates rules
on each feed tick and only *notifies* (toast + log + optional sound). There is no
order/execution surface.

## Health

`components/ConnectionStrip.jsx` derives per-feed state (live / connecting /
unreachable + latency + age) from each hook's real fields — rendered compactly in
the header (`HealthDots`) and as an addable `health` panel.

## Charting

The native chart (`panels/charts.jsx`) overlays session VWAP and EMA(21) computed
by the pure functions in `lib/indicators.js` (unit-tested in `verify/`).

## Verification strategy

Because the sandbox has no network, feeds are verified with realistic,
feed-shaped mock data through a headless React render
(`workspace/__demo__/smoke.real.jsx`): every default workspace is rendered both
populated and in the loading state via `renderToStaticMarkup`, asserting nothing
throws, no tile falls back to "Unknown panel", and data actually appears. Indicator
math is covered by pure unit tests. Live feeds, auth and the `/api` relays are
verified on a networked machine.
