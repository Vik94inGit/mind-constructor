import { avoidOverlap, footprintObstacles, getZoneReach, NODE_FOOTPRINT } from "./canvasLayout";
import type { ViewportBounds } from "./canvasLayout";
import { MIN_NODE_GAP } from "./zoneRules";
import { zoneParentId } from "./nodeType";
import { MAGNET_PULL_FACTOR } from "./parentMagnet";
import type { NodeDoc } from "../types";

type Pt = { x: number; y: number };

// The magnet's layout variants: besides calling far nodes back in
// (utils/parentMagnet.ts), a parent can lay its own nodes out around itself
// in one of a few compositions. Each child keeps its own branch: the nodes
// hanging from it move by the same step, so a branch keeps its shape. Every
// node then takes the nearest spot that covers nothing, as the magnet does.
//  - ring:  evenly round the parent, in the order they already go round it.
//  - tree:  in rows under the parent, left to right as they already stand.
//  - sides: half on the left, half on the right, each a column.

export type MagnetLayout = "ring" | "tree" | "sides";
export const MAGNET_LAYOUTS: MagnetLayout[] = ["ring", "tree", "sides"];

/** Most children in one row of the tree before a new row starts. */
export const TREE_ROW_MAX = 4;
const GAP = 24;

/** Where each child (in `children`' order) is meant to go, before any overlap is settled. */
export function layoutSpots(layout: MagnetLayout, parent: Pt, children: { id: string; at: Pt }[], reach: number): Map<string, Pt> {
  const spots = new Map<string, Pt>();
  const n = children.length;
  if (n === 0) return spots;
  const near = reach * MAGNET_PULL_FACTOR;
  const colStep = NODE_FOOTPRINT.h + GAP;
  const rowStep = NODE_FOOTPRINT.w + GAP;
  const angleOf = (p: Pt) => Math.atan2(p.y - parent.y, p.x - parent.x);

  if (layout === "ring") {
    // Clockwise from straight up, so the first one stands over the parent.
    const fromTop = (p: Pt) => (angleOf(p) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI);
    const order = [...children].sort((a, b) => fromTop(a.at) - fromTop(b.at));
    const radius = Math.max(near, (n * rowStep) / (2 * Math.PI));
    order.forEach((c, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      spots.set(c.id, { x: parent.x + Math.cos(a) * radius, y: parent.y + Math.sin(a) * radius });
    });
  } else if (layout === "tree") {
    const order = [...children].sort((a, b) => a.at.x - b.at.x || a.at.y - b.at.y);
    order.forEach((c, i) => {
      const row = Math.floor(i / TREE_ROW_MAX);
      const inRow = Math.min(TREE_ROW_MAX, n - row * TREE_ROW_MAX);
      const col = i % TREE_ROW_MAX;
      spots.set(c.id, {
        x: parent.x + (col - (inRow - 1) / 2) * rowStep,
        y: parent.y + near + row * colStep,
      });
    });
  } else {
    // The ones already more to the left go left; the halves differ by one at most.
    const byX = [...children].sort((a, b) => a.at.x - b.at.x || a.at.y - b.at.y);
    const leftCount = Math.floor(n / 2);
    const columns = [byX.slice(0, leftCount), byX.slice(leftCount)];
    const dx = Math.max(near, rowStep);
    columns.forEach((col, side) => {
      const sign = side === 0 ? -1 : 1;
      col.sort((a, b) => a.at.y - b.at.y);
      col.forEach((c, i) => {
        spots.set(c.id, { x: parent.x + sign * dx, y: parent.y + (i - (col.length - 1) / 2) * colStep });
      });
    });
  }
  return spots;
}

/**
 * New spots for `parentId`'s own children laid out as `layout`, and for the
 * nodes hanging from them, which move with their branch. Only nodes
 * `canMove` allows are moved; the rest stay put and are kept clear of.
 * `obstaclePoints(exclude)` gives every other visible node's spot, minus
 * `exclude`. Nodes that end where they were aren't in the result.
 */
export function magnetLayout(
  layout: MagnetLayout,
  parentId: string,
  nodes: NodeDoc[],
  positions: Map<string, Pt>,
  canMove: (node: NodeDoc) => boolean,
  obstaclePoints: (exclude: Set<string>) => Pt[],
  bounds: ViewportBounds,
  reach: number = getZoneReach(),
  footprintScale = 1,
): Map<string, Pt> {
  const parent = positions.get(parentId);
  if (!parent) return new Map();
  const childrenOf = new Map<string, NodeDoc[]>();
  for (const n of nodes) {
    const p = zoneParentId(n);
    if (!p || n.isWeapon) continue;
    if (!childrenOf.has(p)) childrenOf.set(p, []);
    childrenOf.get(p)!.push(n);
  }
  const movable = (n: NodeDoc) => canMove(n) && positions.has(n.nodeId);
  const children = (childrenOf.get(parentId) ?? []).filter(movable);
  if (children.length === 0) return new Map();

  // Each child's branch: the nodes under it that move along with it.
  const branchOf = new Map<string, NodeDoc[]>();
  const moving = new Set<string>(children.map((c) => c.nodeId));
  for (const child of children) {
    const branch: NodeDoc[] = [];
    const queue = [child.nodeId];
    while (queue.length) {
      for (const k of childrenOf.get(queue.shift()!) ?? []) {
        if (moving.has(k.nodeId) || k.nodeId === parentId || !movable(k)) continue;
        moving.add(k.nodeId);
        branch.push(k);
        queue.push(k.nodeId);
      }
    }
    branchOf.set(child.nodeId, branch);
  }

  const wanted = layoutSpots(
    layout,
    parent,
    children.map((c) => ({ id: c.nodeId, at: positions.get(c.nodeId)! })),
    reach,
  );
  const placed = new Map<string, Pt>();
  const fixed = obstaclePoints(moving);
  const settle = (id: string, desired: Pt) => {
    const spot = avoidOverlap(desired, footprintObstacles([...fixed, ...placed.values()], MIN_NODE_GAP, footprintScale), bounds);
    placed.set(id, spot);
    return spot;
  };
  // Children first, all of them, so a branch never takes a child's spot.
  for (const child of children) settle(child.nodeId, wanted.get(child.nodeId)!);
  for (const child of children) {
    const from = positions.get(child.nodeId)!;
    const to = placed.get(child.nodeId)!;
    for (const k of branchOf.get(child.nodeId)!) {
      const at = positions.get(k.nodeId)!;
      settle(k.nodeId, { x: at.x + to.x - from.x, y: at.y + to.y - from.y });
    }
  }
  for (const [id, p] of placed) {
    const was = positions.get(id)!;
    if (was.x === p.x && was.y === p.y) placed.delete(id);
  }
  return placed;
}
