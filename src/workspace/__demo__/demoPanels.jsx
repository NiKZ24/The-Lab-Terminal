/* ============================================================================
   Phase-1 DEMO panels — used only to verify the workspace spine renders with
   realistic, populated data (the brief's runtime-verification rule). These are
   mock-data stand-ins for the real v2 panels; they deliberately import NO CSS so
   the same modules can be headless-rendered in Node. In Phase 2 the real panels
   (which already exist in src/panels/*) get registered here instead.
   ============================================================================ */

import React from "react";
import {
  Layers, BarChart3, Gauge, TrendingUp, LineChart, Zap, Activity, Flame,
  Eye, Wallet, Radio, Newspaper,
} from "lucide-react";
import { registerPanel } from "../registry";
import { useTerminal, actions } from "../../store/terminal";

/* ── mock data, shaped like the real Hyperliquid-derived rows ──────────── */
const COINS = [
  { coin: "BTC", mark: 104213.5, chg: 2.41, apr: 11.3, oi: 1.82e9, vol: 4.1e9 },
  { coin: "ETH", mark: 3284.12, chg: -1.12, apr: -6.4, oi: 0.91e9, vol: 2.2e9 },
  { coin: "SOL", mark: 178.44, chg: 5.83, apr: 42.1, oi: 3.1e8, vol: 9.8e8 },
  { coin: "HYPE", mark: 28.91, chg: 8.12, apr: 121.7, oi: 1.4e8, vol: 5.2e8 },
  { coin: "XRP", mark: 2.214, chg: -0.44, apr: 4.2, oi: 1.1e8, vol: 3.1e8 },
  { coin: "DOGE", mark: 0.3821, chg: 3.10, apr: 18.9, oi: 0.9e8, vol: 2.8e8 },
];
const byCoin = Object.fromEntries(COINS.map((c) => [c.coin, c]));

