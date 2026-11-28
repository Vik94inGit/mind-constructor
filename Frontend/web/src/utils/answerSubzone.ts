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
// A parent with a single answering child (a problem and its one solution)
// gets one too, even with no zone of its own: the two are wrapped together.
// Its outline is a rounded line round every member, clear of the cards, so
// no member sits half outside on a corner.
import { realmOutline } from "./canvasLayout";
import type { NodeGroup } from "./canvasLayout";
import { nodeRefId, zoneParentId } from "./nodeType";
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
 * answering side, or no child answers it. When every child answers and the
 * parent heads a drawn zone (`headsZone`), the zone itself already is the
 * subzone, so there is none either.
 */
export function subzoneMembers(
  rootId: string,
  nodes: NodeDoc[],
  childrenOf: Map<string, NodeDoc[]> = childrenByZoneParent(nodes),
  headsZone = (childrenOf.get(rootId) ?? []).filter(isReal).length > 1,
): SubzoneMembers | null {
  const root = nodes.find((n) => n.nodeId === rootId);
  if (!root || !isReal(root)) return null;
  const kind = subzoneKindFor(root.type);
  if (!kind) return null;
  const children = (childrenOf.get(rootId) ?? []).filter(isReal);
  const answering = children.filter((c) => answers(kind, c.type));
  if (answering.length === 0) return null;
  if (headsZone && answering.length === children.length) return null;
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
  return { rootId, kind, ids, parentIdx };
}

/** How far a subzone's line stays clear of its members' centers: past the card, inside the zone's own reach. */
export const SUBZONE_PAD = 48;

/** A subzone's rounded outline round its members' positions. */
export function subzoneOutline(pts: Pt[]): Pt[] {
  return realmOutline(pts, SUBZONE_PAD);
}

export interface AnswerSubzone {
  rootId: string;
  kind: SubzoneKind;
  /** Root first; the outline is drawn round all of them, live (subzoneOutline). */
  memberIds: string[];
  outline: Pt[];
}

/**
 * Every subzone on the map. Built over the same nodes the zones are, so
 * packed-away nodes stay out; `hidden` drops parents whose zones are turned
 * off (layout "none").
 */
export function computeAnswerSubzones(
  groups: NodeGroup[],
  visibleNodes: NodeDoc[],
  positions: Map<string, Pt>,
  hidden: (rootId: string) => boolean = () => false,
): AnswerSubzone[] {
  const childrenOf = childrenByZoneParent(visibleNodes);
  const byId = new Map(visibleNodes.map((n) => [n.nodeId, n]));
  const drawn = new Set(groups.map((g) => g.rootId));
  const out: AnswerSubzone[] = [];
  for (const rootId of childrenOf.keys()) {
    if (!byId.has(rootId) || hidden(rootId)) continue;
    const members = subzoneMembers(rootId, visibleNodes, childrenOf, drawn.has(rootId));
    if (!members) continue;
    const pts = members.ids.map((id) => {
      const n = byId.get(id);
      return positions.get(id) ?? { x: n?.x ?? 0, y: n?.y ?? 0 };
    });
    out.push({ rootId, kind: members.kind, memberIds: members.ids, outline: subzoneOutline(pts) });
  }
  return out;
}

/**
 * What "Extract text" takes for a subzone: the parent, the children that
 * answer it, and everything below those children, every level. The drawn
 * subzone stops at the grandchildren to keep the canvas calm; the text
 * doesn't, so the reader's Levels choice decides how deep it goes.
 */
export function subzoneBranch(zone: { rootId: string; memberIds: string[] }, nodes: NodeDoc[]): NodeDoc[] {
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const root = byId.get(zone.rootId);
  if (!root) return [];
  const childrenOf = new Map<string, NodeDoc[]>();
  for (const n of nodes) {
    if (!isReal(n)) continue;
    const parentId = nodeRefId(n.parentId);
    if (!parentId) continue;
    if (!childrenOf.has(parentId)) childrenOf.set(parentId, []);
    childrenOf.get(parentId)!.push(n);
  }
  const answering = zone.memberIds
    .map((id) => byId.get(id))
    .filter((n): n is NodeDoc => !!n && nodeRefId(n.parentId) === zone.rootId);
  const out = [root, ...answering];
  const seen = new Set(out.map((n) => n.nodeId));
  for (let i = 1; i < out.length; i++) {
    for (const c of childrenOf.get(out[i].nodeId) ?? []) {
      if (seen.has(c.nodeId)) continue;
      seen.add(c.nodeId);
      out.push(c);
    }
  }
  return out;
}
