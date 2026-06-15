/* ============================================================================
   THE LAB TERMINAL — panel registry  (v3 foundation)

   Every panel module registers itself here once, describing what it is and how
   to render it. The workspace's "add panel" palette, the default layouts, and
   the tile renderer all read from this registry — so adding a new panel to the
   product is a single `registerPanel({...})` call, with no edits to the grid,
   the palette, or a central switch statement.

   render(ctx) receives a small context: { sym, wallet, setSym, setWallet }.
   Real panels in later phases mostly read the store directly via `useTerminal`,
   so ctx stays intentionally thin.
   ============================================================================ */

const _panels = new Map();

export function registerPanel(def) {
  if (!def || !def.key || typeof def.render !== "function") {
    throw new Error("registerPanel: a `key` and a `render` function are required");
  }
  _panels.set(def.key, {
    group: "General",
    minW: 4,            // smallest column span this panel reads well at
    defaultW: 6,
    defaultH: "md",
    ...def,
  });
}

export function getPanel(key) {
  return _panels.get(key) || null;
}

export function hasPanel(key) {
  return _panels.has(key);
}

export function allPanels() {
  return Array.from(_panels.values());
}

// panels grouped for the add-panel palette, preserving insertion order
export function panelGroups() {
  const groups = new Map();
  for (const p of _panels.values()) {
    if (!groups.has(p.group)) groups.set(p.group, []);
    groups.get(p.group).push(p);
  }
  return Array.from(groups, ([name, panels]) => ({ name, panels }));
}

export function _resetRegistry() { _panels.clear(); }
