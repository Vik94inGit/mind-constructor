import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useNumbering } from "./useNumbering";
import { makeNode } from "../test/fixtures";
import { TRANSLATIONS } from "../i18n/translations";
import type { CanvasMode } from "./useCanvasMode";
import type { NodeDoc } from "../types";

vi.mock("../api/nodes", () => ({ updateNode: vi.fn(async (id: string, patch: { order: number | null }) => ({ nodeId: id, ...patch })) }));
import * as nodesApi from "../api/nodes";

const t = TRANSLATIONS.en;

function setup(mode: CanvasMode) {
  const nodes = [makeNode({ nodeId: "a" }), makeNode({ nodeId: "b", order: 5 }), makeNode({ nodeId: "c" }), makeNode({ nodeId: "theirs", userId: "u2" })];
  const params = {
    mode,
    dispatchMode: vi.fn(),
    nodes,
    isOwnNode: (n: NodeDoc) => n.userId === "u1",
    upsertNode: vi.fn(),
    setActionError: vi.fn(),
    closeMenu: vi.fn(),
    setSelectedId: vi.fn(),
    setMultiSelectIds: vi.fn(),
    t,
  };
  const { result } = renderHook(() => useNumbering(params));
  return { result, params, nodes };
}

describe("useNumbering", () => {
  beforeEach(() => vi.clearAllMocks());

  it("starting puts the panel away, numbers the node 1 and enters the mode", async () => {
    const { result, params, nodes } = setup({ kind: "none" });
    await act(async () => result.current.startNumbering(nodes[0]));
    expect(params.setSelectedId).toHaveBeenCalledWith(null);
    expect(params.dispatchMode).toHaveBeenCalledWith({ type: "numberStart", start: 1, first: { nodeId: "a", n: 1, prev: null } });
    expect(nodesApi.updateNode).toHaveBeenCalledWith("a", { order: 1 });
  });

  it("starting on a numbered node keeps its number and goes on from it", async () => {
    const { result, params, nodes } = setup({ kind: "none" });
    await act(async () => result.current.startNumbering(nodes[1]));
    expect(params.dispatchMode).toHaveBeenCalledWith({ type: "numberStart", start: 5, first: { nodeId: "b", n: 5, prev: 5 } });
    expect(nodesApi.updateNode).not.toHaveBeenCalled();
  });

  it("each node tapped gets the next number", async () => {
    const { result, params, nodes } = setup({ kind: "number", start: 1, steps: [{ nodeId: "a", n: 1, prev: null }], error: null });
    expect(result.current.numberNext).toBe(2);
    await act(async () => result.current.numberNode(nodes[2]));
    expect(params.dispatchMode).toHaveBeenCalledWith({ type: "numberAdd", step: { nodeId: "c", n: 2, prev: null } });
    expect(nodesApi.updateNode).toHaveBeenCalledWith("c", { order: 2 });
  });

  it("refuses a node already numbered in the run, and someone else's", () => {
    const { result, params, nodes } = setup({ kind: "number", start: 1, steps: [{ nodeId: "a", n: 1, prev: null }], error: null });
    act(() => result.current.numberNode(nodes[0]));
    expect(params.dispatchMode).toHaveBeenLastCalledWith({ type: "numberSetError", error: t.ui.canvas.numberAlready });
    act(() => result.current.numberNode(nodes[3]));
    expect(params.dispatchMode).toHaveBeenLastCalledWith({ type: "numberSetError", error: t.ui.canvas.numberNotOwn });
    expect(nodesApi.updateNode).not.toHaveBeenCalled();
  });

  it("a failed save takes that node back off the run", async () => {
    vi.mocked(nodesApi.updateNode).mockRejectedValueOnce(new Error("offline"));
    const { result, params, nodes } = setup({ kind: "number", start: 1, steps: [{ nodeId: "a", n: 1, prev: null }], error: null });
    await act(async () => result.current.numberNode(nodes[2]));
    expect(params.dispatchMode).toHaveBeenCalledWith({ type: "numberUndo", nodeId: "c" });
  });

  it("Undo gives the last node back the number it had", async () => {
    const mode: CanvasMode = { kind: "number", start: 1, steps: [{ nodeId: "a", n: 1, prev: null }, { nodeId: "b", n: 2, prev: 5 }], error: null };
    const { result, params } = setup(mode);
    params.nodes[1] = { ...params.nodes[1], order: 2 };
    await act(async () => result.current.undoNumber());
    expect(params.dispatchMode).toHaveBeenCalledWith({ type: "numberUndo" });
    expect(nodesApi.updateNode).toHaveBeenCalledWith("b", { order: 5 });
  });
});
