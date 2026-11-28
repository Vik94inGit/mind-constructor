import { describe, expect, it } from "vitest";
import { makeNode } from "../test/fixtures";
import { FULL_CANVAS_BOUNDS, NODE_FOOTPRINT } from "./canvasLayout";
import { layoutSpots, magnetLayout, TREE_ROW_MAX } from "./magnetLayouts";
import type { MagnetLayout } from "./magnetLayouts";
import type { NodeDoc } from "../types";

type Pt = { x: number; y: number };
const REACH = 300;
const P = { x: 1500, y: 1500 };
const overlap = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < NODE_FOOTPRINT.w && Math.abs(a.y - b.y) < NODE_FOOTPRINT.h;

function run(layout: MagnetLayout, nodes: NodeDoc[], positions: Map<string, Pt>, canMove = (_n: NodeDoc) => true) {
  const obstaclePoints = (exclude: Set<string>) =>
    Array.from(positions).filter(([id]) => !exclude.has(id)).map(([, p]) => p);
  return magnetLayout(layout, "p", nodes, positions, canMove, obstaclePoints, FULL_CANVAS_BOUNDS, REACH);
}

function star(count: number) {
  const nodes = [makeNode({ nodeId: "p", parentId: null })];
  const positions = new Map<string, Pt>([["p", P]]);
  for (let i = 0; i < count; i++) {
    nodes.push(makeNode({ nodeId: `c${i}`, parentId: "p" }));
    // Scattered far and wide, some crowded together.
    positions.set(`c${i}`, { x: 400 + ((i * 397) % 2200), y: 300 + ((i * 613) % 2400) });
  }
  return { nodes, positions };
}

function finalSpots(positions: Map<string, Pt>, moved: Map<string, Pt>) {
  return Array.from(positions, ([id, p]) => moved.get(id) ?? p);
}

describe("layoutSpots", () => {
  const kids = (pts: Pt[]) => pts.map((at, i) => ({ id: `c${i}`, at }));

  it("ring: evenly round the parent, the first one straight above it", () => {
    const spots = layoutSpots("ring", P, kids([{ x: P.x + 10, y: P.y - 500 }, { x: P.x + 400, y: P.y }, { x: P.x, y: P.y + 400 }, { x: P.x - 400, y: P.y }]), REACH);
    const pts = ["c0", "c1", "c2", "c3"].map((id) => spots.get(id)!);
    const r = Math.hypot(pts[0].x - P.x, pts[0].y - P.y);
    for (const p of pts) expect(Math.hypot(p.x - P.x, p.y - P.y)).toBeCloseTo(r);
    expect(pts[0].x).toBeCloseTo(P.x);
    expect(pts[0].y).toBeLessThan(P.y);
    // Keeps the order they went round in: c1 was on the right, it stays there.
    expect(pts[1].x).toBeGreaterThan(P.x);
    expect(pts[3].x).toBeLessThan(P.x);
  });

  it("tree: in rows under the parent, keeping left to right", () => {
    const n = TREE_ROW_MAX + 2;
    const spots = layoutSpots("tree", P, kids(Array.from({ length: n }, (_, i) => ({ x: 3000 - i * 100, y: 200 }))), REACH);
    for (const p of spots.values()) expect(p.y).toBeGreaterThan(P.y);
    // c0 stood the most to the right: it's last in the first row.
    const firstRow = Array.from(spots.values()).filter((p) => p.y === spots.get(`c${n - 1}`)!.y);
    expect(firstRow).toHaveLength(TREE_ROW_MAX);
    expect(spots.get(`c${n - 1}`)!.x).toBeLessThan(spots.get(`c${n - 2}`)!.x);
  });

  it("sides: halves on the left and the right", () => {
    const spots = layoutSpots("sides", P, kids([{ x: 100, y: 100 }, { x: 200, y: 900 }, { x: 2900, y: 100 }, { x: 3000, y: 900 }, { x: 2800, y: 500 }]), REACH);
    const left = Array.from(spots.values()).filter((p) => p.x < P.x);
    const right = Array.from(spots.values()).filter((p) => p.x > P.x);
    expect(left).toHaveLength(2);
    expect(right).toHaveLength(3);
    expect(spots.get("c0")!.x).toBeLessThan(P.x);
    expect(spots.get("c3")!.x).toBeGreaterThan(P.x);
  });
});

describe("magnetLayout", () => {
  for (const layout of ["ring", "tree", "sides"] as const) {
    it(`${layout}: no node ends up on top of another`, () => {
      const { nodes, positions } = star(9);
      const moved = run(layout, nodes, positions);
      expect(moved.size).toBe(9);
      const spots = finalSpots(positions, moved);
      for (let i = 0; i < spots.length; i++)
        for (let j = i + 1; j < spots.length; j++) expect(overlap(spots[i], spots[j])).toBe(false);
    });
  }

  it("a child's own branch moves with it, keeping its shape", () => {
    const nodes = [
      makeNode({ nodeId: "p", parentId: null }),
      makeNode({ nodeId: "c", parentId: "p" }),
      makeNode({ nodeId: "g", parentId: "c" }),
    ];
    const positions = new Map<string, Pt>([["p", P], ["c", { x: 2600, y: 400 }], ["g", { x: 2900, y: 400 }]]);
    const moved = run("ring", nodes, positions);
    const c = moved.get("c")!;
    const g = moved.get("g")!;
    expect(g.x - c.x).toBeCloseTo(300);
    expect(g.y - c.y).toBeCloseTo(0);
  });

  it("leaves nodes it may not move where they are, and keeps clear of them", () => {
    const nodes = [
      makeNode({ nodeId: "p", parentId: null }),
      makeNode({ nodeId: "mine", parentId: "p" }),
      makeNode({ nodeId: "theirs", parentId: "p" }),
    ];
    // "theirs" sits right where the ring's first spot would be.
    const positions = new Map<string, Pt>([["p", P], ["mine", { x: P.x, y: 300 }], ["theirs", { x: P.x, y: P.y - REACH * 0.6 }]]);
    const moved = run("ring", nodes, positions, (n) => n.nodeId !== "theirs");
    expect(moved.has("theirs")).toBe(false);
    expect(overlap(moved.get("mine")!, positions.get("theirs")!)).toBe(false);
  });

  it("does nothing for a node with no children", () => {
    const nodes = [makeNode({ nodeId: "p", parentId: null })];
    expect(run("tree", nodes, new Map([["p", P]])).size).toBe(0);
  });
});
