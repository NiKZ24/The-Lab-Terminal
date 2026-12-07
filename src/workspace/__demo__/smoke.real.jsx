/* Headless runtime verification (phase 2/4): render the REAL workspace with the
   REAL panels, both with realistic populated data and in the loading state.
   Asserts nothing throws, every default tile resolves to a real panel, and data
   actually renders. Run via esbuild→node (see verify command). */

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { DataCtx } from "../../data/DataProvider";
import WorkspaceGrid from "../WorkspaceGrid";
import BuildStamp from "../../components/BuildStamp";
import Landing from "../../pages/Landing";
import { registerRealPanels } from "../panels";
import { actions, terminal } from "../../store/terminal";

registerRealPanels();

/* ── realistic populated bundle (matches the real hook shapes) ──────────── */
const COINS = ["BTC", "ETH", "SOL", "HYPE", "XRP"];
const PX = { BTC: 104213, ETH: 3284, SOL: 178.4, HYPE: 28.9, XRP: 2.21 };
const rows = COINS.map((coin, i) => ({
  coin, mark: PX[coin], chg: (i % 2 ? -1 : 1) * (1.2 + i), apr: (i % 2 ? -1 : 1) * (8 + i * 4),
  funding: 0.0001 * (i + 1), oi: 1e9 / (i + 1), vol: 4e9 / (i + 1), volOi: 2 + i * 0.3, maxLev: 50 - i * 5,
}));
const byCoin = {}; rows.forEach((r) => { byCoin[r.coin] = r; });
const hist = new Map();
COINS.forEach((c, j) => hist.set(c, Array.from({ length: 30 }, (_, k) => [Date.now() - (30 - k) * 6e4, PX[c] * (1 + Math.sin((k + j) / 4) * 0.01)])));

const populated = {
  markets: { data: { rows, byCoin, ts: Date.now() - 3000, universe: COINS }, err: null, latency: 46, tick: 1, hist: { current: hist }, oiHist: { current: new Map() }, reload() {} },
  whales: { data: {}, tick: 1, takeEvents: () => [], reload() {} },
  lb: {
    rows: Array.from({ length: 12 }, (_, i) => ({
      addr: "0x" + String(1000 + i).padStart(40, "a"), displayName: i < 3 ? ["Alpha", "Bravo", "Cosmo"][i] : null,
      accountValue: 5e6 / (i + 1),
      windows: {
        day: { pnl: (6 - i) * 1e5, roi: 0.12 - i * 0.01, vlm: 2e7 / (i + 1) },
        week: { pnl: (6 - i) * 5e5, roi: 0.3, vlm: 1e8 }, month: { pnl: (6 - i) * 2e6, roi: 0.8, vlm: 5e8 }, allTime: { pnl: (6 - i) * 1e7, roi: 2.2, vlm: 2e9 },
      },
    })), err: null, reload() {},
  },
  pos: {
    agg: {
      wallets: 42,
      rows: COINS.map((coin, i) => {
        const longN = 1e6 * (5 - i), shortN = 6e5 * (i + 1), total = longN + shortN;
        return { coin, longN, shortN, longC: 8 - i, shortC: i + 2, total, lsRatio: shortN ? longN / shortN : Infinity, majSide: longN >= shortN ? "LONG" : "SHORT", majPct: Math.max(longN, shortN) / total * 100, pnl: (3 - i) * 1e5 };
      }),
    }, progress: 1, err: null, reload() {},
  },
  news: { items: Array.from({ length: 6 }, (_, i) => ({ id: "n" + i, title: "Market headline number " + (i + 1) + " on funding and flows", url: "https://example.com/" + i, source: ["Wire A", "Wire B", "Wire C"][i % 3], ts: Date.now() - i * 36e5, sent: i % 3 === 0 ? 2 : i % 3 === 1 ? -2 : 0, cats: ["BTC", i % 2 ? "macro" : "defi"] })), err: null, reload() {} },
  fng: { v: { value: 72, label: "Greed" }, err: null },
  macro: { dxy: { v: 104.2, date: "2026-06-14" }, dxyErr: null, us10y: { v: 4.21, date: "2026-06-14" }, us10yErr: null, glob: { mcap: 3.4e12, mcapChg: 1.8, btcD: 54.2, ethD: 17.1 }, globErr: null, reload() {} },
  spot: { data: { BTC: { px: 104100, chg: 2.3 }, ETH: { px: 3280, chg: -1.0 }, SOL: { px: 177.6, chg: 5.2 } }, err: null },
  watchlist: ["BTC", "ETH", "SOL"], setWatchlist() {}, wallets: [], setWallets() {},
  rules: [], setRules() {}, rulesReady: true, log: [], setLog() {},
  settings: { sound: false, chartMode: "native", interval: "1h" },
};

