import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useNodeCreation } from "./useNodeCreation";
import type { PendingCreate } from "./useNodeCreation";
import { makeNode } from "../test/fixtures";
import { TRANSLATIONS } from "../i18n/translations";
import { FULL_CANVAS_BOUNDS } from "../utils/canvasLayout";
import type { NodeDoc } from "../types";

vi.mock("../api/nodes", async (importOriginal) => ({
  draftNode: (await importOriginal<typeof import("../api/nodes")>()).draftNode,
  createNode: vi.fn(),
  packNodes: vi.fn(),
  updateNode: vi.fn(),
}));
import * as nodesApi from "../api/nodes";
vi.mock("../utils/sleep", () => ({ sleep: () => Promise.resolve() }));
import { PICTURES } from "../utils/pictures";
vi.mock("../utils/structurePicture", () => ({ addTemplatePicture: vi.fn(async () => null) }));
import { addTemplatePicture } from "../utils/structurePicture";

function setup(pendingCreate: PendingCreate | null = null, overrides: Partial<Parameters<typeof useNodeCreation>[0]> = {}) {
  const params = {
    mapId: "m1",
    positions: new Map<string, { x: number; y: number }>(),
    pendingCreate,
    setPendingCreate: vi.fn(),
    upsertNode: vi.fn(),
    setCelebrateIds: vi.fn(),
    setSelectedId: vi.fn(),
    setMultiSelectIds: vi.fn(),
    setActionError: vi.fn(),
    obstaclePoints: () => [],
    bigNodeObstacles: () => [],
    placeNode: (p: { x: number; y: number }) => p,
    viewportBounds: () => FULL_CANVAS_BOUNDS,
    showNodes: vi.fn(),
    showPoints: vi.fn(),
    showNotice: vi.fn(),
    onCreated: vi.fn(),
    replaceNode: vi.fn(),
    t: TRANSLATIONS.en,
    ...overrides,
  };
  const { result } = renderHook(() => useNodeCreation(params));
  return { result, params };
}

