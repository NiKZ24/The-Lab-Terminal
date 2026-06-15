/* ============================================================================
   THE LAB TERMINAL — data provider  (v3)

   v2 ran every data hook at the top of Dashboard and prop-drilled the results
   into the fixed tabs. The composable workspace mounts any panel anywhere, so
   that no longer scales. This provider runs the *shared* hooks exactly once and
   exposes them through context; each workspace panel reads only what it needs.
   (Panels with self-contained feeds — order book, tape, funding history, the
   chart, wallet profile — keep calling their own hooks, unchanged.)

   It also owns the bridge between the global terminal store and the existing
   per-user prefs blob, so saved layouts + settings + focus persist through the
   exact same mechanism v2 already used. Nothing about persistence regresses.
   ============================================================================ */

import React, { createContext, useContext, useEffect, useMemo } from "react";
import { usePref } from "../auth/prefs";
import { persistenceBridge, useTerminal } from "../store/terminal";
import {
  useFng, useLeaderboard, useMacro, useMarkets, useNews, usePositioning, useSpot, useWhales,
} from "../hooks/data";
import { DEFAULT_RULES, DEFAULT_WATCH } from "../lib/constants";

export const DataCtx = createContext(null);

export function useData() {
  const c = useContext(DataCtx);
  if (!c) throw new Error("useData must be used inside <DataProvider>");
  return c;
}

export function DataProvider({ children }) {
  // prefs-backed collections (unchanged keys → no migration needed)
  const [watchlist, setWatchlist] = usePref("watchlist", DEFAULT_WATCH);
  const [wallets, setWallets] = usePref("wallets", []);
  const [rules, setRules, rulesReady] = usePref("rules", DEFAULT_RULES);
  const [log, setLog] = usePref("log", []);

  // the store's persisted slice (focus + settings + workspaces) rides one key
  const [savedTerm, setSavedTerm, termReady] = usePref("terminal", null);
  const settings = useTerminal((s) => s.settings);

  // hydrate the store from prefs once, then debounce-save changes back
  useEffect(() => {
    if (!termReady) return undefined;
    return persistenceBridge(savedTerm, setSavedTerm);
  }, [termReady]); // eslint-disable-line

  // shared live feeds — run once for the whole terminal
  const markets = useMarkets();
  const addrList = useMemo(() => wallets.map((w) => w.addr), [wallets]);
  const whales = useWhales(addrList);
  const lb = useLeaderboard();
  const cohortAddrs = useMemo(() => {
    const top = lb.rows ? lb.rows.slice(0, 30).map((r) => r.addr) : [];
    return Array.from(new Set([...top, ...addrList]));
  }, [lb.rows, addrList]);
  const pos = usePositioning(cohortAddrs, markets);
  const news = useNews();
  const fng = useFng();
  const macro = useMacro();
  const spot = useSpot(watchlist);

  const value = useMemo(() => ({
    markets, whales, lb, pos, news, fng, macro, spot,
    watchlist, setWatchlist, wallets, setWallets,
    rules, setRules, rulesReady, log, setLog, settings,
  }), [markets, whales, lb, pos, news, fng, macro, spot, watchlist, wallets, rules, rulesReady, log, settings]);

  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}
