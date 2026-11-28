// A problem and its solutions (or a solution and its problems) set apart
// inside their zone. A Problem's zone can hold many children of every kind;
// the ones that answer it — its Solutions and Options — get a subzone of their
// own with it, drawn inside the zone, so the answers read at a glance among
// everything else hanging from it. The same the other way round: a Solution's
// zone sets apart the Problems it runs into.
//
// The subzone holds the parent, its answering children and their own
// children, except a grandchild that is itself the parent of 2+ children:
// that branch has its own zone, and pulling it in would only add noise.
import { branchCorners, getZoneReach } from "./canvasLayout";
import type { NodeGroup } from "./canvasLayout";
import { zoneParentId } from "./nodeType";
import type { NodeDoc, NodeType } from "../types";

type Pt = { x: number; y: number };

/** "solutions": a problem with its solutions; "problems": a solution with its problems. */
export type SubzoneKind = "solutions" | "problems";

const PROBLEM_SIDE = new Set<NodeType>(["Problem", "Problematic option"]);
const SOLUTION_SIDE = new Set<NodeType>(["Solution", "Option"]);

/** Which kind of subzone a parent of this type gets, and the child types that answer it. Null for every other type. */
export function subzoneKindFor(type: NodeType): SubzoneKind | null {
  if (PROBLEM_SIDE.has(type)) return "solutions";
  if (SOLUTION_SIDE.has(type)) return "problems";
  return null;
}

function answers(kind: SubzoneKind, type: NodeType): boolean {
  return kind === "solutions" ? SOLUTION_SIDE.has(type) : PROBLEM_SIDE.has(type);
}

export interface SubzoneMembers {
  rootId: string;
  kind: SubzoneKind;
  /** Root first, then its answering children, then their kept children. */
  ids: string[];
  /** Each member's parent's index in `ids` (-1 for the root). */
  parentIdx: number[];
}

const isReal = (n: NodeDoc) => !n.isWeapon && !n.isProtection;

/** Children of every node by its zone parent (attacks on a node stay outside, like in zones). */
export function childrenByZoneParent(nodes: NodeDoc[]): Map<string, NodeDoc[]> {
  const out = new Map<string, NodeDoc[]>();
  for (const n of nodes) {
    const parentId = zoneParentId(n);
    if (!parentId) continue;
    if (!out.has(parentId)) out.set(parentId, []);
    out.get(parentId)!.push(n);
  }
  return out;
}

/**
 * Who is in `rootId`'s subzone, or null when it has none: its type has no
 * answering side, no child answers it, every child answers it (then the zone
 * itself already is the subzone), or there are fewer than 3 members to make
 * an area.
 */
export function subzoneMembers(
  rootId: string,
  nodes: NodeDoc[],
  childrenOf: Map<string, NodeDoc[]> = childrenByZoneParent(nodes),
): SubzoneMembers | null {
  const root = nodes.find((n) => n.nodeId === rootId);
  if (!root || !isReal(root)) return null;
  const kind = subzoneKindFor(root.type);
  if (!kind) return null;
  const children = (childrenOf.get(rootId) ?? []).filter(isReal);
  const answering = children.filter((c) => answers(kind, c.type));
  if (answering.length === 0 || answering.length === children.length) return null;
  const ids = [rootId];
  const parentIdx = [-1];
  for (const child of answering) {
    ids.push(child.nodeId);
    parentIdx.push(0);
  }
  answering.forEach((child, i) => {
    for (const grandchild of (childrenOf.get(child.nodeId) ?? []).filter(isReal)) {
      // A grandchild that heads 2+ children of its own is a zone of its own: left out.
      const own = (childrenOf.get(grandchild.nodeId) ?? []).filter(isReal);
      if (own.length > 1) continue;
      ids.push(grandchild.nodeId);
      parentIdx.push(i + 1);
    }
  });
  if (ids.length < 3) return null;
  return { rootId, kind, ids, parentIdx };
}

export interface AnswerSubzone {
  rootId: string;
  kind: SubzoneKind;
  memberIds: string[];
  outline: Pt[];
  /** The nodeId at each corner of `outline`, in the same order. */
  outlineIds: string[];
}

/**
 * The subzone inside each drawn zone that has one. Built over the same nodes
 * the zones are, so a zone that isn't drawn (layout "none", packed away)
 * gets no subzone either.
 */
export function computeAnswerSubzones(
  groups: NodeGroup[],
  visibleNodes: NodeDoc[],
  positions: Map<string, Pt>,
  reach: number = getZoneReach(),
): AnswerSubzone[] {
  const childrenOf = childrenByZoneParent(visibleNodes);
  const byId = new Map(visibleNodes.map((n) => [n.nodeId, n]));
  const out: AnswerSubzone[] = [];
  for (const g of groups) {
    const members = subzoneMembers(g.rootId, visibleNodes, childrenOf);
    if (!members) continue;
    const pts = members.ids.map((id) => {
      const n = byId.get(id);
      return positions.get(id) ?? { x: n?.x ?? 0, y: n?.y ?? 0 };
    });
    const order = branchCorners(pts, members.parentIdx, reach);
    if (order.length < 3) continue;
    out.push({
      rootId: g.rootId,
      kind: members.kind,
      memberIds: members.ids,
      outline: order.map((i) => pts[i]),
      outlineIds: order.map((i) => members.ids[i]),
    });
  }
  return out;
}