let created = 0;
describe("useNodeCreation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    created = 0;
    vi.mocked(nodesApi.createNode).mockImplementation(async (_mapId, body) => {
      created += 1;
      return makeNode({ nodeId: `n${created}`, ...body }) as NodeDoc;
    });
  });

  it("creates the pending node where it was typed, closes the input and leaves no panel open", async () => {
    const { result, params } = setup({ x: 10, y: 20, type: "Problem", parentId: "p" });
    await act(() => result.current.confirmPendingCreate("Hello", "Option"));
    expect(nodesApi.createNode).toHaveBeenCalledWith("m1", { text: "Hello", type: "Option", x: 10, y: 20, parentId: "p" });
    expect(params.onCreated).toHaveBeenCalledWith(expect.objectContaining({ text: "Hello", x: 10, y: 20 }), { x: 10, y: 20 });
    expect(params.setPendingCreate).toHaveBeenCalledWith(null);
    expect(params.replaceNode).toHaveBeenCalledWith(expect.stringMatching(/^local_/), expect.objectContaining({ nodeId: "n1" }));
  });

  it("shows the node and closes the panel before the server answers", async () => {
    let answer: (node: NodeDoc) => void = () => {};
    vi.mocked(nodesApi.createNode).mockImplementationOnce(() => new Promise<NodeDoc>((resolve) => (answer = resolve)));
    const { result, params } = setup({ x: 10, y: 20, type: "Idea", parentId: null, emoji: "🙂" });
    let done: Promise<void> = Promise.resolve();
    act(() => {
      done = result.current.confirmPendingCreate("Quick", "Idea");
    });
    // Nothing back from the server yet, and the node is already on the map.
    const draft = vi.mocked(params.upsertNode).mock.calls[0][0] as NodeDoc;
    expect(draft).toMatchObject({ text: "Quick", type: "Idea", x: 10, y: 20, emoji: "🙂", parentId: null });
    expect(draft.nodeId).toMatch(/^local_/);
    expect(params.setPendingCreate).toHaveBeenCalledWith(null);
    expect(params.onCreated).toHaveBeenCalled();
    expect(params.replaceNode).not.toHaveBeenCalled();
    // The saved node takes the draft's place.
    await act(async () => {
      answer(makeNode({ nodeId: "saved", text: "Quick", type: "Idea" }) as NodeDoc);
      await done;
    });
    expect(params.replaceNode).toHaveBeenCalledWith(draft.nodeId, expect.objectContaining({ nodeId: "saved" }));
  });

  it("takes the draft away and shows the error when the server refuses", async () => {
    vi.mocked(nodesApi.createNode).mockRejectedValueOnce(new Error("nope"));
    const { result, params } = setup({ x: 1, y: 2, type: "Idea", parentId: null });
    await act(() => result.current.confirmPendingCreate("Lost", "Idea"));
    const draft = vi.mocked(params.upsertNode).mock.calls[0][0] as NodeDoc;
    expect(params.replaceNode).toHaveBeenCalledWith(draft.nodeId, null);
    expect(params.setActionError).toHaveBeenLastCalledWith(TRANSLATIONS.en.ui.errors.createNode);
  });

  it("carries a long text on into numbered children of the first node, clear of its card", async () => {
    const placeNode = vi.fn((p: { x: number; y: number }) => p);
    const { result } = setup(null, { placeNode, drawnBoxOf: () => ({ x: 500, y: 600, w: 240, h: 250 }) });
    vi.mocked(nodesApi.updateNode).mockImplementation(async (nodeId, body) => makeNode({ nodeId, ...body }) as NodeDoc);
    const from = makeNode({ nodeId: "first", type: "Idea", x: 400, y: 500 }) as NodeDoc;
    const rest = Array.from({ length: 450 }, (_, i) => `w${i}`).join(" ");
    let ok = false;
    await act(async () => {
      ok = await result.current.carryText(from, rest, { x: 400, y: 500 });
    });
    expect(ok).toBe(true);
    expect(nodesApi.updateNode).toHaveBeenCalledWith("first", { order: 1 });
    const calls = vi.mocked(nodesApi.createNode).mock.calls.map((c) => c[1]);
    expect(calls.length).toBeGreaterThan(1);
    calls.forEach((c, i) => expect(c).toMatchObject({ type: "Idea", parentId: "first", order: i + 2 }));
    expect(calls.map((c) => c.text).join(" ")).toBe(rest);
    // The first spot asked for is under the card, and the card is an obstacle.
    const [desired, , , opts] = placeNode.mock.calls[0] as unknown as [{ x: number; y: number }, unknown, unknown, { obstacles: { footprint: { h: number } }[] }];
    expect(desired.y).toBeGreaterThan(600 + 125);
    expect(opts.obstacles).toHaveLength(1);
  });

  it("dots a picture out as numbered ghosts that share one picture id", async () => {
    const { result, params } = setup();
    await act(() => result.current.drawPicture("star", { x: 1200, y: 800 }));
    const calls = vi.mocked(nodesApi.createNode).mock.calls.map((c) => c[1]);
    expect(calls).toHaveLength(PICTURES.star.dots.length);
    const ids = new Set(calls.map((c) => c.picture?.id));
    expect(ids.size).toBe(1);
    calls.forEach((c, i) => {
      expect(c).toMatchObject({ text: "", type: "Idea", parentId: null, picture: { kind: "star", dot: i } });
      expect(c.prompt).toBe(`${i + 1}. ${TRANSLATIONS.en.ui.pictures.questions.star[i]}`);
    });
    expect(params.showPoints).toHaveBeenCalledTimes(1);
    expect(params.upsertNode).toHaveBeenCalledTimes(PICTURES.star.dots.length);
  });

  it("offers everything a template grew back in one step, the root it grew from staying", async () => {
    const onStructureMade = vi.fn();
    const { result, params } = setup(null, { onStructureMade });
    const root = makeNode({ nodeId: "root", type: "Problem", x: 1200, y: 800 }) as NodeDoc;
    await act(() => result.current.applyTemplate("problem", root));
    const made = vi.mocked(nodesApi.createNode).mock.results.length;
    expect(made).toBeGreaterThan(0);
    const [ids, message] = onStructureMade.mock.calls[0];
    expect(ids).toHaveLength(made);
    expect(ids).not.toContain("root");
    // The problem template asks in three rounds; only the first shows now.
    expect(message).toBe(TRANSLATIONS.en.ui.templates.createdRounds(5, 2));
    expect(params.showNotice).not.toHaveBeenCalled();
  });

  it("makes the parent a picture card the same way from the panel as from the canvas menu", async () => {
    const { result } = setup();
    const root = makeNode({ nodeId: "root", type: "Problem", x: 1200, y: 800 }) as NodeDoc;
    await act(() => result.current.applyTemplate("problem", root));
    expect(addTemplatePicture).toHaveBeenLastCalledWith(root, "problem");
    await act(() => result.current.growStructure("goal", { x: 600, y: 400 }));
    expect(addTemplatePicture).toHaveBeenCalledTimes(2);
    expect(vi.mocked(addTemplatePicture).mock.calls[1][1]).toBe("goal");
  });

  it("frames and celebrates only a template's first round, the later ones waiting off the map", async () => {
    const { result, params } = setup();
    const root = makeNode({ nodeId: "root", type: "Problem", x: 1200, y: 800 }) as NodeDoc;
    await act(() => result.current.applyTemplate("problem", root));
    const levels = vi.mocked(nodesApi.createNode).mock.calls.map(([, input]) => input.level);
    expect(levels.filter((l) => l === 1)).toHaveLength(5);
    expect(vi.mocked(params.showNodes).mock.calls[0][0]).toHaveLength(5);
  });

  it("offers a picture's dots back too, even when it was cut short", async () => {
    const onStructureMade = vi.fn();
    const { result, params } = setup(null, { onStructureMade });
    vi.mocked(nodesApi.createNode).mockResolvedValueOnce(makeNode({ nodeId: "d1" }) as NodeDoc).mockRejectedValueOnce(new Error("down"));
    await act(() => result.current.drawPicture("star", { x: 1200, y: 800 }));
    expect(onStructureMade).toHaveBeenCalledWith(["d1"], expect.any(String));
    expect(params.setActionError).toHaveBeenCalled();
  });

  it("makes a type's picture of that type: a stop sign's dots are Problems", async () => {
    const { result } = setup();
    await act(() => result.current.drawPicture("stop", { x: 1200, y: 800 }));
    const calls = vi.mocked(nodesApi.createNode).mock.calls.map((c) => c[1]);
    expect(calls).toHaveLength(PICTURES.stop.dots.length);
    calls.forEach((c) => {
      expect(c).toMatchObject({ type: "Problem", picture: { kind: "stop" } });
      expect(TRANSLATIONS.en.ui.pictures.questions.stop.some((q) => c.prompt?.endsWith(q))).toBe(true);
    });
    // Every dot asks a different question.
    expect(new Set(calls.map((c) => c.prompt?.replace(/^\d+\. /, ""))).size).toBe(calls.length);
  });

  it("does nothing without a pending node", async () => {
    const { result } = setup(null);
    await act(() => result.current.confirmPendingCreate("Hello", "Option"));
    expect(nodesApi.createNode).not.toHaveBeenCalled();
  });

  it("creates a circle as a root and two children under it", async () => {
    const { result, params } = setup();
    await act(() => result.current.createCircle());
    const calls = vi.mocked(nodesApi.createNode).mock.calls.map(([, body]) => body);
    expect(calls).toHaveLength(3);
    expect(calls[0]).toMatchObject({ type: "unknown", parentId: null });
    expect(calls[1]).toMatchObject({ type: "Option", parentId: "n1" });
    expect(calls[2]).toMatchObject({ type: "Option", parentId: "n1" });
    expect(params.setSelectedId).toHaveBeenCalledWith("n1");
  });

  it("creates a text's main node and pieces on their spots, and packs the ones without a spot", async () => {
    vi.mocked(nodesApi.packNodes).mockImplementation(async (containerId, ids) => ({
      success: true,
      container: makeNode({ nodeId: containerId }) as NodeDoc,
      members: ids.map((id) => makeNode({ nodeId: id, packedIntoNodeId: containerId }) as NodeDoc),
    }));
    const { result, params } = setup();
    const spots = [
      { x: 100, y: 100 },
      { x: 300, y: 100 },
    ];
    await act(() =>
      result.current.createFromText({
        text: "Whole text",
        rootType: "Problem",
        withRoot: true,
        pieces: [
          { id: "a", text: "A", type: "Option" },
          { id: "b", text: "B", type: "Fail" },
        ],
        packed: new Set(["a"]),
        spots,
      }),
    );
    const calls = vi.mocked(nodesApi.createNode).mock.calls.map(([, body]) => body);
    expect(calls[0]).toMatchObject({ text: "Whole text", type: "Problem", x: 100, y: 100, parentId: null });
    // The piece with a spot first, then the packed one on the main node's spot.
    expect(calls[1]).toMatchObject({ text: "B", x: 300, y: 100, parentId: "n1" });
    expect(calls[2]).toMatchObject({ text: "A", x: 100, y: 100, parentId: "n1" });
    expect(nodesApi.packNodes).toHaveBeenCalledWith("n1", ["n3"]);
    expect(params.showNodes).toHaveBeenCalledWith(["n1", "n2"]);
  });

  it("hangs text pieces from other pieces and from nodes already on the map", async () => {
    const { result, params } = setup();
    params.positions.set("old", { x: 900, y: 900 });
    await act(() =>
      result.current.createFromText({
        text: "Whole text",
        rootType: "Problem",
        withRoot: true,
        rootParentId: "top",
        pieces: [
          { id: "child", text: "Child", type: "Option", parentId: "parent" },
          { id: "parent", text: "Parent", type: "Fail" },
          { id: "beside", text: "Beside", type: "Success", parentId: "old" },
        ],
        packed: new Set(),
        spots: [
          { x: 100, y: 100 },
          { x: 300, y: 100 },
          { x: 500, y: 100 },
        ],
      }),
    );
    const calls = vi.mocked(nodesApi.createNode).mock.calls.map(([, body]) => body);
    expect(calls[0]).toMatchObject({ text: "Whole text", parentId: "top" });
    // The parent piece is made before the one hanging from it.
    expect(calls[1]).toMatchObject({ text: "Parent", parentId: "n1", x: 300 });
    expect(calls[2]).toMatchObject({ text: "Child", parentId: "n2", x: 500 });
    // Beside the map node it hangs from, not on a spot.
    expect(calls[3]).toMatchObject({ text: "Beside", parentId: "old", x: 900, y: 900 });
  });

  it("splits a node: its pieces hang beside it, then it keeps only what's left", async () => {
    vi.mocked(nodesApi.updateNode).mockImplementation(async (nodeId, body) => makeNode({ nodeId, ...body }) as NodeDoc);
    const { result, params } = setup();
    params.positions.set("old", { x: 900, y: 900 });
    await act(() =>
      result.current.createFromText({
        text: "Trip\nhotel",
        rootType: "Problem",
        withRoot: false,
        pieces: [{ id: "a", text: "hotel", type: "Option", parentId: "old" }],
        packed: new Set(),
        spots: [],
        splitNode: { nodeId: "old", text: "Trip" },
      }),
    );
    expect(vi.mocked(nodesApi.createNode).mock.calls[0][1]).toMatchObject({ text: "hotel", parentId: "old", x: 900, y: 900 });
    expect(nodesApi.updateNode).toHaveBeenCalledWith("old", { text: "Trip" });
    expect(params.upsertNode).toHaveBeenLastCalledWith(expect.objectContaining({ nodeId: "old", text: "Trip" }));
  });

  it("leaves the split node's text alone when it keeps all of it", async () => {
    const { result } = setup();
    await act(() =>
      result.current.createFromText({
        text: "a b",
        rootType: "Problem",
        withRoot: false,
        pieces: [{ id: "a", text: "b", type: "Option", parentId: "old" }],
        packed: new Set(),
        spots: [],
        splitNode: { nodeId: "old", text: null },
      }),
    );
    expect(nodesApi.updateNode).not.toHaveBeenCalled();
  });
});
