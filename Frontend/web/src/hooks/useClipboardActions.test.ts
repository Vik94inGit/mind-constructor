import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useClipboardActions } from "./useClipboardActions";
import { writeNodeClipboard } from "../utils/nodeClipboard";
import { makeNode } from "../test/fixtures";
import type { NodeDoc } from "../types";
import type { Translation } from "../i18n/translations";

vi.mock("../api/nodes", () => ({
  createNode: vi.fn(),
  getNode: vi.fn(async (nodeId: string) => ({ nodeId })),
  updateNode: vi.fn(),
}));
vi.mock("../api/edges", () => ({
  createEdge: vi.fn(),
}));

import * as nodesApi from "../api/nodes";
import * as edgesApi from "../api/edges";

const t = {
  ui: {
    clipboard: {
      nothingToCopy: "NOTHING_TO_COPY",
      storeFailed: "STORE_FAILED",
      copied: (n: number) => `COPIED_${n}`,
      nothingToPaste: "NOTHING_TO_PASTE",
      pasted: (n: number) => `PASTED_${n}`,
      cutDone: (n: number) => `CUT_${n}`,
    },
    templates: { undo: "UNDO" },
    types: {},
    exportText: { otherNodes: "OTHER", empty: "EMPTY" },
    errors: {
      clipboard: "CLIPBOARD_ERROR",
      paste: "PASTE_ERROR",
      deleteSelected: "DELETE_SELECTED_ERROR",
    },
  },
} as unknown as Translation;

function setup(overrides: Partial<Parameters<typeof useClipboardActions>[0]> = {}) {
  const upsertNode = vi.fn();
  const upsertEdge = vi.fn();
  const setActionError = vi.fn();
  const showNotice = vi.fn();
  const setSelectedId = vi.fn();
  const setMultiSelectIds = vi.fn();
  const setCelebrateIds = vi.fn();
  const setShowExportText = vi.fn();
  const setExtractClusterRootId = vi.fn();
  const refreshInsights = vi.fn();
  const ensureNodeText = vi.fn(async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, `real-${id}`])));

  const api = useClipboardActions({
    mapId: "m1",
    nodes: [],
    edges: [],
    visibleNodes: [],
    positions: new Map(),
    nodeGroups: [],
    multiSelectIds: new Set(),
    selectedId: null,
    ensureNodeText,
    upsertNode,
    upsertEdge,
    setActionError,
    showNotice,
    setSelectedId,
    setMultiSelectIds,
    setCelebrateIds,
    setShowExportText,
    setExtractClusterRootId,
    obstaclePoints: () => [],
    bigNodeObstacles: () => [],
    viewportBounds: () => ({ minX: 0, minY: 0, maxX: 2400, maxY: 1600 }),
    refreshInsights,
    t,
    ...overrides,
  });

  return {
    api,
    upsertNode,
    upsertEdge,
    setActionError,
    showNotice,
    setSelectedId,
    setMultiSelectIds,
    setCelebrateIds,
    setShowExportText,
    setExtractClusterRootId,
    refreshInsights,
    ensureNodeText,
  };
}

