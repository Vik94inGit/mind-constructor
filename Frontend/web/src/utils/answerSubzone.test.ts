import { describe, expect, it } from "vitest";
import { computeAnswerSubzones, subzoneBranch, subzoneKindFor, subzoneMembers } from "./answerSubzone";
import { computeNodeGroups } from "./canvasLayout";
import type { NodeDoc, NodeType } from "../types";

const node = (nodeId: string, type: NodeType, parentId: string | null = null, x = 0, y = 0) =>
  ({ nodeId, text: nodeId, type, parentId, x, y }) as NodeDoc;

describe("subzoneKindFor", () => {
  it("gives problems their solutions and solutions their problems", () => {
    expect(subzoneKindFor("Problem")).toBe("solutions");
    expect(subzoneKindFor("Problematic option")).toBe("solutions");
    expect(subzoneKindFor("Solution")).toBe("problems");
    expect(subzoneKindFor("Option")).toBe("problems");
    expect(subzoneKindFor("Idea")).toBeNull();
    expect(subzoneKindFor("Title")).toBeNull();
  });
});

describe("subzoneMembers", () => {
  it("sets a problem's solutions apart from its other children", () => {
    const nodes = [
      node("p", "Problem"),
      node("s1", "Solution", "p"),
      node("s2", "Option", "p"),
      node("x1", "Problematic option", "p"),
      node("x2", "Idea", "p"),
    ];
    expect(subzoneMembers("p", nodes)).toEqual({
      rootId: "p",
      kind: "solutions",
      ids: ["p", "s1", "s2"],
      parentIdx: [-1, 0, 0],
    });
  });

  it("sets a solution's problems apart the other way round", () => {
    const nodes = [
      node("s", "Solution"),
      node("p1", "Problem", "s"),
      node("p2", "Problematic option", "s"),
      node("i", "Idea", "s"),
    ];
    expect(subzoneMembers("s", nodes)?.ids).toEqual(["s", "p1", "p2"]);
    expect(subzoneMembers("s", nodes)?.kind).toBe("problems");
  });

  it("has none when every child answers: the zone already is the subzone", () => {
    const nodes = [node("p", "Problem"), node("s1", "Solution", "p"), node("s2", "Solution", "p")];
    expect(subzoneMembers("p", nodes)).toBeNull();
  });

  it("keeps a single answering child, the pair making the subzone", () => {
    const nodes = [node("p", "Problem"), node("s", "Solution", "p")];
    expect(subzoneMembers("p", nodes)?.ids).toEqual(["p", "s"]);
  });

  it("has none when nothing answers, or for a type with no answering side", () => {
    expect(subzoneMembers("p", [node("p", "Problem"), node("a", "Idea", "p"), node("b", "Fail", "p")])).toBeNull();
    expect(subzoneMembers("i", [node("i", "Idea"), node("a", "Solution", "i"), node("b", "Fail", "i")])).toBeNull();
  });

  it("takes in a solution's own children", () => {
    const nodes = [
      node("p", "Problem"),
      node("s", "Solution", "p"),
      node("other", "Fail", "p"),
      node("step", "Idea", "s"),
    ];
    expect(subzoneMembers("p", nodes)).toEqual({
      rootId: "p",
      kind: "solutions",
      ids: ["p", "s", "step"],
      parentIdx: [-1, 0, 1],
    });
  });

  it("leaves out a grandchild that is the parent of 2+ children, and keeps one with a single child", () => {
    const nodes = [
      node("p", "Problem"),
      node("s", "Solution", "p"),
      node("o", "Option", "p"),
      node("other", "Fail", "p"),
      node("busy", "Idea", "s"),
      node("b1", "Idea", "busy"),
      node("b2", "Idea", "busy"),
      node("quiet", "Idea", "o"),
      node("q1", "Idea", "quiet"),
    ];
    const ids = subzoneMembers("p", nodes)!.ids;
    expect(ids).toEqual(["p", "s", "o", "quiet"]);
    expect(ids).not.toContain("busy");
    expect(ids).not.toContain("b1");
  });

  it("ignores attacks and shields", () => {
    const nodes = [
      node("p", "Problem"),
      node("s1", "Solution", "p"),
      node("s2", "Solution", "p"),
      { ...node("w", "Problem", "p"), isWeapon: true, targetNodeId: "p" } as NodeDoc,
    ];
    // The attack isn't a child in the zone, so every real child answers: no subzone.
    expect(subzoneMembers("p", nodes)).toBeNull();
  });
});

describe("computeAnswerSubzones", () => {
  const at = (nodes: NodeDoc[]) => new Map(nodes.map((n) => [n.nodeId, { x: n.x!, y: n.y! }]));

  it("wraps the problem and its solutions inside a drawn zone", () => {
    const nodes = [
      node("p", "Problem", null, 500, 500),
      node("s1", "Solution", "p", 600, 450),
      node("s2", "Solution", "p", 600, 560),
      node("x", "Problematic option", "p", 380, 500),
    ];
    const groups = computeNodeGroups(nodes, nodes, at(nodes), 1000);
    const subzones = computeAnswerSubzones(groups, nodes, at(nodes));
    expect(subzones).toHaveLength(1);
    expect(subzones[0]).toMatchObject({ rootId: "p", kind: "solutions", memberIds: ["p", "s1", "s2"] });
    expect(subzones[0].outline.length).toBeGreaterThanOrEqual(3);
  });

  it("wraps a problem with its one solution, though it heads no zone", () => {
    const nodes = [node("p", "Problem", null, 500, 500), node("s", "Solution", "p", 640, 500)];
    const subzones = computeAnswerSubzones([], nodes, at(nodes));
    expect(subzones.map((z) => z.memberIds)).toEqual([["p", "s"]]);
    // The rounded line runs clear round both cards, so neither sits on its edge.
    const xs = subzones[0].outline.map((p) => p.x);
    expect(Math.min(...xs)).toBeLessThan(500 - 40);
    expect(Math.max(...xs)).toBeGreaterThan(640 + 40);
  });

  it("wraps a problem with one solution and another child", () => {
    const nodes = [
      node("p", "Problem", null, 500, 500),
      node("s", "Solution", "p", 640, 500),
      node("f", "Fail", "p", 360, 500),
    ];
    const groups = computeNodeGroups(nodes, nodes, at(nodes), 1000);
    expect(computeAnswerSubzones(groups, nodes, at(nodes)).map((z) => z.memberIds)).toEqual([["p", "s"]]);
  });

  it("draws nothing where the zones are turned off", () => {
    const nodes = [node("p", "Problem", null, 500, 500), node("s", "Solution", "p", 640, 500)];
    expect(computeAnswerSubzones([], nodes, at(nodes), () => true)).toEqual([]);
  });
});

describe("subzoneBranch", () => {
  it("takes the parent, its answers and every level below them, but not the other children", () => {
    const nodes = [
      node("p", "Problem"),
      node("s", "Solution", "p"),
      node("x", "Problematic option", "p"),
      node("x1", "Idea", "x"),
      node("busy", "Idea", "s"),
      node("b1", "Idea", "busy"),
      node("b2", "Idea", "busy"),
      node("deep", "Idea", "b1"),
    ];
    const zone = { rootId: "p", memberIds: ["p", "s"] };
    expect(subzoneBranch(zone, nodes).map((n) => n.nodeId)).toEqual(["p", "s", "busy", "b1", "b2", "deep"]);
  });
});
