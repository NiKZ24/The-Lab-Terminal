/* ============================================================================
   THE LAB TERMINAL — alert rule engine  (v3)

   Lifted verbatim out of Dashboard so alerting is a first-class, testable unit
   instead of two effects buried in the app shell. It is and stays
   MONITORING-ONLY: rules observe the live feeds and *notify* (toast + log +
   optional sound). Nothing here can place, size, or cancel an order.

   Inputs are the already-running data hooks (no new fetching) plus the
   persisted rules and a `fireAlert(sev, msg)` sink owned by the UI.
   ============================================================================ */

import { useRef, useEffect } from "react";
import { fmtPct, fmtPx, fmtUsd, oiLookback, shortAddr } from "../lib/format";

export function useAlertEngine({ markets, whales, rules, rulesReady, wallets, setRules, fireAlert }) {
  const cooldown = useRef(new Map());

  /* market-driven rules: evaluated on every markets refresh */
  useEffect(() => {
    if (!markets.data || !rulesReady) return;
    const now = Date.now();
    const d = markets.data;
    const fireKeyed = (r, key, msg, sev) => {
      const k = r.id + ":" + key;
      if (now - (cooldown.current.get(k) || 0) < 5 * 60e3) return;
      cooldown.current.set(k, now);
      fireAlert(sev || "warn", msg);
      if (r.once) setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, enabled: false } : x)));
    };
    rules.filter((r) => r.enabled).forEach((r) => {
      if (r.type === "price_above" || r.type === "price_below") {
        const c = d.byCoin[r.coin]; if (!c) return;
        const hit = r.type === "price_above" ? c.mark >= r.value : c.mark <= r.value;
        if (hit) fireKeyed(r, r.coin, r.coin + " " + (r.type === "price_above" ? "≥" : "≤") + " " + fmtPx(r.value) + " — last " + fmtPx(c.mark));
      } else if (r.type === "pct_move") {
        const c = d.byCoin[r.coin];
        const h = markets.hist.current.get(r.coin);
        if (!c || !h || h.length < 2) return;
        const cut = now - r.windowMin * 60e3;
        let base = null;
        for (let i = h.length - 1; i >= 0; i--) { if (h[i][0] <= cut) { base = h[i][1]; break; } }
        if (base == null) {
          if (h[0][0] > cut + r.windowMin * 60e3 * 0.25) return; // not enough history yet
          base = h[0][1];
        }
        const mv = ((c.mark - base) / base) * 100;
        if (Math.abs(mv) >= r.value) fireKeyed(r, r.coin, r.coin + " " + fmtPct(mv) + " in " + r.windowMin + "m (" + fmtPx(base) + " → " + fmtPx(c.mark) + ")", Math.abs(mv) >= r.value * 1.6 ? "crit" : "warn");
      } else if (r.type === "funding_apr") {
        const list = r.coin && r.coin !== "ANY" ? [d.byCoin[r.coin]].filter(Boolean) : d.rows;
        list.forEach((c) => {
          if (Math.abs(c.apr) >= r.value) fireKeyed(r, c.coin, c.coin + " funding " + fmtPct(c.apr, 1) + " APR (" + (c.funding * 100).toFixed(4) + "%/h)");
        });
      } else if (r.type === "oi_change") {
        const c = d.byCoin[r.coin]; if (!c) return;
        const base = oiLookback(markets.oiHist, r.coin, r.windowMin);
        if (!base) return;
        const mv = ((c.oi - base) / base) * 100;
        if (Math.abs(mv) >= r.value) fireKeyed(r, r.coin, r.coin + " OI " + fmtPct(mv, 1) + " in " + r.windowMin + "m (" + fmtUsd(base) + " → " + fmtUsd(c.oi) + ")");
      }
    });
  }, [markets.tick, rulesReady]); // eslint-disable-line

  /* whale-driven rules: new/flipped positions from tracked wallets */
  useEffect(() => {
    const evs = whales.takeEvents();
    if (!evs.length) return;
    const wr = rules.filter((r) => r.enabled && r.type === "whale_open");
    const now = Date.now();
    evs.forEach((ev) => {
      if (ev.type === "close") return;
      const w = wallets.find((x) => x.addr === ev.addr);
      const name = (w && w.label) || shortAddr(ev.addr);
      wr.forEach((r) => {
        if (ev.notional >= r.value) {
          const k = r.id + ":" + ev.addr + ":" + ev.coin;
          if (now - (cooldown.current.get(k) || 0) < 60e3) return;
          cooldown.current.set(k, now);
          fireAlert("crit", "Whale " + name + " " + (ev.type === "flip" ? "flipped to" : "opened") + " " + ev.side + " " + ev.coin + " · " + fmtUsd(ev.notional));
          if (r.once) setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, enabled: false } : x)));
        }
      });
    });
  }, [whales.tick]); // eslint-disable-line
}
