import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { usePresentationReplay } from "./usePresentationReplay";
import { APPEAR_MS } from "../utils/nodeEntrance";
import { LAND_MS, LEAD_MS, STEP_MS } from "../utils/presentationEdits";
import { makeNode } from "../test/fixtures";
import type { NodeDoc } from "../types";

const positions = new Map([
  ["a", { x: 100, y: 100 }],
  ["b", { x: 300, y: 100 }],
  ["c", { x: 500, y: 400 }],
]);

function setup() {
  const root = document.createElement("div");
  root.innerHTML = ["a", "b", "c"].map((id) => `<div data-reveal-node="${id}"></div>`).join("");
  document.body.appendChild(root);
  const centerOnPoint = vi.fn();
  const hook = renderHook(
    ({ presenting, nodes }: { presenting: boolean; nodes: NodeDoc[] }) =>
      usePresentationReplay({ presenting, nodes, positions, canvasRef: { current: root }, centerOnPoint }),
    { initialProps: { presenting: false, nodes: [makeNode({ nodeId: "a" }), makeNode({ nodeId: "b" })] } },
  );
  const opacity = (id: string) => (root.querySelector(`[data-reveal-node="${id}"]`) as HTMLElement).style.opacity;
  return { ...hook, opacity, centerOnPoint };
}

describe("usePresentationReplay", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("after the presentation, glides to the deleted node as it pops, then to the new one as it grows in", () => {
    const { result, rerender, opacity, centerOnPoint } = setup();
    rerender({ presenting: true, nodes: [makeNode({ nodeId: "a" }), makeNode({ nodeId: "b" })] });
    // Edited while presenting: b deleted, c added. Nothing plays yet.
    rerender({ presenting: true, nodes: [makeNode({ nodeId: "a" }), makeNode({ nodeId: "c" })] });
    expect(result.current.active).toBe(false);

    rerender({ presenting: false, nodes: [makeNode({ nodeId: "a" }), makeNode({ nodeId: "c" })] });
    expect(result.current.active).toBe(true);
    // The new node is hidden from the first frame after the overlay goes.
    expect(opacity("c")).toBe("0");
    expect(opacity("a")).toBe("");

    act(() => vi.advanceTimersByTime(LEAD_MS + 20));
    expect(centerOnPoint).toHaveBeenLastCalledWith(300, 100, { aboveSheet: false });
    act(() => vi.advanceTimersByTime(LAND_MS));
    expect(result.current.bursts).toHaveLength(1);
    expect(result.current.bursts[0]).toMatchObject({ x: 300, y: 100 });

    act(() => vi.advanceTimersByTime(STEP_MS - LAND_MS));
    expect(centerOnPoint).toHaveBeenLastCalledWith(500, 400, { aboveSheet: false });
    expect(opacity("c")).toBe("0");
    act(() => vi.advanceTimersByTime(LAND_MS + APPEAR_MS / 2));
    expect(Number(opacity("c"))).toBeGreaterThan(0);

    act(() => vi.advanceTimersByTime(2000));
    expect(result.current.active).toBe(false);
    expect(opacity("c")).toBe("");
  });

  it("plays nothing when nothing came or went", () => {
    const { result, rerender, centerOnPoint } = setup();
    const nodes = [makeNode({ nodeId: "a" }), makeNode({ nodeId: "b" })];
    rerender({ presenting: true, nodes });
    rerender({ presenting: false, nodes });
    expect(result.current.active).toBe(false);
    act(() => vi.advanceTimersByTime(3000));
    expect(centerOnPoint).not.toHaveBeenCalled();
  });

  it("a skip while presenting drops the replay, and a press during it shows the rest at once", () => {
    const { result, rerender, opacity } = setup();
    const before = [makeNode({ nodeId: "a" }), makeNode({ nodeId: "b" })];
    const after = [...before, makeNode({ nodeId: "c" })];
    rerender({ presenting: true, nodes: before });
    rerender({ presenting: true, nodes: after });
    act(() => result.current.skip());
    rerender({ presenting: false, nodes: after });
    expect(result.current.active).toBe(false);
    expect(opacity("c")).toBe("");

    rerender({ presenting: true, nodes: before });
    rerender({ presenting: false, nodes: after });
    expect(result.current.active).toBe(true);
    expect(opacity("c")).toBe("0");
    act(() => result.current.skip());
    expect(result.current.active).toBe(false);
    expect(opacity("c")).toBe("");
  });
});