const usd = (v) => {
  if (v == null) return "—";
  const a = Math.abs(v);
  if (a >= 1e9) return "$" + (v / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return "$" + (v / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return "$" + (v / 1e3).toFixed(1) + "K";
  return "$" + v.toFixed(2);
};
const pct = (v) => (v > 0 ? "+" : "") + v.toFixed(2) + "%";
const cls = (v) => (v > 0 ? "up" : v < 0 ? "dn" : "dim2");

/* ── reusable chrome mirroring the real <Panel> look (uses real CSS classes) */
function Card({ title, icon: I, source, status = "live", right, children, pad0 }) {
  return (
    <div className="panel" style={{ height: "100%" }}>
      <div className="panel-h">
        {I ? <I size={13} className="ph-ic" /> : null}
        <span className="ph-t">{title}</span>
        <div className="ph-r">
          {right}
          {source ? <span className="src-tag">{source}</span> : null}
          <span className={"live" + (status === "live" ? "" : " " + status)}>{status === "live" ? "LIVE · 3s" : status}</span>
        </div>
      </div>
      <div className={"panel-b" + (pad0 ? " pad0" : "")} style={{ flex: 1, minHeight: 0, overflow: "auto" }}>{children}</div>
    </div>
  );
}

/* ── Markets ───────────────────────────────────────────────────────────── */
function Watchlist({ ctx }) {
  const sel = useTerminal((s) => s.selSym);
  return (
    <Card title="Watchlist — Perps" icon={Layers} source="HYPERLIQUID" pad0>
      <table className="tbl">
        <thead><tr><th>Asset</th><th className="ta-r">Last</th><th className="ta-r">24h</th><th className="ta-r">Funding APR</th><th className="ta-r">OI</th></tr></thead>
        <tbody>
          {COINS.map((c) => (
            <tr key={c.coin} className={"row-click" + (c.coin === sel ? " sel" : "")} onClick={() => ctx.setSym(c.coin)}>
              <td className="coin-sym">{c.coin}</td>
              <td className="ta-r tnum">{c.mark.toLocaleString()}</td>
              <td className={"ta-r tnum " + cls(c.chg)}>{pct(c.chg)}</td>
              <td className={"ta-r tnum " + cls(c.apr)}>{pct(c.apr)}</td>
              <td className="ta-r tnum dimtxt">{usd(c.oi)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
function Scanner({ ctx }) {
  const rows = [...COINS].sort((a, b) => b.chg - a.chg);
  return (
    <Card title="Scanner — Top Movers" icon={BarChart3} source="HYPERLIQUID" pad0>
      <table className="tbl">
        <thead><tr><th>Asset</th><th className="ta-r">Last</th><th className="ta-r">24h</th><th className="ta-r">24h Vol</th></tr></thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.coin} className="row-click" onClick={() => ctx.setSym(c.coin)}>
              <td className="coin-sym">{c.coin}</td>
              <td className="ta-r tnum">{c.mark.toLocaleString()}</td>
              <td className={"ta-r tnum " + cls(c.chg)}>{pct(c.chg)}</td>
              <td className="ta-r tnum dimtxt">{usd(c.vol)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
function Spot({ ctx }) {
  return (
    <Card title="Spot Snapshot" icon={TrendingUp} source="COINGECKO" pad0>
      <table className="tbl">
        <thead><tr><th>Asset</th><th className="ta-r">Spot</th><th className="ta-r">Perp Basis</th></tr></thead>
        <tbody>
          {COINS.slice(0, 4).map((c) => (
            <tr key={c.coin}><td className="coin-sym">{c.coin}</td>
              <td className="ta-r tnum">{c.mark.toLocaleString()}</td>
              <td className="ta-r tnum dim2">+{(Math.random() * 4).toFixed(1)} bp</td></tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
function Macro() {
  const stats = [["DXY · USD Index", "104.62", "calc · ECB ref"], ["US 10Y Yield", "4.28%", "US Treasury"],
    ["Total Crypto MCap", "$3.41T", "+1.8% 24h"], ["BTC Dominance", "57.2%", "ETH.D 12.4%"]];
  return (
    <Card title="Macro & Regime" icon={Gauge} source="FREE FEEDS">
      <div className="stat-grid">
        {stats.map(([l, v, s]) => (
          <div key={l} className="stat-card"><div className="stat-l">{l}</div>
            <div className="stat-v tnum">{v}</div><div className="stat-s">{s}</div></div>
        ))}
      </div>
    </Card>
  );
}

/* ── Charting (reads the global symbol — the cross-filter demo) ────────── */
function Chart() {
  const sel = useTerminal((s) => s.selSym);
  const c = byCoin[sel] || COINS[0];
  return (
    <Card title="Charting" icon={LineChart} source="HL · candles">
      <div style={{ display: "flex", gap: 16, padding: "4px 2px 14px" }}>
        <div className="kpi" style={{ border: "none", padding: 0 }}>
          <div className="kpi-l">{sel}-USD · PERP</div>
          <div className="kpi-v tnum">{c.mark.toLocaleString()}</div>
        </div>
        <div className="kpi" style={{ border: "none", padding: 0 }}>
          <div className="kpi-l">24h</div><div className={"kpi-v tnum " + cls(c.chg)}>{pct(c.chg)}</div>
        </div>
        <div className="kpi" style={{ border: "none", padding: 0 }}>
          <div className="kpi-l">Funding APR</div><div className={"kpi-v tnum " + cls(c.apr)}>{pct(c.apr)}</div>
        </div>
      </div>
      <div style={{ height: 220, borderRadius: 4, background: "var(--bg2)", border: "1px solid var(--line)",
        display: "flex", alignItems: "center", justifyContent: "center", color: "var(--txt3)", fontFamily: "var(--mono)", fontSize: 11 }}>
        live candles for {sel} render here · click any symbol in another panel to switch
      </div>
    </Card>
  );
}

/* ── Derivatives ─────────────────────────────────────────────────────── */
function Orderbook() {
  const sel = useTerminal((s) => s.selSym);
  const c = byCoin[sel] || COINS[0];
  const mk = (n, side) => Array.from({ length: n }, (_, i) => ({
    px: c.mark * (1 + (side === "bid" ? -1 : 1) * (i + 1) * 0.0004), sz: (Math.random() * 8 + 0.5) }));
  return (
    <Card title={"Order Book · " + sel} icon={Layers} source="HL · l2Book" pad0>
      <div className="ob">
        <div className="ob-col"><div className="ob-head"><span>BID SIZE</span><span>PRICE</span></div>
          {mk(8, "bid").map((b, i) => (<div key={i} className="ob-row bid"><span className="num dim2">{b.sz.toFixed(3)}</span><span className="num up">{b.px.toFixed(1)}</span></div>))}
        </div>
        <div className="ob-col"><div className="ob-head"><span>PRICE</span><span>ASK SIZE</span></div>
          {mk(8, "ask").map((a, i) => (<div key={i} className="ob-row ask"><span className="num dn">{a.px.toFixed(1)}</span><span className="num dim2">{a.sz.toFixed(3)}</span></div>))}
        </div>
      </div>
    </Card>
  );
}
function Tape() {
  const rows = Array.from({ length: 10 }, (_, i) => {
    const c = COINS[i % COINS.length]; const buy = Math.random() > 0.5;
    return { coin: c.coin, side: buy ? "BUY" : "SELL", px: c.mark, sz: Math.random() * 5 + 0.2, n: c.mark * (Math.random() * 5 + 0.2) };
  });
  return (
    <Card title="Whale Tape — Live Trades" icon={Radio} source="HL · ws trades" pad0>
      <table className="tbl">
        <thead><tr><th>Time</th><th>Coin</th><th>Side</th><th className="ta-r">Notional</th></tr></thead>
        <tbody>{rows.map((t, i) => (
          <tr key={i}><td className="dim2">{i * 3 + "s"}</td><td className="coin-sym">{t.coin}</td>
            <td><span className={"tag " + (t.side === "BUY" ? "long" : "short")}>{t.side}</span></td>
            <td className="ta-r tnum">{usd(t.n)}</td></tr>))}
        </tbody>
      </table>
    </Card>
  );
}
function Funding({ ctx }) {
  const rows = [...COINS].sort((a, b) => Math.abs(b.apr) - Math.abs(a.apr));
  return (
    <Card title="Funding Monitor" icon={Zap} source="HYPERLIQUID" pad0>
      <table className="tbl">
        <thead><tr><th>Asset</th><th className="ta-r">Rate / h</th><th className="ta-r">APR</th></tr></thead>
        <tbody>{rows.map((c) => (
          <tr key={c.coin} className="row-click" onClick={() => ctx.setSym(c.coin)}>
            <td><span className="coin-sym">{c.coin}</span>{Math.abs(c.apr) >= 100 ? <Flame size={10} className="accc" style={{ marginLeft: 5 }} /> : null}</td>
            <td className="ta-r tnum dim2">{(c.apr / 24 / 365).toFixed(4)}%</td>
            <td className={"ta-r tnum " + cls(c.apr)}>{pct(c.apr)}</td></tr>))}
        </tbody>
      </table>
    </Card>
  );
}
function OI({ ctx }) {
  return (
    <Card title="Open Interest Tracker" icon={BarChart3} source="HYPERLIQUID"
      right={<span className="tag est">session-relative Δ</span>} pad0>
      <table className="tbl">
        <thead><tr><th>Asset</th><th className="ta-r">OI</th><th className="ta-r">Δ OI Session</th></tr></thead>
        <tbody>{COINS.map((c) => (
          <tr key={c.coin} className="row-click" onClick={() => ctx.setSym(c.coin)}>
            <td className="coin-sym">{c.coin}</td><td className="ta-r tnum">{usd(c.oi)}</td>
            <td className={"ta-r tnum " + cls(c.chg)}>{pct(c.chg / 2)}</td></tr>))}
        </tbody>
      </table>
    </Card>
  );
}
function FundingHist() {
  const sel = useTerminal((s) => s.selSym);
  return (
    <Card title={"Funding History · " + sel} icon={Activity} source="HL · funding">
      <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 120 }}>
        {Array.from({ length: 48 }, (_, i) => { const up = Math.sin(i / 4) >= 0; const h = Math.abs(Math.sin(i / 4)) * 100 + 4;
          return <div key={i} style={{ flex: 1, height: h + "%", background: up ? "var(--up)" : "var(--dn)", opacity: .8 }} />; })}
      </div>
      <div className="mono dim2" style={{ fontSize: 9, marginTop: 6 }}>7d hourly · positive = longs pay shorts</div>
    </Card>
  );
}

/* ── Smart Money ─────────────────────────────────────────────────────── */
function WalletBar() {
  return (
    <Card title="Tracked Wallets" icon={Wallet} source="HL CLEARINGHOUSE" status="stale" right={<span>2 tracked</span>}>
      <div className="in-row">
        <span className="chip"><span className="dot ok" /><b>whale.eth</b><span className="dimtxt">{usd(4.2e6)}</span></span>
        <span className="chip"><span className="dot ok" /><b>0x7a…3f</b><span className="dimtxt">{usd(880000)}</span></span>
      </div>
    </Card>
  );
}
function Leaderboard({ ctx }) {
  const rows = Array.from({ length: 8 }, (_, i) => ({ name: "0x" + (1000 + i).toString(16) + "…", pnl: (8 - i) * 1.2e6, roi: (8 - i) * 4.1 }));
  return (
    <Card title="Global Leaderboard" icon={TrendingUp} source="HL · UNOFFICIAL" pad0>
      <table className="tbl">
        <thead><tr><th>#</th><th>Trader</th><th className="ta-r">PnL</th><th className="ta-r">ROI</th></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i} className="row-click" onClick={() => ctx.setWallet(r.name)}>
            <td className="dim2">{i + 1}</td><td className="coin-sym">{r.name}</td>
            <td className="ta-r tnum up">{usd(r.pnl)}</td><td className="ta-r tnum up">{pct(r.roi)}</td></tr>))}
        </tbody>
      </table>
    </Card>
  );
}
function Positioning({ ctx }) {
  return (
    <Card title="Cohort Positioning" icon={Layers} source="DERIVED" right={<span className="tag est">28 wallets</span>} pad0>
      <table className="tbl">
        <thead><tr><th>Asset</th><th>Long / Short</th><th className="ta-r">Total</th><th className="ta-r">Maj.</th></tr></thead>
        <tbody>{COINS.map((c) => { const lp = 50 + c.chg * 4;
          return (<tr key={c.coin} className="row-click" onClick={() => ctx.setSym(c.coin)}>
            <td className="coin-sym">{c.coin}</td>
            <td><div style={{ display: "flex", height: 7, borderRadius: 3, overflow: "hidden", minWidth: 90, background: "var(--dn-soft)" }}>
              <div style={{ width: lp + "%", background: "var(--up)" }} /><div style={{ width: (100 - lp) + "%", background: "var(--dn)" }} /></div></td>
            <td className="ta-r tnum">{usd(c.oi)}</td>
            <td className="ta-r"><span className={"tag " + (lp >= 50 ? "long" : "short")}>{lp >= 50 ? "LONG" : "SHORT"}</span></td></tr>); })}
        </tbody>
      </table>
    </Card>
  );
}
function Positions() {
  return (
    <Card title="Open Positions — Live Clearinghouse" icon={Eye} source="HL CLEARINGHOUSE" right={<span>not estimates</span>} pad0>
      <table className="tbl">
        <thead><tr><th>Asset</th><th>Side</th><th className="ta-r">Notional</th><th className="ta-r">Lev</th><th className="ta-r">uPnL</th></tr></thead>
        <tbody>
          <tr><td className="coin-sym">BTC</td><td><span className="tag long">LONG</span></td><td className="ta-r tnum">{usd(2.1e6)}</td><td className="ta-r dim2">10×</td><td className="ta-r tnum up">{usd(184000)}</td></tr>
          <tr><td className="coin-sym">SOL</td><td><span className="tag short">SHORT</span></td><td className="ta-r tnum">{usd(640000)}</td><td className="ta-r dim2">5×</td><td className="ta-r tnum dn">-{usd(22000).slice(1)}</td></tr>
        </tbody>
      </table>
    </Card>
  );
}
function LiqMap() {
  return (
    <Card title="Liquidation Map" icon={Flame} right={<span className="tag est">tracked wallets only</span>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <span className="mono dim2" style={{ fontSize: 9, width: 56, textAlign: "right" }}>{(104000 + i * 240).toLocaleString()}</span>
            <div style={{ height: 12, width: (10 + Math.abs(Math.sin(i)) * 80) + "%", borderRadius: 2,
              background: i % 2 ? "var(--up-soft)" : "var(--dn-soft)", border: "1px solid " + (i % 2 ? "var(--up)" : "var(--dn)") }} />
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ── News ────────────────────────────────────────────────────────────── */
function NewsWire() {
  const items = ["Bitcoin reclaims $104K as ETF inflows accelerate", "Solana DEX volume hits record high",
    "Major exchange announces HYPE perp listing", "Ethereum L2 fees fall to multi-month low",
    "Fed minutes signal patience on rate path", "Stablecoin supply expands to new all-time high"];
  return (
    <Card title="News Wire" icon={Newspaper} source="CRYPTOCOMPARE" pad0>
      <div>{items.map((t, i) => (
        <div key={i} className="news-item">
          <div className="n-meta"><span className="sdot" style={{ background: i % 3 === 0 ? "#16c98a" : i % 3 === 1 ? "#fb3e57" : "#3a4257" }} />
            <span className="n-src">FEED</span><span>{i * 4 + 2}m ago</span></div>
          <span className="n-title">{t}</span>
        </div>))}
      </div>
    </Card>
  );
}
function Fng() {
  return (
    <Card title="Fear & Greed Index" icon={Gauge} source="ALTERNATIVE.ME">
      <div style={{ textAlign: "center", padding: "12px 0" }}>
        <div className="tnum" style={{ fontSize: 40, fontWeight: 700, color: "var(--up)" }}>72</div>
        <div className="mono up" style={{ fontSize: 11, letterSpacing: ".08em", textTransform: "uppercase" }}>Greed</div>
      </div>
    </Card>
  );
}
function Bias() {
  return (
    <Card title="Headline Bias" icon={Activity} right={<span className="tag est">heuristic</span>}>
      <div style={{ textAlign: "center", padding: "12px 0" }}>
        <div className="tnum" style={{ fontSize: 32, fontWeight: 700, color: "var(--up)" }}>+38</div>
        <div className="mono up" style={{ fontSize: 11 }}>Bullish tilt</div>
      </div>
    </Card>
  );
}
function Topics() {
  return (
    <Card title="Hot Topics" icon={Flame}>
      <div className="in-row">{["ETF", "Solana", "Funding", "L2", "Macro"].map((t, i) => (
        <span key={t} className="chip">{t} <b className="accc">{6 - i}</b></span>))}</div>
    </Card>
  );
}

/* ── register everything used by the default workspaces ────────────────── */
let _registered = false;
export function registerDemoPanels() {
  if (_registered) return; _registered = true;
  const R = (key, title, icon, group, render, defaultW = 6, defaultH = "md") =>
    registerPanel({ key, title, icon, group, render, defaultW, defaultH });

  R("watchlist", "Watchlist", Layers, "Markets", (ctx) => <Watchlist ctx={ctx} />, 8, "lg");
  R("scanner", "Scanner — Top Movers", BarChart3, "Markets", (ctx) => <Scanner ctx={ctx} />, 8, "lg");
  R("spot", "Spot Snapshot", TrendingUp, "Markets", (ctx) => <Spot ctx={ctx} />, 4, "md");
  R("macro", "Macro & Regime", Gauge, "Macro", () => <Macro />, 4, "md");
  R("chart", "Charting", LineChart, "Charting", () => <Chart />, 12, "xl");
  R("orderbook", "Order Book", Layers, "Derivatives", () => <Orderbook />, 4, "lg");
  R("tape", "Whale Tape", Radio, "Derivatives", () => <Tape />, 8, "lg");
  R("funding", "Funding Monitor", Zap, "Derivatives", (ctx) => <Funding ctx={ctx} />, 6, "lg");
  R("oi", "Open Interest", BarChart3, "Derivatives", (ctx) => <OI ctx={ctx} />, 6, "lg");
  R("fundinghist", "Funding History", Activity, "Derivatives", () => <FundingHist />, 12, "md");
  R("walletbar", "Tracked Wallets", Wallet, "Smart Money", () => <WalletBar />, 12, "sm");
  R("leaderboard", "Global Leaderboard", TrendingUp, "Smart Money", (ctx) => <Leaderboard ctx={ctx} />, 6, "lg");
  R("positioning", "Cohort Positioning", Layers, "Smart Money", (ctx) => <Positioning ctx={ctx} />, 6, "lg");
  R("positions", "Open Positions", Eye, "Smart Money", () => <Positions />, 12, "lg");
  R("liqmap", "Liquidation Map", Flame, "Smart Money", () => <LiqMap />, 12, "lg");
  R("newswire", "News Wire", Newspaper, "News", () => <NewsWire />, 8, "xl");
  R("fng", "Fear & Greed", Gauge, "News", () => <Fng />, 4, "md");
  R("bias", "Headline Bias", Activity, "News", () => <Bias />, 4, "md");
  R("topics", "Hot Topics", Flame, "News", () => <Topics />, 4, "sm");
}

export { actions };
