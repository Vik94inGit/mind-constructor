import { useEffect } from "react";
import type { Dispatch, SetStateAction } from "react";
import * as nodesApi from "../api/nodes";
import { ApiRequestError } from "../api/client";
import { nextNumber } from "./useCanvasMode";
import type { CanvasMode, CanvasModeAction } from "./useCanvasMode";
import type { Translation } from "../i18n/translations";
import type { NodeDoc } from "../types";

interface Params {
  mode: CanvasMode;
  dispatchMode: Dispatch<CanvasModeAction>;
  nodes: NodeDoc[];
  isOwnNode: (node: NodeDoc) => boolean;
  upsertNode: (node: NodeDoc) => void;
  setActionError: (message: string | null) => void;
  /** Closes whichever of the node, zone and canvas menus is open. */
  closeMenu: () => void;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setMultiSelectIds: Dispatch<SetStateAction<Set<string>>>;
  t: Translation;
}

// Numbering nodes in order (docs/gestures/number-in-order.md): Start
// numbering here on a node's Modify tab gives it its step number (Node.order:
// its own if it has one, else 1) and puts the panel away; each node tapped
// after it gets the next number, saved at once, until Finish (or Esc/Enter).
// Undo takes the last number back to what that node had before.
export function useNumbering({ mode, dispatchMode, nodes, isOwnNode, upsertNode, setActionError, closeMenu, setSelectedId, setMultiSelectIds, t }: Params) {
  const numberMode = mode.kind === "number";
  const numberError = mode.kind === "number" ? mode.error : null;
  const numberedCount = mode.kind === "number" ? mode.steps.length : 0;
  const numberNext = mode.kind === "number" ? nextNumber(mode) : 1;

  useEffect(() => {
    if (!numberMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        dispatchMode({ type: "reset" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [numberMode, dispatchMode]);

  async function save(node: NodeDoc, order: number | null): Promise<boolean> {
    try {
      upsertNode(await nodesApi.updateNode(node.nodeId, { order }));
      return true;
    } catch (err) {
      dispatchMode({ type: "numberSetError", error: err instanceof ApiRequestError ? err.message : t.ui.errors.order });
      return false;
    }
  }

  function startNumbering(node: NodeDoc) {
    closeMenu();
    setActionError(null);
    setSelectedId(null);
    setMultiSelectIds(new Set());
    const n = node.order ?? 1;
    dispatchMode({ type: "numberStart", start: n, first: { nodeId: node.nodeId, n, prev: node.order ?? null } });
    if (node.order !== n) {
      void save(node, n).then((ok) => {
        if (!ok) dispatchMode({ type: "numberUndo", nodeId: node.nodeId });
      });
    }
  }

  // A node tapped while numbering.
  function numberNode(node: NodeDoc) {
    if (mode.kind !== "number") return;
    if (mode.steps.some((s) => s.nodeId === node.nodeId)) {
      dispatchMode({ type: "numberSetError", error: t.ui.canvas.numberAlready });
      return;
    }
    if (!isOwnNode(node)) {
      dispatchMode({ type: "numberSetError", error: t.ui.canvas.numberNotOwn });
      return;
    }
    const n = nextNumber(mode);
    dispatchMode({ type: "numberAdd", step: { nodeId: node.nodeId, n, prev: node.order ?? null } });
    if (node.order === n) return;
    void save(node, n).then((ok) => {
      if (!ok) dispatchMode({ type: "numberUndo", nodeId: node.nodeId });
    });
  }

  function undoNumber() {
    if (mode.kind !== "number") return;
    const last = mode.steps[mode.steps.length - 1];
    if (!last) return;
    dispatchMode({ type: "numberUndo" });
    const node = nodes.find((x) => x.nodeId === last.nodeId);
    if (node && node.order !== last.prev) void save(node, last.prev);
  }

  function finishNumbering() {
    dispatchMode({ type: "reset" });
  }

  return { numberMode, numberError, numberedCount, numberNext, startNumbering, numberNode, undoNumber, finishNumbering };
}