const loading = {
  markets: { data: null, err: null, latency: null, tick: 0, hist: { current: new Map() }, oiHist: { current: new Map() }, reload() {} },
  whales: { data: {}, tick: 0, takeEvents: () => [], reload() {} },
  lb: { rows: null, err: null, reload() {} },
  pos: { agg: null, progress: 0, err: null, reload() {} },
  news: { items: null, err: null, reload() {} },
  fng: { v: null, err: null },
  macro: { dxy: null, dxyErr: null, us10y: null, us10yErr: null, glob: null, globErr: null, reload() {} },
  spot: { data: null, err: null },
  watchlist: ["BTC", "ETH"], setWatchlist() {}, wallets: [], setWallets() {},
  rules: [], setRules() {}, rulesReady: false, log: [], setLog() {},
  settings: { sound: false, chartMode: "native", interval: "1h" },
};

/* ── run ────────────────────────────────────────────────────────────────── */
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok  " + m); } else { fail++; console.log("  XX  " + m); } };
const dec = (s) => s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

const order = terminal.getState().workspaces.order;
const wsNames = terminal.getState().workspaces.map;
const expect = {
  overview: ["Watchlist", "Macro & Regime", "Scanner", "BTC"],
  charting: ["PERP", "Charting"],
  smartmoney: ["Tracked Wallets", "Global Leaderboard", "Cohort Positioning", "Alpha"],
  derivatives: ["Order Book", "Funding Monitor", "Open Interest", "Funding History", "Whale Tape"],
  news: ["News & Sentiment", "Market headline", "Greed"],
};

function renderWS(id, bundle, tag) {
  let html = "";
  try {
    actions.setActiveWorkspace(id);
    html = renderToStaticMarkup(React.createElement(DataCtx.Provider, { value: bundle }, React.createElement(WorkspaceGrid)));
  } catch (e) {
    ok(false, `[${tag}] ${id} render threw: ` + (e && e.message));
    return;
  }
  ok(html.length > 400, `[${tag}] ${id} produced markup (${html.length}b)`);
  const H = dec(html);
  ok(!H.includes("Unknown panel"), `[${tag}] ${id} every tile resolved to a real panel`);
  ok(H.includes(wsNames[id].name), `[${tag}] ${id} active tab shows "${wsNames[id].name}"`);
}

console.log("\n— populated data —");
order.forEach((id) => {
  renderWS(id, populated, "live");
  // content assertions only meaningful with populated data
  if (expect[id]) {
    actions.setActiveWorkspace(id);
    const html = dec(renderToStaticMarkup(React.createElement(DataCtx.Provider, { value: populated }, React.createElement(WorkspaceGrid))));
    expect[id].forEach((m) => ok(html.includes(m), `[live] ${id} contains "${m}"`));
  }
});

console.log("\n— loading state (graceful degradation) —");
order.forEach((id) => renderWS(id, loading, "wait"));

actions.openEvidenceDesk();
const deskHtml = dec(renderToStaticMarkup(React.createElement(DataCtx.Provider,{value:loading},React.createElement(WorkspaceGrid))));
ok(deskHtml.includes("Decision workspace") && deskHtml.includes("Market scanner") && !deskHtml.includes("Unknown panel"),"Evidence Desk renders with no network or account");
ok(deskHtml.includes("Top losers") && deskHtml.includes("Minimum 24h volume") && deskHtml.includes("Current ranked values") && deskHtml.includes("Ranking and quote values are withheld"),"Market scanner renders fresh-only ranking controls and unavailable state");
actions.openEvidenceDesk();
ok(terminal.getState().workspaces.order.filter(x=>x==="evidence-desk").length===1,"Evidence Desk opens without duplication");
const stampHtml = dec(renderToStaticMarkup(<BuildStamp info={{stage:"preview",branch:"v4-evidence-desk",sha:"a".repeat(40)}} />));
ok(stampHtml.includes("preview · v4-evidence-desk · aaaaaaa"),"Build stamp renders explicit preview provenance");
const landingHtml = dec(renderToStaticMarkup(<Landing />));
ok(landingHtml.includes("V4.11") && landingHtml.includes("Manual AI review") && landingHtml.includes("commit unverified") && !landingHtml.includes("Live feeds online"),"Landing shows honest build and capabilities without live claims");
console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
