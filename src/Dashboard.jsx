/* ============================================================================
   THE LAB TERMINAL — app shell  (v3)

   v2 was five fixed tabs prop-drilling state into each panel. v3 runs entirely
   on the composable workspace + global store + <DataProvider>: the shell here
   owns only the chrome (command palette, header, alerts, account, wallet
   profile) and hands the body to <WorkspaceGrid>. Focus symbol/wallet, settings
   and saved layouts live in the store and persist through the per-user prefs
   blob. Auth, the invite gate, the alert engine, sound and every data feed are
   preserved. Still monitoring-only: nothing here can place an order.
   ============================================================================ */

import React, { lazy, Suspense, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Bell, KeyRound, Layers, LogOut, Search, User, Volume2, VolumeX, Zap } from "lucide-react";
import { useAuth } from "./auth/AuthProvider";
import logoImg from "./assets/logo.png";
import { Clocks, CommandPalette, ErrorBoundary, Num, Pct, Slideover, Ticker, Toasts } from "./components/index";
import { HealthDots } from "./components/ConnectionStrip";
import { DataProvider, useData } from "./data/DataProvider";
import { useAlertEngine } from "./alerts/engine";
import { actions, terminal, useTerminal } from "./store/terminal";
import { registerRealPanels } from "./workspace/panels";
import WorkspaceGrid from "./workspace/WorkspaceGrid";
import { beep, uid } from "./lib/format";
import { AlertsBody } from "./panels/alerts";
import { WalletProfile } from "./panels/smartMoney";
import { CSS } from "./styles";
import BuildStamp from "./components/BuildStamp";

const Admin = lazy(() => import("./pages/Admin"));

registerRealPanels(); // one-time: make every real panel available to the workspace

const setSettings = (u) => terminal.setState((s) => ({ settings: typeof u === "function" ? u(s.settings) : u }));

