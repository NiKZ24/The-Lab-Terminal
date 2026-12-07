/* ============================================================================
   THE LAB TERMINAL — global store  (v3 foundation)

   Why this exists
   ---------------
   v2 threaded `selSym / setSelSym`, `wallets`, `settings`, etc. through props to
   every panel. That works for fixed tabs, but a freeform workspace mounts any
   panel anywhere, so prop-drilling stops scaling and a symbol change re-renders
   the whole tree. This is a tiny external store (React 18 `useSyncExternalStore`,
   zero dependencies) with *selector subscriptions*: a component re-renders only
   when the slice it reads actually changes. Set the symbol once → every panel
   that reads `selSym` reacts, nothing else does.

   Persistence is a BRIDGE, not a dependency. The store knows nothing about
   Supabase; `persistenceBridge` connects it to the existing per-user `prefs`
   blob (see auth/prefs.jsx) under a single key, so saved layouts ride the exact
   same mechanism as today and nothing regresses.
   ============================================================================ */

import { useRef, useSyncExternalStore } from "react";

/* ── generic store factory ─────────────────────────────────────────────── */

export function createStore(initialState) {
  let state = initialState;
  const listeners = new Set();

  const getState = () => state;

  // setState(patch) or setState(prev => patch). Shallow-merges patch into state.
  const setState = (patch) => {
    const part = typeof patch === "function" ? patch(state) : patch;
    if (!part || part === state) return;
    const next = { ...state, ...part };
    state = next;
    listeners.forEach((l) => l());
  };

  const subscribe = (l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };

  return { getState, setState, subscribe };
}

const IDENTITY = (s) => s;

/* Bind a `useStore(selector, isEqual?)` hook to a store instance.
   The ref-cache keeps the snapshot referentially stable when the selected
   slice is unchanged, which is what stops useSyncExternalStore from looping. */
export function makeUseStore(store) {
  return function useStore(selector = IDENTITY, isEqual) {
    const lastRef = useRef(undefined);
    const hasRef = useRef(false);

    const getSnapshot = () => {
      const next = selector(store.getState());
      if (hasRef.current) {
        const eq = isEqual ? isEqual(lastRef.current, next) : Object.is(lastRef.current, next);
        if (eq) return lastRef.current;
      }
      lastRef.current = next;
      hasRef.current = true;
      return next;
    };

    return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
  };
}

/* shallow equality — handy for selectors that return a fresh object/array */
export function shallowEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!Object.is(a[k], b[k])) return false;
  return true;
}

/* ── terminal state shape + defaults ───────────────────────────────────── */

const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

// A tile is a placed panel: which panel, how wide (col span 3–12), how tall (preset).
// The grid flows in array order, so reorder == reorder this array (no x/y packing).
const tile = (panel, w = 6, h = "md") => ({ id: uid(), panel, w, h });

// Default workspaces mirror v2's tabs so nothing feels lost — but every one of
// these is now movable / resizable / removable, and users can compose their own.
export function defaultWorkspaces() {
  return {
    order: ["overview", "charting", "smartmoney", "derivatives", "news"],
    active: "overview",
    map: {
      overview: {
        id: "overview", name: "Overview",
        tiles: [tile("watchlist", 8, "lg"), tile("macro", 4, "lg"),
                tile("scanner", 8, "lg"), tile("spot", 4, "lg")],
      },
      charting: {
        id: "charting", name: "Charting",
        tiles: [tile("chart", 12, "xl")],
      },
      smartmoney: {
        id: "smartmoney", name: "Smart Money",
        tiles: [tile("walletbar", 12, "sm"), tile("leaderboard", 6, "lg"),
                tile("positioning", 6, "lg"), tile("positions", 12, "lg"),
                tile("liqmap", 12, "lg")],
      },
      derivatives: {
        id: "derivatives", name: "Derivatives",
        tiles: [tile("orderbook", 4, "lg"), tile("tape", 8, "lg"),
                tile("fundinghist", 12, "md"), tile("funding", 6, "lg"),
                tile("oi", 6, "lg")],
      },
      news: {
        id: "news", name: "News & Sentiment",
        tiles: [tile("news", 8, "xl"), tile("macro", 4, "xl")],
      },
    },
  };
}

export function defaultState() {
  const ws = defaultWorkspaces();
  return {
    selSym: "BTC",
    selWallet: null,
    editMode: false,
    settings: { sound: false, chartMode: "tv", interval: "1h" },
    workspaces: ws,
  };
}

/* ── the terminal store instance + bound hook ──────────────────────────── */

export const terminal = createStore(defaultState());
export const useTerminal = makeUseStore(terminal);

const WIDTHS = [4, 6, 8, 12];        // discrete column spans the resizer cycles
const HEIGHTS = ["sm", "md", "lg", "xl"];
const clampIdx = (i, arr) => Math.max(0, Math.min(arr.length - 1, i));

function patchActiveTiles(fn) {
  terminal.setState((s) => {
    const { active, map } = s.workspaces;
    const cur = map[active];
    if (!cur) return null;
    const tiles = fn(cur.tiles.slice());
    return { workspaces: { ...s.workspaces, map: { ...map, [active]: { ...cur, tiles } } } };
  });
}

