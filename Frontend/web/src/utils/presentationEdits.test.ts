import { describe, expect, it } from "vitest";
import { LAND_MS, LEAD_MS, MAX_STEPS, STEP_MS, presentationEdits, replayTimeline, snapshotForEdits } from "./presentationEdits";
import { makeNode } from "../test/fixtures";

const at = (entries: [string, number, number][]) => new Map(entries.map(([id, x, y]) => [id, { x, y }]));

describe("presentationEdits", () => {
  it("tells deleted and new nodes together in the order they were made, a deleted one where it stood", () => {
    const a = makeNode({ nodeId: "a" });
    const b = makeNode({ nodeId: "b", type: "Problem", createdAt: "2026-11-29T09:30:00Z" });
    const before = snapshotForEdits([a, b], at([["a", 0, 0], ["b", 10, 20]]));
    const late = makeNode({ nodeId: "late", createdAt: "2026-11-29T10:00:00Z" });
    const early = makeNode({ nodeId: "early", createdAt: "2026-11-29T09:00:00Z" });
    const steps = presentationEdits(before, [a, late, early], at([["a", 0, 0], ["late", 5, 5], ["early", 7, 7]]));
    expect(steps).toEqual([
      { kind: "create", nodeId: "early", x: 7, y: 7 },
      { kind: "delete", nodeId: "b", x: 10, y: 20, boom: true },
      { kind: "create", nodeId: "late", x: 5, y: 5 },
    ]);
  });

  it("tells nothing for a node made and deleted again, or one that only got its real id", () => {
    const a = makeNode({ nodeId: "local_1" });
    const before = snapshotForEdits([a], at([["local_1", 0, 0]]));
    const saved = makeNode({ nodeId: "real_1" });
    const resolve = (id: string) => (id === "local_1" ? "real_1" : id);
    expect(presentationEdits(before, [saved], at([["real_1", 0, 0]]), resolve)).toEqual([]);
  });

  it("doesn't read packing away or unpacking as a delete or a new node", () => {
    const packed = makeNode({ nodeId: "p", packedIntoNodeId: "box" });
    const box = makeNode({ nodeId: "box" });
    const before = snapshotForEdits([box, packed], at([["box", 0, 0]]));
    expect(presentationEdits(before, [box], at([["box", 0, 0]]))).toEqual([]);
    const fresh = makeNode({ nodeId: "q", packedIntoNodeId: "box" });
    expect(presentationEdits(before, [box, packed, fresh], at([["box", 0, 0]]))).toEqual([]);
  });
});

describe("replayTimeline", () => {
  it("gives each change its own camera move, and plays the ones past the limit together without travelling", () => {
    const steps = Array.from({ length: MAX_STEPS + 2 }, (_, i) => ({ kind: "create" as const, nodeId: `n${i}`, x: i, y: i }));
    const timeline = replayTimeline(steps);
    expect(timeline[0]).toMatchObject({ moveAt: LEAD_MS, playAt: LEAD_MS + LAND_MS });
    expect(timeline[1].moveAt).toBe(LEAD_MS + STEP_MS);
    const rest = timeline.slice(MAX_STEPS);
    expect(rest.every((t) => t.moveAt === null && t.playAt === LEAD_MS + MAX_STEPS * STEP_MS)).toBe(true);
  });
});
