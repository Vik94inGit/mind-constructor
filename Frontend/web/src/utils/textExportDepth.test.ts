import { describe, expect, it } from "vitest";
import { buildTreeExport, exportDepths, limitDepth } from "./textExport";
import type { NodeDoc } from "../types";

const node = (nodeId: string, parentId: string | null = null) =>
  ({ nodeId, text: nodeId, type: "Idea", parentId, x: 0, y: 0 }) as NodeDoc;

const tree = [node("a"), node("b", "a"), node("c", "b"), node("d", "c"), node("e", "a")];

describe("export depth", () => {
  it("counts each node's level from the top of the list", () => {
    const depth = exportDepths(tree);
    expect(Object.fromEntries(depth)).toEqual({ a: 0, b: 1, c: 2, d: 3, e: 1 });
  });

  it("counts from wherever the list starts, not the map's root", () => {
    expect(exportDepths(tree.slice(1, 4)).get("b")).toBe(0);
  });

  it("keeps only the chosen number of levels", () => {
    expect(limitDepth(tree, 1).map((n) => n.nodeId)).toEqual(["a", "b", "e"]);
    expect(limitDepth(tree, 2).map((n) => n.nodeId)).toEqual(["a", "b", "c", "e"]);
    expect(limitDepth(tree, null)).toBe(tree);
  });

  it("drops the deeper sections from the text", () => {
    const text = buildTreeExport(limitDepth(tree, 1), new Map());
    expect(text).toContain("Idea: b");
    expect(text).not.toContain("Idea: c");
  });
});
