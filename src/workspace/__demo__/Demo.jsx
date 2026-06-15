/* ============================================================================
   Phase-1 visual harness — NOT shipped to users.

   Lets a human open the workspace spine in a real browser with realistic,
   populated data, exercise drag/resize/add/remove + saved workspaces, and watch
   the global store cross-filter every panel when the symbol changes. It mounts
   the real v2 stylesheet (so the monochrome identity is faithful) plus the new
   design tokens and workspace CSS. The production app (src/main.jsx → App.jsx)
   is untouched; this file is only referenced by workspace-demo.html.
   ============================================================================ */

import React from "react";
import { CSS } from "../../styles.js";        // the existing v2 design system (string)
import "../../design/tokens.css";              // formalised tokens (additive)
import "../workspace.css";                      // the workspace chrome
import { useTerminal } from "../../store/terminal";
import WorkspaceGrid from "../WorkspaceGrid.jsx";
import { registerDemoPanels } from "./demoPanels.jsx";

registerDemoPanels();

/* A minimal stand-in for the real terminal header. Its only job here is to
   prove the cross-filter: it subscribes to selSym and updates the moment any
   panel calls setSym — without the grid (or other panels) re-rendering. */
function DemoHeader() {
  const sym = useTerminal((s) => s.selSym);
  const wallet = useTerminal((s) => s.selWallet);
  return (
    <div className="topbar" style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 16px" }}>
      <strong style={{ letterSpacing: ".14em", textTransform: "uppercase", fontSize: 12 }}>The Lab</strong>
      <span className="dim2" style={{ fontSize: 11 }}>workspace spine · phase 1 harness</span>
      <span style={{ flex: 1 }} />
      <span className="src-tag">FOCUS</span>
      <span className="mono" style={{ fontWeight: 700 }}>{sym}</span>
      {wallet ? <span className="chip"><span className="dot ok" />{wallet}</span> : null}
    </div>
  );
}

export default function Demo() {
  return (
    <div className="app" style={{ minHeight: "100vh" }}>
      {/* inject the v2 stylesheet exactly as App.jsx does at runtime */}
      <style>{CSS}</style>
      <DemoHeader />
      <div style={{ padding: "0 16px 28px" }}>
        <WorkspaceGrid />
      </div>
    </div>
  );
}
