import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { APPEAR_MS, appearAmount, applyEntranceFrame } from "../utils/nodeEntrance";
import { presentationEdits, replayEndMs, replayTimeline, snapshotForEdits } from "../utils/presentationEdits";
import type { EditSnapshot, TimedStep } from "../utils/presentationEdits";
import { BURST_MS } from "../map/NodeBurst";
import { resolveId } from "../offline/sync";
import type { Burst } from "./useNodeBursts";
import type { NodeDoc } from "../types";

type Point = { x: number; y: number };

interface Params {
  presenting: boolean;
  /** Every node on the map, packed ones too. */
  nodes: NodeDoc[];
  /** Each node's resting spot on the canvas. */
  positions: Map<string, Point>;
  /** The canvas element every node/zone/link is rendered inside. */
  canvasRef: RefObject<HTMLElement | null>;
  /** The camera: glide so this canvas point is in the middle of the screen. */
  centerOnPoint: (x: number, y: number, opts?: { aboveSheet?: boolean }) => void;
}

interface Running {
  timeline: TimedStep[];
  /** When each new node plays: it grows in from then. */
  growAt: Map<string, number>;
  startedAt: number;
  endMs: number;
  /** Timeline entries whose camera move / pop has already happened. */
  moved: Set<number>;
  popped: Set<number>;
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Nodes added or deleted while the map was being presented, told back on the
 * canvas once the presentation closes: the camera glides to each change in
 * turn, a deleted node pops where it stood and a new one grows in where it
 * now sits (what changed: utils/presentationEdits.ts). The canvas sits under
 * the presentation untouched the whole time (hooks/usePresentation.ts), so
 * without this the user came back to a map that had quietly changed.
 *
 * Like the map's entrance (useNodeEntrance) it paints straight onto the
 * canvas DOM through applyEntranceFrame, never through React state, and a
 * new node is hidden from the very first frame after the overlay goes. A
 * press on the canvas (`skip`) shows the rest at once; `skip` while still
 * presenting drops the replay that close would start ("Show on map" goes
 * straight to the node it names). Reduced motion: no replay, the map is
 * simply as it is.
 */
export function usePresentationReplay({ presenting, nodes, positions, canvasRef, centerOnPoint }: Params) {
  const [active, setActive] = useState(false);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const camera = useRef(centerOnPoint);
  camera.current = centerOnPoint;
  const snapshot = useRef<EditSnapshot | null>(null);
  const wasPresenting = useRef(presenting);
  const dropNext = useRef(false);
  const running = useRef<Running | null>(null);
  const raf = useRef(0);
  const timers = useRef<number[]>([]);

  function paint(r: Running, root: HTMLElement, now: number) {
    const elapsed = now - r.startedAt;
    applyEntranceFrame(root, (id) => {
      const at = r.growAt.get(id);
      return at === undefined ? null : appearAmount(elapsed, at);
    });
  }

  function stop() {
    cancelAnimationFrame(raf.current);
    const root = canvasRef.current;
    if (running.current && root) applyEntranceFrame(root, () => null);
    running.current = null;
    setActive(false);
  }

  function pop(x: number, y: number, boom: boolean, key: string) {
    const id = `replay-${key}-${Date.now()}`;
    setBursts((prev) => [...prev, { id, x, y, boom }]);
    timers.current.push(window.setTimeout(() => setBursts((prev) => prev.filter((b) => b.id !== id)), BURST_MS));
  }

  function tick() {
    const r = running.current;
    const root = canvasRef.current;
    if (!r || !root) return;
    const now = performance.now();
    const elapsed = now - r.startedAt;
    r.timeline.forEach((t, i) => {
      if (t.moveAt !== null && elapsed >= t.moveAt && !r.moved.has(i)) {
        r.moved.add(i);
        camera.current(t.step.x, t.step.y, { aboveSheet: false });
      }
      if (t.step.kind === "delete" && elapsed >= t.playAt && !r.popped.has(i)) {
        r.popped.add(i);
        pop(t.step.x, t.step.y, t.step.boom, t.step.nodeId);
      }
    });
    paint(r, root, now);
    if (elapsed >= r.endMs) stop();
    else raf.current = requestAnimationFrame(tick);
  }

  function start(snap: EditSnapshot) {
    const steps = presentationEdits(snap, nodes, positions, resolveId);
    if (steps.length === 0) return;
    const timeline = replayTimeline(steps);
    const growAt = new Map<string, number>();
    for (const t of timeline) if (t.step.kind === "create") growAt.set(t.step.nodeId, t.playAt);
    running.current = {
      timeline,
      growAt,
      startedAt: performance.now(),
      endMs: replayEndMs(timeline, Math.max(APPEAR_MS, BURST_MS)),
      moved: new Set(),
      popped: new Set(),
    };
    setActive(true);
    raf.current = requestAnimationFrame(tick);
  }

  /** Cut the replay short (every new node simply there), or, while presenting, skip the one closing would start. */
  function skip() {
    if (running.current) stop();
    else if (presenting) dropNext.current = true;
  }

  // Before the browser paints: the map is noted as the presentation opens,
  // and the moment it closes, the new nodes are hidden before they show.
  useLayoutEffect(() => {
    if (presenting && !wasPresenting.current) {
      if (running.current) stop();
      snapshot.current = snapshotForEdits(nodes, positions);
      dropNext.current = false;
    } else if (!presenting && wasPresenting.current) {
      const snap = snapshot.current;
      snapshot.current = null;
      if (snap && !dropNext.current && !prefersReducedMotion()) start(snap);
      dropNext.current = false;
    }
    wasPresenting.current = presenting;
    // A re-render while it runs is painted over again before it reaches the screen.
    const r = running.current;
    const root = canvasRef.current;
    if (r && root) paint(r, root, performance.now());
  });

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      timers.current.forEach((t) => clearTimeout(t));
      running.current = null;
    },
    [],
  );

  return { active, bursts, skip };
}
