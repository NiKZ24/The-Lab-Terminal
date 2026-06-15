/* ============================================================================
   Phase-1 runtime smoke test (headless, no network, no browser).

   The brief is explicit: a clean `build` is not proof — render with realistic
   data and confirm it actually works. This renders the REAL <WorkspaceGrid>
   (same component the app ships) for every default workspace using
   renderToStaticMarkup, then exercises the things a build can't catch:
     • every panel referenced by a default workspace resolves from the registry
     • each workspace renders without throwing and emits the expected panels
     • a used-but-unimported lucide icon would throw here (the classic bug)
     • the global store cross-filters: setSym → symbol-reactive panels update
     • edit/arrange mode renders its controls and per-tile chrome
     • empty-workspace and unknown-panel fallbacks render instead of crashing
   Run via: node (after esbuild-bundling this file to CJS). Exits non-zero on
   the first failed assertion.
   ============================================================================ */

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import WorkspaceGrid from "../WorkspaceGrid.jsx";
import { actions, terminal, _internals } from "../../store/terminal";
import { defaultWorkspaces } from "../../store/terminal";
import { getPanel, hasPanel, panelGroups, allPanels } from "../registry";
import { registerDemoPanels } from "./demoPanels.jsx";

registerDemoPanels();

let passed = 0;
const fail = (msg, extra) => {
  console.error("\n  ✗ FAIL: " + msg);
  if (extra) console.error("    " + String(extra).slice(0, 600).replace(/\n/g, "\n    "));
  process.exit(1);
};
const ok = (msg) => { passed++; console.log("  ✓ " + msg); };
const render = (label) => {
  try { return renderToStaticMarkup(React.createElement(WorkspaceGrid)); }
  catch (e) { fail("render threw for " + label, e && (e.stack || e.message)); }
};
// renderToStaticMarkup HTML-escapes text, so normalise entities before matching
// (otherwise "Macro & Regime" wouldn't match the emitted "Macro &amp; Regime").
const norm = (s) => s
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'");
const has = (html, sub) => norm(html).indexOf(sub) !== -1;
const countTiles = (html) => (html.match(/data-tile=/g) || []).length;

console.log("\nThe Lab Terminal — Phase 1 workspace spine · runtime smoke test\n");

/* 1 ── every panel key referenced by a default layout is registered ───────── */
const defs = defaultWorkspaces();
const missing = [];
for (const wid of defs.order) {
  for (const t of defs.map[wid].tiles) if (!hasPanel(t.panel)) missing.push(wid + ":" + t.panel);
}
if (missing.length) fail("default workspaces reference unregistered panels", missing.join(", "));
ok("all " + defs.order.length + " default workspaces reference only registered panels (" + allPanels().length + " panels registered)");

/* 2 ── each default workspace renders, non-empty, with its expected panels ── */
const expected = {
  overview: { count: 4, titles: ["Watchlist", "Macro & Regime", "Scanner — Top Movers", "Spot Snapshot"] },
  charting: { count: 1, titles: ["Charting"] },
  smartmoney: { count: 5, titles: ["Tracked Wallets", "Global Leaderboard", "Cohort Positioning", "Open Positions", "Liquidation Map"] },
  derivatives: { count: 5, titles: ["Order Book", "Whale Tape", "Funding History", "Funding Monitor", "Open Interest Tracker"] },
  news: { count: 4, titles: ["News Wire", "Fear & Greed", "Headline Bias", "Hot Topics"] },
};
for (const wid of defs.order) {
  actions.setActiveWorkspace(wid);
  const html = render(wid);
  if (!html || html.length < 200) fail("workspace '" + wid + "' rendered suspiciously little markup", html);
  const exp = expected[wid];
  const n = countTiles(html);
  if (n !== exp.count) fail("workspace '" + wid + "' rendered " + n + " tiles, expected " + exp.count);
  for (const title of exp.titles) if (!has(html, title)) fail("workspace '" + wid + "' missing panel titled '" + title + "'");
  ok("workspace '" + wid + "' → " + n + " tiles, all expected panels present");
}

/* 3 ── global store cross-filter: change symbol, symbol-reactive panels follow */
actions.setActiveWorkspace("charting");
let html = render("charting@BTC");
if (!has(html, "BTC-USD")) fail("charting did not show the default BTC symbol");
actions.setSym("SOL");
html = render("charting@SOL");
if (has(html, "BTC-USD") || !has(html, "SOL-USD")) fail("setSym('SOL') did not propagate to the chart panel via the store");
actions.setActiveWorkspace("derivatives");
html = render("derivatives@SOL");
if (!has(html, "Order Book · SOL")) fail("symbol did not cross-filter into the order book panel");
ok("store cross-filter works: setSym('SOL') updates chart + order book (BTC → SOL)");
actions.setSym("BTC"); // restore

/* 4 ── arrange/edit mode renders its chrome + per-tile controls ───────────── */
actions.setActiveWorkspace("overview");
actions.setEditMode(true);
html = render("overview#edit");
for (const ctrl of ["Add panel", "New", "Duplicate", "Reset", "Done"]) if (!has(html, ctrl)) fail("edit toolbar missing '" + ctrl + "'");
if (!has(html, "/12")) fail("per-tile width control (the '/12' label) did not render in edit mode");
ok("arrange mode renders toolbar (Add panel · New · Duplicate · Reset · Done) and per-tile resize controls");
actions.setEditMode(false);

/* 5 ── add-panel palette source: panels are grouped for the picker ────────── */
const groups = panelGroups();
const groupNames = groups.map((g) => g.name);
for (const g of ["Markets", "Derivatives", "Smart Money", "News"]) if (!groupNames.includes(g)) fail("expected panel group '" + g + "' missing from the add-panel palette");
ok("add-panel palette is populated: " + groups.length + " groups (" + groupNames.join(", ") + ")");

/* 6 ── resilience: empty workspace + unknown panel render fallbacks, no crash */
actions.newWorkspace("Scratch");           // becomes active, empty
html = render("empty");
if (!has(html, "This workspace is empty")) fail("empty workspace did not render its empty-state");
ok("empty workspace renders a graceful empty-state");

actions.addTile("___does_not_exist___", 6, "md");
html = render("unknown-panel");
if (!has(html, "Unknown panel")) fail("a tile with an unregistered panel key did not render the fallback");
ok("unknown / removed panel renders a safe fallback instead of crashing the workspace");

/* 7 ── store invariants the UI relies on ──────────────────────────────────── */
const { WIDTHS } = _internals;
if (JSON.stringify(WIDTHS) !== JSON.stringify([4, 6, 8, 12])) fail("width preset ladder changed unexpectedly", JSON.stringify(WIDTHS));
actions.deleteWorkspace(terminal.getState().workspaces.active); // remove Scratch
let order = terminal.getState().workspaces.order;
while (order.length > 1) { actions.deleteWorkspace(order[order.length - 1]); order = terminal.getState().workspaces.order; }
actions.deleteWorkspace(order[0]); // attempt to delete the last one
if (terminal.getState().workspaces.order.length !== 1) fail("deleteWorkspace removed the final workspace — the grid must never be workspaceless");
ok("store guards hold: discrete width ladder intact, last workspace cannot be deleted");

console.log("\n  " + passed + " checks passed — workspace spine renders correctly with populated data.\n");
process.exit(0);
