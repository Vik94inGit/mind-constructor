import { useReducer } from "react";

// The canvas's own interaction mode: at most one of choosing nodes, packing
// nodes into a container, or drawing a separator line is active at a time —
// each one takes over what a click on the canvas/a node means, and shares the
// bottom-sheet slot with the node panel. Previously five independent booleans/
// values per mode (chooseMode; packMode + packContainerId + packSelection +
// packError; drawMode + drawPoints + drawHover + drawBlocked + drawSaving),
// which could in principle drift out of sync with each other (packMode true
// with packContainerId still null, say). A discriminated union makes that
// state unrepresentable: a pack's container/picks/error only exist at all
// when `kind` is "pack", checked once by the type system instead of by every
// call site that touches them.
export interface Pt {
  x: number;
  y: number;
}

export type DrawBlockReason = "spot" | "crossing";

export type CanvasMode =
  | { kind: "none" }
  | { kind: "choose" }
  | { kind: "pack"; containerId: string; picks: Set<string>; error: string | null }
  | { kind: "draw"; points: Pt[]; hover: Pt | null; blocked: DrawBlockReason | null; saving: boolean }
  // Changing a node's parent: the next node tapped becomes `childId`'s parent.
  | { kind: "reparent"; childId: string; error: string | null }
  // Numbering nodes in order: `steps` are the nodes numbered so far in this
  // run, each with the number it got and the one it had before (for Undo);
  // the next node tapped gets one more than the last (nextNumber,
  // docs/gestures/number-in-order.md).
  | { kind: "number"; start: number; steps: NumberStep[]; error: string | null };

export interface NumberStep {
  nodeId: string;
  n: number;
  prev: number | null;
}

/** The number the next node tapped in number mode gets. */
export function nextNumber(mode: { start: number; steps: NumberStep[] }): number {
  const last = mode.steps[mode.steps.length - 1];
  return last ? last.n + 1 : mode.start;
}

export type CanvasModeAction =
  | { type: "reset" }
  | { type: "chooseStart" }
  | { type: "packStart"; containerId: string }
  // Toggles a node in or out of the current pack's picks, and clears any
  // stale "not eligible" error — same as picking a valid one always did.
  | { type: "packToggle"; nodeId: string }
  | { type: "packSetError"; error: string | null }
  | { type: "drawStart" }
  | { type: "drawAddPoint"; point: Pt }
  | { type: "drawUndoPoint" }
  | { type: "drawClearPoints" }
  | { type: "drawSetHover"; hover: Pt | null }
  | { type: "drawSetBlocked"; blocked: DrawBlockReason | null }
  | { type: "drawSetSaving"; saving: boolean }
  | { type: "reparentStart"; childId: string }
  | { type: "reparentSetError"; error: string | null }
  | { type: "numberStart"; start: number; first: NumberStep }
  | { type: "numberAdd"; step: NumberStep }
  // Takes `nodeId`'s number off the run (a save that failed), else the last one (Undo).
  | { type: "numberUndo"; nodeId?: string }
  | { type: "numberSetError"; error: string | null };

const NONE: CanvasMode = { kind: "none" };

// Every action but "reset"/"...Start" is a no-op if the mode has since moved
// on to something else (or back to none) — e.g. a line-drawing action that
// resolves after the user has already exited draw mode just returns the
// current state unchanged, rather than resurrecting stale draw state. The
// *decision* of whether an action is currently allowed (is this node
// eligible to pack, is this point free to draw to, …) is made by the caller
// before dispatching — this reducer only ever applies what it's told.
// Exported for direct unit testing — useCanvasMode itself is just this
// reducer wired into useReducer, so the reducer is where the real behavior
// (and test coverage) belongs.
export function reducer(state: CanvasMode, action: CanvasModeAction): CanvasMode {
  switch (action.type) {
    case "reset":
      return NONE;
    case "chooseStart":
      return { kind: "choose" };
    case "packStart":
      return { kind: "pack", containerId: action.containerId, picks: new Set(), error: null };
    case "packToggle": {
      if (state.kind !== "pack") return state;
      const picks = new Set(state.picks);
      if (picks.has(action.nodeId)) picks.delete(action.nodeId);
      else picks.add(action.nodeId);
      return { ...state, picks, error: null };
    }
    case "packSetError":
      return state.kind === "pack" ? { ...state, error: action.error } : state;
    case "drawStart":
      return { kind: "draw", points: [], hover: null, blocked: null, saving: false };
    case "drawAddPoint":
      return state.kind === "draw" ? { ...state, points: [...state.points, action.point] } : state;
    case "drawUndoPoint":
      return state.kind === "draw" ? { ...state, points: state.points.slice(0, -1) } : state;
    case "drawClearPoints":
      return state.kind === "draw" ? { ...state, points: [] } : state;
    case "drawSetHover":
      return state.kind === "draw" ? { ...state, hover: action.hover } : state;
    case "drawSetBlocked":
      return state.kind === "draw" ? { ...state, blocked: action.blocked } : state;
    case "drawSetSaving":
      return state.kind === "draw" ? { ...state, saving: action.saving } : state;
    case "reparentStart":
      return { kind: "reparent", childId: action.childId, error: null };
    case "reparentSetError":
      return state.kind === "reparent" ? { ...state, error: action.error } : state;
    case "numberStart":
      return { kind: "number", start: action.start, steps: [action.first], error: null };
    case "numberAdd":
      if (state.kind !== "number" || state.steps.some((s) => s.nodeId === action.step.nodeId)) return state;
      return { ...state, steps: [...state.steps, action.step], error: null };
    case "numberUndo":
      if (state.kind !== "number" || state.steps.length === 0) return state;
      if (action.nodeId) {
        if (!state.steps.some((s) => s.nodeId === action.nodeId)) return state;
        return { ...state, steps: state.steps.filter((s) => s.nodeId !== action.nodeId) };
      }
      return { ...state, steps: state.steps.slice(0, -1), error: null };
    case "numberSetError":
      return state.kind === "number" ? { ...state, error: action.error } : state;
    default:
      return state;
  }
}

export function useCanvasMode() {
  return useReducer(reducer, NONE);
}