describe("useClipboardActions", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  describe("copyNodes / copySelection / copyWholeMap", () => {
    it("does nothing without a mapId", async () => {
      const { api, showNotice } = setup({ mapId: undefined });
      await api.copyNodes(["a"]);
      expect(showNotice).not.toHaveBeenCalled();
      expect(localStorage.getItem("mc_node_clipboard")).toBeNull();
    });

    it("writes the picked nodes to the clipboard and notifies with the count", async () => {
      const nodes = [makeNode({ nodeId: "a" }), makeNode({ nodeId: "b" })];
      const { api, showNotice } = setup({ nodes, visibleNodes: nodes });
      await api.copyNodes(["a"]);
      expect(showNotice).toHaveBeenCalledWith("COPIED_1");
      const stored = JSON.parse(localStorage.getItem("mc_node_clipboard")!);
      expect(stored.nodes).toHaveLength(1);
      expect(stored.nodes[0].id).toBe("a");
    });

    it("uses the backfilled text, not whatever was already on the node", async () => {
      const nodes = [makeNode({ nodeId: "a", text: "" })];
      const { api } = setup({ nodes, visibleNodes: nodes });
      await api.copyNodes(["a"]);
      const stored = JSON.parse(localStorage.getItem("mc_node_clipboard")!);
      expect(stored.nodes[0].text).toBe("real-a");
    });

    it("notifies nothingToCopy and writes nothing when nothing eligible is picked", async () => {
      const nodes = [makeNode({ nodeId: "weapon", isWeapon: true })];
      const { api, showNotice } = setup({ nodes, visibleNodes: nodes });
      await api.copyNodes(["weapon"]);
      expect(showNotice).toHaveBeenCalledWith("NOTHING_TO_COPY");
      expect(localStorage.getItem("mc_node_clipboard")).toBeNull();
    });

    it("copySelection prefers the multi-selection over the single selectedId", async () => {
      const nodes = [makeNode({ nodeId: "a" }), makeNode({ nodeId: "b" })];
      const { api } = setup({ nodes, visibleNodes: nodes, multiSelectIds: new Set(["b"]), selectedId: "a" });
      await api.copySelection();
      const stored = JSON.parse(localStorage.getItem("mc_node_clipboard")!);
      expect(stored.nodes.map((n: { id: string }) => n.id)).toEqual(["b"]);
    });

    it("copySelection does nothing with no selection at all", async () => {
      const { api, showNotice } = setup();
      await api.copySelection();
      expect(showNotice).not.toHaveBeenCalled();
    });

    it("copyWholeMap copies every eligible node regardless of selection", async () => {
      const nodes = [makeNode({ nodeId: "a" }), makeNode({ nodeId: "b" })];
      const { api } = setup({ nodes, visibleNodes: nodes });
      await api.copyWholeMap();
      const stored = JSON.parse(localStorage.getItem("mc_node_clipboard")!);
      expect(stored.nodes.map((n: { id: string }) => n.id).sort()).toEqual(["a", "b"]);
    });
  });

  describe("cutNodes / cutBranch / cutSelection", () => {
    const stored = () => JSON.parse(localStorage.getItem("mc_node_clipboard")!);

    it("copies the nodes, removes them without asking, and offers Undo", async () => {
      const nodes = [makeNode({ nodeId: "a" }), makeNode({ nodeId: "b" })];
      const removeNodes = vi.fn(async (ids: string[]) => ids);
      const undoLast = vi.fn();
      const { api, showNotice, setMultiSelectIds } = setup({ nodes, removeNodes, undoLast });
      await api.cutNodes(["a", "b"]);
      expect(stored().nodes.map((n: { id: string }) => n.id).sort()).toEqual(["a", "b"]);
      expect(stored().cut).toBe(true);
      expect(removeNodes).toHaveBeenCalledWith(["a", "b"]);
      expect(setMultiSelectIds).toHaveBeenCalledWith(new Set());
      expect(showNotice).toHaveBeenCalledWith("CUT_2", expect.objectContaining({ label: "UNDO" }));
      showNotice.mock.calls[0][1].run();
      expect(undoLast).toHaveBeenCalled();
    });

    it("copies other members' nodes but only removes the viewer's own", async () => {
      const nodes = [makeNode({ nodeId: "mine", userId: "me" }), makeNode({ nodeId: "theirs", userId: "them" })];
      const removeNodes = vi.fn(async (ids: string[]) => ids);
      const { api } = setup({ nodes, removeNodes, isOwnNode: (n) => n.userId === "me" });
      await api.cutNodes(["mine", "theirs"]);
      expect(removeNodes).toHaveBeenCalledWith(["mine"]);
      expect(stored().nodes).toHaveLength(2);
      // An original stays on the map, so the paste doesn't go back in place.
      expect(stored().cut).toBe(false);
    });

    it("is only a copy when none of the nodes are the viewer's", async () => {
      const nodes = [makeNode({ nodeId: "theirs" })];
      const removeNodes = vi.fn(async (ids: string[]) => ids);
      const { api, showNotice } = setup({ nodes, removeNodes, isOwnNode: () => false });
      await api.cutNodes(["theirs"]);
      expect(removeNodes).not.toHaveBeenCalled();
      expect(showNotice).toHaveBeenCalledWith("COPIED_1");
    });

    it("reports a failed removal, keeping the copy", async () => {
      const nodes = [makeNode({ nodeId: "a" })];
      const removeNodes = vi.fn().mockRejectedValue(new Error("down"));
      const { api, setActionError } = setup({ nodes, removeNodes });
      await api.cutNodes(["a"]);
      expect(setActionError).toHaveBeenCalledWith("DELETE_SELECTED_ERROR");
      expect(stored().nodes).toHaveLength(1);
    });

    it("cutBranch takes the node with every level below it, packed children too", async () => {
      const nodes = [
        makeNode({ nodeId: "root" }),
        makeNode({ nodeId: "child", parentId: "root" }),
        makeNode({ nodeId: "grandchild", parentId: "child", packedIntoNodeId: "child" }),
        makeNode({ nodeId: "other" }),
      ];
      const removeNodes = vi.fn(async (ids: string[]) => ids);
      const { api } = setup({ nodes, removeNodes });
      await api.cutBranch("root");
      expect(removeNodes.mock.calls[0][0].sort()).toEqual(["child", "grandchild", "root"]);
    });

    it("cutSelection prefers the picked nodes, else the open node's branch", async () => {
      const nodes = [makeNode({ nodeId: "a" }), makeNode({ nodeId: "b", parentId: "a" }), makeNode({ nodeId: "c" })];
      const removeNodes = vi.fn(async (ids: string[]) => ids);
      await setup({ nodes, removeNodes, multiSelectIds: new Set(["c"]), selectedId: "a" }).api.cutSelection();
      expect(removeNodes).toHaveBeenLastCalledWith(["c"]);
      await setup({ nodes, removeNodes, selectedId: "a" }).api.cutSelection();
      expect(removeNodes.mock.calls[1][0].sort()).toEqual(["a", "b"]);
    });

    it("pastes a cut back in place on its own map, under its old parent, once", async () => {
      writeNodeClipboard({
        sourceMapId: "m1",
        cut: true,
        nodes: [{ id: "gone", text: "t", type: "unknown", x: 300, y: 300, parentId: null, outsideParentId: "keeper" }],
        edges: [],
      });
      vi.mocked(nodesApi.createNode).mockImplementation(async (_m, input) => makeNode({ nodeId: "new", x: input.x, y: input.y }));
      const nodes = [makeNode({ nodeId: "keeper", x: 1200, y: 1200 })];
      const { api } = setup({ nodes });
      await api.pasteClipboard();
      expect(nodesApi.createNode).toHaveBeenCalledWith("m1", expect.objectContaining({ x: 300, y: 300, parentId: "keeper" }));
      expect(stored().cut).toBe(false);
      // The next paste fans out beside them as a copy would, unlinked.
      await api.pasteClipboard();
      expect(nodesApi.createNode).toHaveBeenLastCalledWith("m1", expect.objectContaining({ parentId: null }));
      const calls = vi.mocked(nodesApi.createNode).mock.calls;
      const last = calls[calls.length - 1][1];
      expect(last.x).not.toBe(300);
    });
  });

  describe("copySelectionAsText", () => {
    const originalClipboard = navigator.clipboard;
    beforeEach(() => {
      Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    });
    afterEach(() => {
      Object.assign(navigator, { clipboard: originalClipboard });
    });

    it("does nothing with no selection", async () => {
      const { api } = setup();
      await api.copySelectionAsText();
      expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
    });

    it("writes the picked nodes' text, prefixed and typed, to the OS clipboard", async () => {
      const nodes = [makeNode({ nodeId: "a", type: "Problem", text: "" })];
      const { api } = setup({ nodes, selectedId: "a" });
      await api.copySelectionAsText();
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining("Problem: real-a"));
    });

    it("reports a clipboard error when the OS clipboard write is refused", async () => {
      Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
      const nodes = [makeNode({ nodeId: "a" })];
      const { api, setActionError } = setup({ nodes, selectedId: "a" });
      await api.copySelectionAsText();
      expect(setActionError).toHaveBeenCalledWith("CLIPBOARD_ERROR");
    });
  });

  describe("openExportText", () => {
    it("backfills every eligible visible node's text, then opens the modal", async () => {
      const nodes = [makeNode({ nodeId: "a" }), makeNode({ nodeId: "weapon", isWeapon: true })];
      const { api, ensureNodeText, setShowExportText } = setup({ nodes, visibleNodes: nodes });
      await api.openExportText();
      expect(ensureNodeText).toHaveBeenCalledWith(["a"]);
      expect(setShowExportText).toHaveBeenCalledWith(true);
    });

    it("opens the modal even with nothing to backfill", async () => {
      const { api, ensureNodeText, setShowExportText } = setup({ visibleNodes: [] });
      await api.openExportText();
      expect(ensureNodeText).not.toHaveBeenCalled();
      expect(setShowExportText).toHaveBeenCalledWith(true);
    });
  });

  describe("collectClusterSubtree / extractClusterText", () => {
    it("walks nested clusters recursively from the given root", () => {
      const root = makeNode({ nodeId: "root" });
      const child = makeNode({ nodeId: "child", parentId: "root" });
      const grandchild = makeNode({ nodeId: "grandchild", parentId: "child" });
      const nodeGroups = [
        { rootId: "root", members: [root, child], sentiment: "neutral" as const, cx: 0, cy: 0, r: 0, outline: [] },
        { rootId: "child", members: [child, grandchild], sentiment: "neutral" as const, cx: 0, cy: 0, r: 0, outline: [] },
      ];
      const { api } = setup({ nodeGroups });
      const subtree = api.collectClusterSubtree("root");
      expect(subtree.map((n) => n.nodeId).sort()).toEqual(["child", "grandchild", "root"]);
    });

    it("extractClusterText backfills the whole branch's text, every level, and sets the root id", async () => {
      const root = makeNode({ nodeId: "root" });
      const child = makeNode({ nodeId: "child", parentId: "root" });
      // A lone grandchild heads no zone, but its level still comes along.
      const grandchild = makeNode({ nodeId: "grandchild", parentId: "child" });
      const other = makeNode({ nodeId: "other" });
      const visibleNodes = [root, child, grandchild, other];
      const { api, ensureNodeText, setExtractClusterRootId } = setup({ nodes: visibleNodes, visibleNodes });
      await api.extractClusterText("root");
      expect(ensureNodeText).toHaveBeenCalledWith(["root", "child", "grandchild"]);
      expect(api.collectBranch("root").map((n) => n.nodeId)).toEqual(["root", "child", "grandchild"]);
      expect(setExtractClusterRootId).toHaveBeenCalledWith("root");
    });

    it("extractClusterText does nothing for a root with no cluster", async () => {
      const { api, setExtractClusterRootId } = setup({ nodeGroups: [] });
      await api.extractClusterText("nowhere");
      expect(setExtractClusterRootId).not.toHaveBeenCalled();
    });
  });

  describe("pasteClipboard", () => {
    it("does nothing without a mapId, even with something on the clipboard", async () => {
      writeNodeClipboard({ sourceMapId: "m1", nodes: [{ id: "a", text: "hi", type: "unknown", x: 0, y: 0, parentId: null }], edges: [] });
      const { api, showNotice } = setup({ mapId: undefined });
      await api.pasteClipboard();
      expect(showNotice).not.toHaveBeenCalled();
      expect(nodesApi.createNode).not.toHaveBeenCalled();
    });

    it("notifies nothingToPaste when the clipboard is empty", async () => {
      const { api, showNotice } = setup();
      await api.pasteClipboard();
      expect(showNotice).toHaveBeenCalledWith("NOTHING_TO_PASTE");
    });

    it("creates each clipboard node, parents-first, at its offset position, and selects the result", async () => {
      writeNodeClipboard({
        sourceMapId: "m1",
        nodes: [
          { id: "src-root", text: "root text", type: "unknown", x: 100, y: 100, parentId: null },
          // Far enough from the root (past getNodeMinDist's own spacing
          // radius) that placing them doesn't trigger avoidOverlap nudging
          // one clear of the other — keeps this test about wave ordering
          // and the plain PASTE_OFFSET, not the overlap math (covered on
          // its own in canvasLayout.test.ts).
          { id: "src-child", text: "child text", type: "Success", x: 100, y: 500, parentId: "src-root" },
        ],
        edges: [],
      });
      const created: Record<string, NodeDoc> = {
        "src-root": makeNode({ nodeId: "new-root", text: "root text" }),
        "src-child": makeNode({ nodeId: "new-child", text: "child text", parentId: "new-root" }),
      };
      vi.mocked(nodesApi.createNode).mockImplementation(async (_mapId, input) => {
        const match = input.text === "root text" ? created["src-root"] : created["src-child"];
        return { ...match, x: input.x, y: input.y };
      });

      const { api, upsertNode, setCelebrateIds, setMultiSelectIds, showNotice } = setup();
      await api.pasteClipboard();

      expect(nodesApi.createNode).toHaveBeenCalledTimes(2);
      // Same-map paste with no explicit drop point: offset by the fixed
      // PASTE_OFFSET (40,40) from each original position.
      expect(nodesApi.createNode).toHaveBeenCalledWith(
        "m1",
        expect.objectContaining({ text: "root text", x: 140, y: 140, parentId: null }),
      );
      expect(nodesApi.createNode).toHaveBeenCalledWith(
        "m1",
        expect.objectContaining({ text: "child text", x: 140, y: 540, parentId: "new-root" }),
      );
      expect(upsertNode).toHaveBeenCalledTimes(2);
      expect(setCelebrateIds).toHaveBeenCalledTimes(2);
      expect(setMultiSelectIds).toHaveBeenCalledWith(new Set(["new-root", "new-child"]));
      expect(showNotice).toHaveBeenCalledWith("PASTED_2");
    });

    it("also recreates the connections among the pasted nodes", async () => {
      writeNodeClipboard({
        sourceMapId: "m1",
        nodes: [
          { id: "src-a", text: "a", type: "unknown", x: 0, y: 0, parentId: null },
          { id: "src-b", text: "b", type: "unknown", x: 0, y: 0, parentId: null },
        ],
        edges: [{ from: "src-a", to: "src-b", sentiment: "positive" }],
      });
      vi.mocked(nodesApi.createNode).mockImplementation(async (_mapId, input) =>
        makeNode({ nodeId: input.text === "a" ? "new-a" : "new-b", text: input.text, x: input.x, y: input.y }),
      );
      const newEdge = { edgeId: "e1", mapId: "m1", fromNodeId: "new-a", toNodeId: "new-b", sentiment: "positive" as const, userId: "u1" };
      vi.mocked(edgesApi.createEdge).mockResolvedValue(newEdge);

      const { api, upsertEdge, refreshInsights } = setup();
      await api.pasteClipboard();

      expect(edgesApi.createEdge).toHaveBeenCalledWith("m1", { fromNodeId: "new-a", toNodeId: "new-b", sentiment: "positive" });
      expect(upsertEdge).toHaveBeenCalledWith(newEdge);
      expect(refreshInsights).toHaveBeenCalledWith("m1");
    });

    it("pastes a template ghost onto another map still asking its prompt", async () => {
      writeNodeClipboard({
        sourceMapId: "template-map",
        nodes: [{ id: "g", text: "", prompt: "What worries you most?", type: "Problem", x: 0, y: 0, parentId: null }],
        edges: [],
      });
      vi.mocked(nodesApi.createNode).mockImplementation(async (_m, input) => makeNode({ nodeId: "new", text: input.text, x: input.x, y: input.y }));
      const { api } = setup();
      await api.pasteClipboard();
      expect(nodesApi.createNode).toHaveBeenCalledWith("m1", expect.objectContaining({ text: "", prompt: "What worries you most?" }));
    });

    it("reports the API's own error message when a creation fails", async () => {
      writeNodeClipboard({ sourceMapId: "m1", nodes: [{ id: "a", text: "hi", type: "unknown", x: 0, y: 0, parentId: null }], edges: [] });
      vi.mocked(nodesApi.createNode).mockRejectedValue(new Error("boom"));
      const { api, setActionError } = setup();
      await api.pasteClipboard();
      expect(setActionError).toHaveBeenCalledWith("PASTE_ERROR");
    });
  });
});

