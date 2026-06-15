import React, { useEffect, useRef, useState } from "react";
import { LayoutGrid, Plus, Check, Copy, RotateCcw, X, Pencil } from "lucide-react";
import { useTerminal, actions, _internals } from "../store/terminal";
import { getPanel, panelGroups } from "./registry";
import Tile from "./Tile";

const sameWorkspaces = (a, b) => a === b; // store returns a fresh object only on change

export default function WorkspaceGrid() {
  const workspaces = useTerminal((s) => s.workspaces, sameWorkspaces);
  const editMode = useTerminal((s) => s.editMode);

  const { order, active, map } = workspaces;
  const ws = map[active] || { id: active, name: "—", tiles: [] };
  const tiles = ws.tiles;

  // ctx is intentionally value-free for sym/wallet: the grid does NOT subscribe to
  // the selected symbol, so changing it re-renders only the panels that read it,
  // not the whole workspace. Panels read sym/wallet from the store themselves.
  const ctx = useRef({ setSym: actions.setSym, setWallet: actions.setWallet }).current;

  /* ── add-panel palette ───────────────────────────────────────────────── */
  const [paletteOpen, setPaletteOpen] = useState(false);
  const popRef = useRef(null);
  useEffect(() => {
    if (!paletteOpen) return undefined;
    const onDoc = (e) => { if (popRef.current && !popRef.current.contains(e.target)) setPaletteOpen(false); };
    const onEsc = (e) => { if (e.key === "Escape") setPaletteOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onEsc);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onEsc); };
  }, [paletteOpen]);

  /* ── inline workspace rename ─────────────────────────────────────────── */
  const [renamingId, setRenamingId] = useState(null);
  const [draft, setDraft] = useState("");
  const commitRename = () => {
    if (renamingId && draft.trim()) actions.renameWorkspace(renamingId, draft.trim());
    setRenamingId(null);
  };

  /* ── drag-and-drop reorder ───────────────────────────────────────────── */
  const [draggingId, setDraggingId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null); // { index, edge: 'before'|'after' }

  const dnd = {
    draggingId,
    move: actions.moveTile,
    stepW: actions.stepTileWidth,
    stepH: actions.stepTileHeight,
    remove: actions.removeTile,
    onDragStart: (e, id) => {
      setDraggingId(id);
      try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", id); } catch (_) { /* noop */ }
    },
    onDragOver: (e, index) => {
      e.preventDefault();
      try { e.dataTransfer.dropEffect = "move"; } catch (_) { /* noop */ }
      const rect = e.currentTarget.getBoundingClientRect();
      const edge = e.clientX < rect.left + rect.width / 2 ? "before" : "after";
      setDropTarget((p) => (p && p.index === index && p.edge === edge ? p : { index, edge }));
    },
    onDrop: (e, index) => {
      e.preventDefault();
      const id = draggingId;
      setDropTarget(null); setDraggingId(null);
      if (!id) return;
      const from = tiles.findIndex((t) => t.id === id);
      if (from < 0) return;
      const edge = (dropTarget && dropTarget.index === index ? dropTarget.edge : "before");
      let ins = edge === "before" ? index : index + 1;   // insertion slot with item present
      const target = from < ins ? ins - 1 : ins;          // element index for splice-move
      actions.moveTile(id, target);
    },
    onDragEnd: () => { setDropTarget(null); setDraggingId(null); },
  };
  const edgeFor = (index) => (dropTarget && dropTarget.index === index ? dropTarget.edge : null);

  const groups = panelGroups();
  const canDelete = order.length > 1;

  return (
    <div>
      {/* ── toolbar ───────────────────────────────────────────────────── */}
      <div className="ws-bar">
        <div className="ws-tabs">
          {order.map((id) => {
            const w = map[id]; if (!w) return null;
            const on = id === active;
            if (editMode && renamingId === id) {
              return (
                <input key={id} className="input ws-tab-edit" autoFocus value={draft}
                  onChange={(e) => setDraft(e.target.value)} onBlur={commitRename}
                  onKeyDown={(e) => { if (e.key === "Enter") commitRename(); if (e.key === "Escape") setRenamingId(null); }} />
              );
            }
            return (
              <button key={id} className={"ws-tab" + (on ? " on" : "")}
                onClick={() => actions.setActiveWorkspace(id)}
                onDoubleClick={() => editMode && (setRenamingId(id), setDraft(w.name))}
                title={editMode ? "Double-click to rename" : w.name}>
                {editMode && on ? <Pencil size={11} style={{ opacity: .7 }} /> : null}
                <span>{w.name}</span>
                {editMode && on && canDelete ? (
                  <span role="button" title="Delete workspace" style={{ display: "inline-flex", marginLeft: 2, opacity: .7 }}
                    onClick={(e) => { e.stopPropagation(); if (confirm("Delete the \"" + w.name + "\" workspace?")) actions.deleteWorkspace(id); }}>
                    <X size={11} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="ws-bar-right">
          {editMode ? (
            <>
              <div className="ws-pop-wrap" ref={popRef}>
                <button className={"ws-btn" + (paletteOpen ? " on" : "")} onClick={() => setPaletteOpen((v) => !v)}>
                  <Plus size={12} /> Add panel
                </button>
                {paletteOpen ? (
                  <div className="ws-pop">
                    {groups.length === 0 ? <div className="ws-pop-empty">No panels registered.</div> :
                      groups.map((g) => (
                        <div key={g.name}>
                          <div className="ws-pop-grp">{g.name}</div>
                          {g.panels.map((p) => (
                            <button key={p.key} className="ws-pop-item"
                              onClick={() => { actions.addTile(p.key, p.defaultW, p.defaultH); setPaletteOpen(false); }}>
                              {p.icon ? <p.icon size={14} className="ws-pop-ic" /> : <span className="ws-pop-ic" />}
                              <span>{p.title}</span>
                            </button>
                          ))}
                        </div>
                      ))}
                  </div>
                ) : null}
              </div>
              <button className="ws-btn ghost" onClick={() => actions.newWorkspace()}><Plus size={12} /> New</button>
              <button className="ws-btn ghost" onClick={() => actions.duplicateWorkspace(active)}><Copy size={12} /> Duplicate</button>
              <button className="ws-btn ghost" title="Reset all workspaces to defaults"
                onClick={() => confirm("Reset every workspace to the default layout? Your custom arrangement will be lost.") && actions.resetWorkspaces()}>
                <RotateCcw size={12} /> Reset
              </button>
              <button className="ws-btn on" onClick={() => actions.setEditMode(false)}><Check size={12} /> Done</button>
            </>
          ) : (
            <button className="ws-btn" onClick={() => actions.setEditMode(true)}><LayoutGrid size={12} /> Arrange</button>
          )}
        </div>
      </div>

      {/* ── grid ──────────────────────────────────────────────────────── */}
      <div className={"ws-grid" + (editMode ? " editing" : "")}>
        {tiles.length === 0 ? (
          <div className="ws-empty">
            <LayoutGrid size={22} style={{ opacity: .5 }} />
            <div className="ws-empty-t">This workspace is empty</div>
            <div className="ws-empty-s">
              {editMode ? "Use “Add panel” to drop modules in, then drag to arrange and resize them."
                        : "Switch on Arrange to add panels and compose this workspace."}
            </div>
          </div>
        ) : tiles.map((t, i) => (
          <Tile key={t.id} tile={t} panel={getPanel(t.panel)} ctx={ctx}
            editMode={editMode} index={i} count={tiles.length} dnd={dnd} dropEdge={edgeFor(i)} />
        ))}
      </div>
    </div>
  );
}

export { _internals };
