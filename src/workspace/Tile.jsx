import React from "react";
import { GripVertical, Minus, Plus, ChevronLeft, ChevronRight, X, AlertTriangle } from "lucide-react";
import { _internals } from "../store/terminal";

const { WIDTHS, HEIGHTS } = _internals;

/* Per-tile error boundary — one failing panel must never blank the workspace.
   Kept local so the workspace module set stays self-contained and SSR-safe. */
class TileBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(e) { return { err: e }; }
  componentDidUpdate(prev) {
    if (this.state.err && prev.resetKey !== this.props.resetKey) this.setState({ err: null });
  }
  render() {
    if (this.state.err) {
      return (
        <div className="err-box">
          <AlertTriangle size={17} />
          <div>{(this.props.label || "This panel") + " hit a rendering error."}</div>
          <button className="btn" onClick={() => this.setState({ err: null })}>Retry</button>
        </div>
      );
    }
    return this.props.children;
  }
}

const wClass = (w) => "ws-w" + (WIDTHS.includes(w) ? w : 6);
const hClass = (h) => "ws-h-" + (HEIGHTS.includes(h) ? h : "md");

export default function Tile({ tile, panel, ctx, editMode, index, count, dnd, dropEdge }) {
  const wIdx = WIDTHS.indexOf(tile.w);
  const hIdx = HEIGHTS.indexOf(tile.h);
  const title = panel ? panel.title : tile.panel;

  const cls = [
    "ws-tile", wClass(tile.w), hClass(tile.h),
    dnd && dnd.draggingId === tile.id ? "dragging" : "",
    dropEdge === "before" ? "drop-before" : dropEdge === "after" ? "drop-after" : "",
  ].filter(Boolean).join(" ");

  return (
    <div
      className={cls}
      data-tile={tile.id}
      draggable={editMode}
      onDragStart={editMode && dnd ? (e) => dnd.onDragStart(e, tile.id) : undefined}
      onDragOver={editMode && dnd ? (e) => dnd.onDragOver(e, index) : undefined}
      onDrop={editMode && dnd ? (e) => dnd.onDrop(e, index) : undefined}
      onDragEnd={editMode && dnd ? dnd.onDragEnd : undefined}
    >
      {editMode ? (
        <div className="tile-edit">
          <span className="grip" title="Drag to reorder"><GripVertical size={13} /></span>
          <span className="te-name">{title}</span>
          <span className="te-spacer" />

          {/* keyboard-accessible reorder (also a robust fallback to drag) */}
          <span className="te-grp" role="group" aria-label="Move panel">
            <button className="te-step" title="Move earlier" disabled={index === 0}
              onClick={() => dnd && dnd.move(tile.id, index - 1)}><ChevronLeft size={12} /></button>
            <button className="te-step" title="Move later" disabled={index === count - 1}
              onClick={() => dnd && dnd.move(tile.id, index + 1)}><ChevronRight size={12} /></button>
          </span>

          <span className="te-grp" role="group" aria-label="Width">
            <button className="te-step" title="Narrower" disabled={wIdx <= 0}
              onClick={() => dnd && dnd.stepW(tile.id, -1)}><Minus size={12} /></button>
            <span className="te-lab">{tile.w}/12</span>
            <button className="te-step" title="Wider" disabled={wIdx >= WIDTHS.length - 1}
              onClick={() => dnd && dnd.stepW(tile.id, 1)}><Plus size={12} /></button>
          </span>

          <span className="te-grp" role="group" aria-label="Height">
            <button className="te-step" title="Shorter" disabled={hIdx <= 0}
              onClick={() => dnd && dnd.stepH(tile.id, -1)}><Minus size={12} /></button>
            <span className="te-lab">{tile.h}</span>
            <button className="te-step" title="Taller" disabled={hIdx >= HEIGHTS.length - 1}
              onClick={() => dnd && dnd.stepH(tile.id, 1)}><Plus size={12} /></button>
          </span>

          <span className="te-x" title="Remove panel" role="button"
            onClick={() => dnd && dnd.remove(tile.id)}><X size={14} /></span>
        </div>
      ) : null}

      <div className="tile-body">
        <TileBoundary label={title} resetKey={ctx ? ctx.sym + ":" + ctx.wallet : ""}>
          {panel ? panel.render(ctx) : (
            <div className="err-box">
              <AlertTriangle size={16} />
              <div>Unknown panel "{tile.panel}". It may have been renamed or removed.</div>
            </div>
          )}
        </TileBoundary>
      </div>
    </div>
  );
}
