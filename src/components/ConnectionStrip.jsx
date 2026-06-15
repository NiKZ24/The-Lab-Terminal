/* ============================================================================
   THE LAB TERMINAL — connection health strip  (v3, phase 4)

   Surfaces the freshness model the panels already track, in one place: per-feed
   source, live/stale/down state, latency and age. Honest by construction — it
   reports exactly what each hook exposes (a feed with no data shows "connecting"
   or "unreachable", never a fake green light).
   ============================================================================ */

import React from "react";
import { Activity } from "lucide-react";
import { Panel } from "./index";
import { useNow } from "../hooks/timing";
import { useData } from "../data/DataProvider";
import { ago } from "../lib/format";

function stateOf(hasData, hasErr) {
  if (hasErr && !hasData) return "down";
  if (hasData) return "live";
  return "wait";
}
const DOT = { live: "ok", wait: "warn", down: "err" };
const LABEL = { live: "live", wait: "connecting", down: "unreachable" };

export function useFeedHealth() {
  const d = useData();
  const now = useNow(2000);
  const m = d.markets;
  return [
    {
      key: "hl", name: "Hyperliquid", note: "marks · funding · OI · 6s",
      state: stateOf(!!m.data, !!m.err),
      detail: m.err ? "feed error" : m.latency != null ? m.latency + "ms · " + (m.data ? ago(m.data.ts, now) : "—") : (m.data ? ago(m.data.ts, now) : "—"),
    },
    {
      key: "cg", name: "CoinGecko", note: "spot · global",
      state: stateOf(!!d.spot.data || !!d.macro.glob, !!d.spot.err && !!d.macro.globErr),
      detail: (d.spot.err && d.macro.globErr) ? "feed error" : (d.spot.data || d.macro.glob ? "ok" : "—"),
    },
    {
      key: "news", name: "News wire", note: "multi-source",
      state: stateOf(!!d.news.items, !!d.news.err),
      detail: d.news.err ? "all sources blocked" : d.news.items ? d.news.items.length + " items" : "—",
    },
    {
      key: "lb", name: "Leaderboard", note: "HL · unofficial",
      state: stateOf(!!(d.lb.rows && d.lb.rows.length), !!d.lb.err),
      detail: d.lb.err ? "endpoint changed?" : d.lb.rows ? d.lb.rows.length + " traders" : "—",
    },
    {
      key: "macro", name: "Macro", note: "DXY · UST10Y",
      state: stateOf(!!(d.macro.dxy || d.macro.us10y), !!(d.macro.dxyErr && d.macro.us10yErr)),
      detail: (d.macro.dxyErr && d.macro.us10yErr) ? "relays blocked" : (d.macro.dxy || d.macro.us10y ? "ok" : "—"),
    },
  ];
}

/* Compact inline form for the header. */
export function HealthDots() {
  const feeds = useFeedHealth();
  return (
    <div className="hdr-health" title="Live feed health">
      {feeds.map((f) => (
        <span className="hh" key={f.key} title={f.name + " — " + LABEL[f.state] + (f.detail ? " · " + f.detail : "")}>
          <span className={"dot " + DOT[f.state]} />{f.name.split(" ")[0].slice(0, 4).toUpperCase()}
        </span>
      ))}
    </div>
  );
}

/* Full panel form for the workspace. */
export function ConnectionStrip() {
  const feeds = useFeedHealth();
  const liveN = feeds.filter((f) => f.state === "live").length;
  return (
    <Panel title="Connection Health" icon={Activity} source="ALL FEEDS"
      status={feeds.some((f) => f.state === "down") ? "stale" : "live"} bodyClass="pad0"
      right={<span className="mono dim2" style={{ fontSize: 10 }}>{liveN}/{feeds.length} live</span>}>
      <table className="tbl">
        <thead><tr><th>Feed</th><th>Source</th><th className="ta-r">State</th><th className="ta-r">Detail</th></tr></thead>
        <tbody>
          {feeds.map((f) => (
            <tr key={f.key}>
              <td><span className="coin-sym">{f.name}</span></td>
              <td className="dim2" style={{ fontSize: 11 }}>{f.note}</td>
              <td className="ta-r">
                <span className={"tag " + (f.state === "live" ? "long" : f.state === "down" ? "short" : "est")}>
                  {LABEL[f.state]}
                </span>
              </td>
              <td className="ta-r dimtxt mono" style={{ fontSize: 11 }}>{f.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