/* actions — the single write API panels and chrome use */
export const actions = {
  setSym: (coin) => terminal.setState({ selSym: coin }),
  setWallet: (addr) => terminal.setState({ selWallet: addr }),
  setEditMode: (on) => terminal.setState((s) => ({ editMode: typeof on === "function" ? on(s.editMode) : on })),
  setSetting: (key, val) =>
    terminal.setState((s) => ({ settings: { ...s.settings, [key]: typeof val === "function" ? val(s.settings[key]) : val } })),

  openEvidenceDesk: () => terminal.setState((s) => {
    const id = "evidence-desk", w = s.workspaces;
    if (w.map[id]) return { workspaces: { ...w, active: id } };
    return { workspaces: { ...w, active: id, order: [...w.order, id], map: { ...w.map, [id]: { id, name: "Evidence Desk", tiles: [tile("evidence", 12, "xl")] } } } };
  }),
  setActiveWorkspace: (id) =>
    terminal.setState((s) => (s.workspaces.map[id] ? { workspaces: { ...s.workspaces, active: id } } : null)),

  addTile: (panelKey, w = 6, h = "md") => patchActiveTiles((tiles) => [...tiles, tile(panelKey, w, h)]),
  removeTile: (tileId) => patchActiveTiles((tiles) => tiles.filter((t) => t.id !== tileId)),

  // cycle width / height through the discrete presets (dir: +1 / -1)
  stepTileWidth: (tileId, dir) =>
    patchActiveTiles((tiles) => tiles.map((t) => {
      if (t.id !== tileId) return t;
      const i = WIDTHS.indexOf(t.w);
      return { ...t, w: WIDTHS[clampIdx((i < 0 ? 1 : i) + dir, WIDTHS)] };
    })),
  stepTileHeight: (tileId, dir) =>
    patchActiveTiles((tiles) => tiles.map((t) => {
      if (t.id !== tileId) return t;
      const i = HEIGHTS.indexOf(t.h);
      return { ...t, h: HEIGHTS[clampIdx((i < 0 ? 1 : i) + dir, HEIGHTS)] };
    })),

  // move a tile from one index to another (drag-reorder or keyboard reorder)
  moveTile: (tileId, toIndex) =>
    patchActiveTiles((tiles) => {
      const from = tiles.findIndex((t) => t.id === tileId);
      if (from < 0) return tiles;
      const to = Math.max(0, Math.min(tiles.length - 1, toIndex));
      if (from === to) return tiles;
      const [moved] = tiles.splice(from, 1);
      tiles.splice(to, 0, moved);
      return tiles;
    }),

  newWorkspace: (name = "New workspace") =>
    terminal.setState((s) => {
      const id = "ws-" + uid();
      return {
        workspaces: {
          ...s.workspaces,
          order: [...s.workspaces.order, id],
          active: id,
          map: { ...s.workspaces.map, [id]: { id, name, tiles: [] } },
        },
      };
    }),
  renameWorkspace: (id, name) =>
    terminal.setState((s) => {
      const cur = s.workspaces.map[id];
      if (!cur) return null;
      return { workspaces: { ...s.workspaces, map: { ...s.workspaces.map, [id]: { ...cur, name } } } };
    }),
  duplicateWorkspace: (id) =>
    terminal.setState((s) => {
      const cur = s.workspaces.map[id];
      if (!cur) return null;
      const nid = "ws-" + uid();
      const copy = { id: nid, name: cur.name + " copy", tiles: cur.tiles.map((t) => ({ ...t, id: uid() })) };
      return {
        workspaces: { ...s.workspaces, order: [...s.workspaces.order, nid], active: nid, map: { ...s.workspaces.map, [nid]: copy } },
      };
    }),
  deleteWorkspace: (id) =>
    terminal.setState((s) => {
      if (s.workspaces.order.length <= 1) return null; // never delete the last one
      const order = s.workspaces.order.filter((x) => x !== id);
      const map = { ...s.workspaces.map }; delete map[id];
      const active = s.workspaces.active === id ? order[0] : s.workspaces.active;
      return { workspaces: { ...s.workspaces, order, active, map } };
    }),
  resetWorkspaces: () => terminal.setState({ workspaces: defaultWorkspaces() }),
};

/* ── persistence bridge ────────────────────────────────────────────────── */
// Connects the store to the existing per-user prefs blob. Call once from the
// Dashboard root with the [value,setValue,ready] tuple from `usePref("terminal")`.
// On ready → hydrate store from saved state; thereafter → debounce-save the
// persisted slices back through the same prefs mechanism. Returns an unsubscribe.

const PERSIST_KEYS = ["selSym", "selWallet", "settings", "workspaces"];

function pickPersisted(state) {
  const out = {};
  for (const k of PERSIST_KEYS) out[k] = state[k];
  return out;
}

export function persistenceBridge(saved, setSaved, { debounceMs = 500 } = {}) {
  // hydrate (shallow) — only keys we recognise, falling back to defaults
  if (saved && typeof saved === "object") {
    const base = defaultState();
    terminal.setState({
      selSym: saved.selSym || base.selSym,
      selWallet: saved.selWallet ?? base.selWallet,
      settings: { ...base.settings, ...(saved.settings || {}) },
      workspaces: saved.workspaces && saved.workspaces.map ? saved.workspaces : base.workspaces,
    });
  }

  let timer = null;
  let last = JSON.stringify(pickPersisted(terminal.getState()));
  const unsub = terminal.subscribe(() => {
    const snap = pickPersisted(terminal.getState());
    const str = JSON.stringify(snap);
    if (str === last) return; // nothing persisted changed (e.g. only editMode toggled)
    last = str;
    clearTimeout(timer);
    timer = setTimeout(() => setSaved(snap), debounceMs);
  });
  return () => { clearTimeout(timer); unsub(); };
}

export const _internals = { WIDTHS, HEIGHTS, tile, uid };