function DashboardInner() {
  const data = useData();
  const { markets, whales, rules, setRules, rulesReady, log, setLog, wallets, setWallets } = data;
  const selSym = useTerminal((s) => s.selSym);
  const selWallet = useTerminal((s) => s.selWallet);
  const settings = useTerminal((s) => s.settings);
  const workspaces = useTerminal((s) => s.workspaces);
  const { profile, user, signOut } = useAuth();

  const [toasts, setToasts] = useState([]);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [acct, setAcct] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  const soundRef = useRef(false);
  useEffect(() => { soundRef.current = !!settings.sound; }, [settings.sound]);

  useEffect(() => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap";
    document.head.appendChild(l);
    return () => { try { document.head.removeChild(l); } catch (e) { /* noop */ } };
  }, []);

  const dismissToast = useCallback((id) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const fireAlert = useCallback((sev, msg) => {
    const e = { id: uid(), ts: Date.now(), sev, msg };
    setLog((l) => [e, ...l].slice(0, 200));
    setToasts((ts) => [...ts.slice(-3), e]);
    setUnread((u) => u + 1);
    if (soundRef.current) beep();
    setTimeout(() => dismissToast(e.id), 9000);
  }, [dismissToast, setLog]);

  useAlertEngine({ markets, whales, rules, rulesReady, wallets, setRules, fireAlert });

  // command-palette "views" are the workspaces
  const views = useMemo(
    () => workspaces.order.map((id) => ({ id, label: workspaces.map[id].name, icon: Layers })),
    [workspaces]
  );

  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target && e.target.tagName) || "";
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); setCmdOpen((v) => !v); return; }
      if (typing) return;
      if (e.key === "/") { e.preventDefault(); setCmdOpen(true); return; }
      if (/^[1-9]$/.test(e.key)) { const id = terminal.getState().workspaces.order[+e.key - 1]; if (id) actions.setActiveWorkspace(id); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const universe = markets.data ? markets.data.universe : [];
  const hdrC = markets.data ? markets.data.byCoin[selSym] : null;

  return (
    <div className="app v3-app">
      <style>{CSS}</style>
      <datalist id="hl-universe">
        {universe.map((c) => <option key={c} value={c} />)}
      </datalist>

      <header className="v3-hdr">
        <div className="v3-brand">
          <img src={logoImg} alt="" className="v3-logo" />
          <div className="v3-brand-tx">
            <div className="v3-name">THE LAB</div>
            <div className="v3-sub">TERMINAL · V4.11</div>
            <BuildStamp />
          </div>
        </div>

        <button className="cmd-search v3-search" onClick={() => setCmdOpen(true)} title="Command palette  (Ctrl/Cmd-K)">
          <Search size={13} />
          <span>Search symbols, wallets, actions…</span>
          <span className="kbd">⌘K</span>
        </button>

        <div className="v3-hdr-right">
          <button className="ws-btn lab-desk-entry" onClick={actions.openEvidenceDesk} aria-pressed={workspaces.active === "evidence-desk"} title="Open Binance research and portfolio workspace"> <Layers size={13} aria-hidden="true" /> Evidence Desk</button>
          <div className="hdr-sym" title="Focused symbol — set by any panel">
            <span className="hs-lab">SYM</span>
            <span className="hs-sym">{selSym}</span>
            {hdrC ? <><Num v={hdrC.mark} /> <Pct v={hdrC.chg} /></> : <span className="dim2">—</span>}
          </div>
          <HealthDots />
          <Clocks />
          <button className={"icon-btn" + (settings.sound ? " on" : "")} title={settings.sound ? "Sound alerts: on" : "Sound alerts: off"}
            onClick={() => { const v = !settings.sound; actions.setSetting("sound", v); if (v) beep(); }}>
            {settings.sound ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <button className={"icon-btn" + (alertsOpen ? " on" : "")} title="Alerts & rules" onClick={() => { setAlertsOpen((o) => !o); setUnread(0); }}>
            <Bell size={14} />
            {unread > 0 ? <span className="bell-badge">{unread > 99 ? "99+" : unread}</span> : null}
          </button>
          <div style={{ position: "relative" }}>
            <button className={"icon-btn" + (acct ? " on" : "")} title="Account" onClick={() => setAcct((v) => !v)}><User size={14} /></button>
            {acct ? (
              <div className="acct-pop" style={{ top: 42, right: 0 }}>
                <div className="acct-row">
                  <div className="acct-email">{user && user.email}</div>
                  {profile && profile.is_admin ? <span className="acct-badge">ADMIN</span> : null}
                </div>
                {profile && profile.is_admin ? <button className="acct-item" onClick={() => { setAdminOpen(true); setAcct(false); }}><KeyRound size={13} /> Admin</button> : null}
                <button className="acct-item" onClick={signOut}><LogOut size={13} /> Sign out</button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main className="v3-main">
        <ErrorBoundary resetKey={workspaces.active} label="The workspace">
          <WorkspaceGrid />
        </ErrorBoundary>
      </main>

      <Ticker markets={markets} watchlist={data.watchlist} />
      <Toasts list={toasts} onClose={dismissToast} />

      <Slideover open={alertsOpen} onClose={() => setAlertsOpen(false)} title="Alerts & Rules" icon={Zap}>
        <AlertsBody rules={rules} setRules={setRules} log={log} setLog={setLog} universe={universe} settings={settings} setSettings={setSettings} />
      </Slideover>

      <Slideover open={adminOpen} onClose={() => setAdminOpen(false)} title="Admin" icon={KeyRound}>
        {adminOpen && profile && profile.is_admin ? <Suspense fallback={<div className="skel" style={{ height: 220 }} />}><Admin /></Suspense> : null}
      </Slideover>

      <ErrorBoundary resetKey={cmdOpen ? "open" : "closed"}>
        <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} markets={markets} tabs={views} setTab={actions.setActiveWorkspace} setSelSym={actions.setSym} />
      </ErrorBoundary>

      <ErrorBoundary resetKey={selWallet || "none"}>
        <WalletProfile addr={selWallet} onClose={() => actions.setWallet(null)}
          onTrack={(ad) => setWallets((ws) => (ws.some((w) => w.addr.toLowerCase() === ad.toLowerCase()) ? ws : [...ws, { addr: ad, label: "" }]))}
          isTracked={!!selWallet && wallets.some((w) => w.addr.toLowerCase() === selWallet.toLowerCase())} />
      </ErrorBoundary>
    </div>
  );
}

function Dashboard() {
  return (
    <DataProvider>
      <DashboardInner />
    </DataProvider>
  );
}

export { Dashboard };
