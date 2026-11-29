import { nodeRefId, sentimentOf } from "./nodeType";
import type { NodeDoc } from "../types";

// What changed on the map while it was being presented, told back on the
// canvas once the presentation closes (hooks/usePresentationReplay.ts): the
// camera glides to each change in turn, a deleted node pops where it stood
// and a new one grows in where it now sits. Found by comparing the map as it
// was when the presentation opened with the map as it is when it closes, so
// every way a node came or went (the presenter, another member live, the
// offline outbox) is told, and a node made and deleted again in between is
// not. Pure: no React, no timing, no DOM.

type Point = { x: number; y: number };

export interface EditSnapshot {
  /** Every node on the map when the presentation opened (packed ones too, so packing isn't read as a delete). */
  nodes: NodeDoc[];
  /** Where each one stood then: where a deleted one pops. */
  positions: Map<string, Point>;
}

export type ReplayStep =
  | { kind: "create"; nodeId: string; x: number; y: number }
  | { kind: "delete"; nodeId: string; x: number; y: number; boom: boolean };

export function snapshotForEdits(nodes: NodeDoc[], positions: Map<string, Point>): EditSnapshot {
  return { nodes, positions: new Map(positions) };
}

/**
 * The nodes that went and came while presenting, in the order they're told:
 * all of them, deleted and new alike, in the order the nodes were made
 * (createdAt, oldest first), so the camera walks the map the way it was
 * written and a parent comes before the child that hangs from it. A node
 * without a createdAt comes last, keeping its place in the map's own list.
 * `resolve` maps a temporary offline id to the real one it was saved under
 * (offline/sync.ts resolveId): a node that only changed its id hasn't come or
 * gone. A node packed away has no spot of its own on the canvas and isn't
 * told either way.
 */
export function presentationEdits(
  before: EditSnapshot,
  nodes: NodeDoc[],
  positions: Map<string, Point>,
  resolve: (id: string) => string = (id) => id,
): ReplayStep[] {
  const nowIds = new Set(nodes.map((n) => n.nodeId));
  const beforeIds = new Set(before.nodes.flatMap((n) => [n.nodeId, resolve(n.nodeId)]));
  const deleted = before.nodes.flatMap((n) => {
    if (nowIds.has(n.nodeId) || nowIds.has(resolve(n.nodeId)) || nodeRefId(n.packedIntoNodeId)) return [];
    const at = before.positions.get(n.nodeId);
    const step: ReplayStep = { kind: "delete", nodeId: n.nodeId, x: at?.x ?? 0, y: at?.y ?? 0, boom: sentimentOf(n.type) === "negative" };
    return at ? [{ step, n }] : [];
  });
  const created = nodes.flatMap((n) => {
    if (beforeIds.has(n.nodeId) || beforeIds.has(resolve(n.nodeId)) || nodeRefId(n.packedIntoNodeId)) return [];
    const at = positions.get(n.nodeId);
    const step: ReplayStep = { kind: "create", nodeId: n.nodeId, x: at?.x ?? 0, y: at?.y ?? 0 };
    return at ? [{ step, n }] : [];
  });
  return [...deleted, ...created]
    .map((e, i) => ({ ...e, i }))
    .sort((a, b) => madeAt(a.n) - madeAt(b.n) || a.i - b.i)
    .map((e) => e.step);
}

function madeAt(n: NodeDoc): number {
  const t = n.createdAt ? Date.parse(n.createdAt) : NaN;
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}

// Timeline, in ms from the replay's start. Each change gets STEP_MS: the
// camera glides to it (useCanvasViewport's glide takes 520–1100ms), and
// LAND_MS in, the change itself plays: a new node grows in over APPEAR_MS
// (utils/nodeEntrance.ts), a deleted one pops (map/NodeBurst.tsx). Past
// MAX_STEPS changes the replay stops travelling: the rest all play together
// in one last beat, where the camera already is, so a big batch (a pasted
// text, a whole branch deleted) doesn't hold the map for a minute.
export const LEAD_MS = 200;
export const LAND_MS = 700;
export const STEP_MS = 1300;
export const MAX_STEPS = 10;

export interface TimedStep {
  step: ReplayStep;
  /** When the camera sets off for it; null: it plays in the last beat, without a camera move. */
  moveAt: number | null;
  /** When the change itself plays. */
  playAt: number;
}

export function replayTimeline(steps: ReplayStep[]): TimedStep[] {
  const travelled = steps.slice(0, MAX_STEPS).map((step, i) => {
    const moveAt = LEAD_MS + i * STEP_MS;
    return { step, moveAt, playAt: moveAt + LAND_MS };
  });
  const restAt = LEAD_MS + MAX_STEPS * STEP_MS;
  const rest = steps.slice(MAX_STEPS).map((step) => ({ step, moveAt: null, playAt: restAt }));
  return [...travelled, ...rest];
}

/** When the replay is over: the last change has played out. */
export function replayEndMs(timeline: TimedStep[], appearMs: number): number {
  return timeline.reduce((end, t) => Math.max(end, t.playAt + appearMs), 0);
}