describe("copyNodeScope", () => {
  const nodes = [
    makeNode({ nodeId: "a", type: "Problem", text: "", x: 0, y: 0 }),
    makeNode({ nodeId: "b", type: "Idea", text: "", parentId: "a", x: 0, y: 100 }),
    makeNode({ nodeId: "c", type: "Solution", text: "", parentId: "a", x: 100, y: 100 }),
  ];
  const nodeGroups = [{ rootId: "a", members: nodes }] as unknown as Parameters<typeof useClipboardActions>[0]["nodeGroups"];
  const originalClipboard = navigator.clipboard;
  beforeEach(() => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  });
  afterEach(() => {
    Object.assign(navigator, { clipboard: originalClipboard });
  });

  it("copies the tree above a node, its text loaded first", async () => {
    const { api, ensureNodeText } = setup({ nodes, nodeGroups });
    expect(await api.copyNodeScope("b", "above")).toBe(true);
    expect(ensureNodeText).toHaveBeenCalledWith(["a", "b"]);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("Problem: real-a\n  Idea: real-b");
  });

  it("copies the zone a child sits in", async () => {
    const { api } = setup({ nodes, nodeGroups });
    expect(await api.copyNodeScope("c", "zone")).toBe(true);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("## Problem: real-a\n- Idea: real-b\n- Solution: real-c");
  });

  it("copies nothing for a node in no zone", async () => {
    const { api } = setup({ nodes: [makeNode({ nodeId: "z" })], nodeGroups: [] });
    expect(await api.copyNodeScope("z", "zone")).toBe(false);
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it("says so when the browser refuses", async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
    const { api } = setup({ nodes, nodeGroups });
    expect(await api.copyNodeScope("a", "node")).toBe(false);
  });
});
