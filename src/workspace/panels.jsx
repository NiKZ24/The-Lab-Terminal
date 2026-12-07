/* ============================================================================
   THE LAB TERMINAL — real panel registry  (v3, phase 2)

   Wires the existing, already-working v2 panels into the composable workspace.
   Each tile is a thin wrapper that reads the focused symbol/wallet from the
   global store and the shared feeds from <DataProvider>, then renders the
   unchanged panel component. Panels that own their feeds (order book, tape,
   funding history, chart, wallet profile) just receive the symbol and fetch
   themselves, exactly as before. Adding a panel to the product = one
   registerPanel call here; the grid, palette and layouts pick it up for free.
   ============================================================================ */

import React from "react";
import {
  Activity, BarChart3, Eye, Flame, Gauge, Layers, LineChart, Newspaper,
  Radio, TrendingUp, Wallet, Zap,
} from "lucide-react";

import { registerPanel } from "./registry";
import DeskPanel from "../desk/DeskPanel.jsx";
import { actions, terminal, useTerminal } from "../store/terminal";
import { useData } from "../data/DataProvider";

import { MacroPanel, ScannerPanel, SpotPanel, WatchlistPanel } from "../panels/overview";
import { ChartTab } from "../panels/charts";
import { FundingHistPanel, FundingPanel, OIPanel, OrderbookPanel } from "../panels/derivatives";
import { LeaderboardPanel, LiqHeatmap, PositioningPanel, PositionsPanel, TapePanel, WalletBar } from "../panels/smartMoney";
import { NewsTab } from "../panels/news";
import { ConnectionStrip } from "../components/ConnectionStrip";

/* shared write helpers (stable identities) */
const setSelSym = actions.setSym;
const setSelWallet = actions.setWallet; // opening a wallet → store.selWallet drives the profile slideover
const setSettings = (u) => terminal.setState((s) => ({ settings: typeof u === "function" ? u(s.settings) : u }));

/* ── tile wrappers — each is a real component so its hooks are isolated ──── */
function WatchlistTile() {
  const d = useData(); const selSym = useTerminal((s) => s.selSym);
  return <WatchlistPanel markets={d.markets} watchlist={d.watchlist} setWatchlist={d.setWatchlist} selSym={selSym} setSelSym={setSelSym} />;
}
function ScannerTile() {
  const d = useData(); const selSym = useTerminal((s) => s.selSym);
  return <ScannerPanel markets={d.markets} selSym={selSym} setSelSym={setSelSym} />;
}
function MacroTile() { const d = useData(); return <MacroPanel macro={d.macro} fng={d.fng} markets={d.markets} />; }
function SpotTile() { const d = useData(); return <SpotPanel spot={d.spot} markets={d.markets} watchlist={d.watchlist} />; }
function ChartTile() {
  const d = useData(); const selSym = useTerminal((s) => s.selSym); const settings = useTerminal((s) => s.settings);
  return <ChartTab markets={d.markets} selSym={selSym} setSelSym={setSelSym} watchlist={d.watchlist} settings={settings} setSettings={setSettings} />;
}
function OrderbookTile() { const selSym = useTerminal((s) => s.selSym); const d = useData(); return <OrderbookPanel selSym={selSym} markets={d.markets} />; }
function TapeTile() { const d = useData(); return <TapePanel watchlist={d.watchlist} />; }
function FundingTile() { const d = useData(); return <FundingPanel markets={d.markets} setSelSym={setSelSym} />; }
function OITile() { const d = useData(); return <OIPanel markets={d.markets} setSelSym={setSelSym} />; }
function FundingHistTile() { const selSym = useTerminal((s) => s.selSym); return <FundingHistPanel selSym={selSym} />; }
function WalletBarTile() { const d = useData(); return <WalletBar wallets={d.wallets} setWallets={d.setWallets} whales={d.whales} />; }
function LeaderboardTile() { const d = useData(); return <LeaderboardPanel lb={d.lb} setSelWallet={setSelWallet} />; }
function PositioningTile() { const d = useData(); return <PositioningPanel pos={d.pos} markets={d.markets} setSelSym={setSelSym} />; }
function PositionsTile() { const d = useData(); return <PositionsPanel wallets={d.wallets} whales={d.whales} markets={d.markets} onProfile={setSelWallet} />; }
function LiqMapTile() { const d = useData(); return <LiqHeatmap wallets={d.wallets} whales={d.whales} markets={d.markets} />; }
function NewsTile() { const d = useData(); return <NewsTab news={d.news} fng={d.fng} />; }
function HealthTile() { return <ConnectionStrip />; }

/* ── registration ───────────────────────────────────────────────────────── */
let _done = false;
export function registerRealPanels() {
  if (_done) return; _done = true;
  const R = (key, title, icon, group, render, defaultW, defaultH, minW) =>
    registerPanel({ key, title, icon, group, render, defaultW, defaultH, minW: minW || 4 });

  R("evidence", "Evidence Desk", Gauge, "Decision workspace", () => <DeskPanel />, 12, "xl", 12);
  // Markets
  R("watchlist", "Watchlist", Layers, "Markets", () => <WatchlistTile />, 8, "lg", 6);
  R("scanner", "Scanner — Top Movers", BarChart3, "Markets", () => <ScannerTile />, 8, "lg", 6);
  R("spot", "Spot Snapshot", TrendingUp, "Markets", () => <SpotTile />, 4, "md");
  R("macro", "Macro & Regime", Gauge, "Markets", () => <MacroTile />, 4, "md");
  // Charting
  R("chart", "Charting", LineChart, "Charting", () => <ChartTile />, 12, "xl", 6);
  // Derivatives
  R("orderbook", "Order Book", Layers, "Derivatives", () => <OrderbookTile />, 4, "lg");
  R("tape", "Whale Tape", Radio, "Derivatives", () => <TapeTile />, 8, "lg", 6);
  R("funding", "Funding Monitor", Zap, "Derivatives", () => <FundingTile />, 6, "lg");
  R("oi", "Open Interest", BarChart3, "Derivatives", () => <OITile />, 6, "lg");
  R("fundinghist", "Funding History", Activity, "Derivatives", () => <FundingHistTile />, 12, "md", 6);
  // Smart Money
  R("walletbar", "Tracked Wallets", Wallet, "Smart Money", () => <WalletBarTile />, 12, "sm", 6);
  R("leaderboard", "Global Leaderboard", TrendingUp, "Smart Money", () => <LeaderboardTile />, 6, "lg");
  R("positioning", "Cohort Positioning", Layers, "Smart Money", () => <PositioningTile />, 6, "lg");
  R("positions", "Open Positions", Eye, "Smart Money", () => <PositionsTile />, 12, "lg", 6);
  R("liqmap", "Liquidation Map", Flame, "Smart Money", () => <LiqMapTile />, 12, "lg", 6);
  // News
  R("news", "News & Sentiment", Newspaper, "News", () => <NewsTile />, 8, "xl", 6);
  // System
  R("health", "Connection Health", Activity, "System", () => <HealthTile />, 6, "md");
}
