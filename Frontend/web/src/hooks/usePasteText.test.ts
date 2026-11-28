import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { usePasteText } from "./usePasteText";

const strings = { pastedNote: "pasted", noText: "empty", noRoom: "no room", readFailed: "blocked" };

function setup(readText: () => Promise<string>, spot: { x: number; y: number } | null = { x: 5, y: 6 }) {
  Object.defineProperty(navigator, "clipboard", { value: { readText }, configurable: true });
  const params = {
    findSpot: vi.fn(() => spot),
    createFromText: vi.fn(async () => {}),
    openTextNodes: vi.fn(),
    showNotice: vi.fn(),
    setActionError: vi.fn(),
    strings,
  };
  const { result } = renderHook(() => usePasteText(params));
  return { ...params, result };
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("usePasteText", () => {
  it("makes a short text one note on a free spot, hanging from the node it was pasted on", async () => {
    const s = setup(async () => "  A copied line \r\n");
    expect(s.result.current.canPasteText).toBe(true);
    await s.result.current.pasteText({ x: 1, y: 2 }, "n1");
    expect(s.findSpot).toHaveBeenCalledWith({ x: 1, y: 2 });
    expect(s.createFromText).toHaveBeenCalledWith(
      expect.objectContaining({ text: "A copied line", withRoot: true, rootParentId: "n1", pieces: [], spots: [{ x: 5, y: 6 }] }),
    );
    expect(s.showNotice).toHaveBeenCalledWith("pasted");
  });

  it("opens Text → nodes with a long text instead", async () => {
    const s = setup(async () => "first paragraph\n\nsecond paragraph");
    await s.result.current.pasteText({ x: 1, y: 2 });
    expect(s.openTextNodes).toHaveBeenCalledWith({ x: 1, y: 2 }, "first paragraph\n\nsecond paragraph", null);
    expect(s.createFromText).not.toHaveBeenCalled();
  });

  it("says so when the clipboard has no text", async () => {
    const s = setup(async () => "   ");
    await s.result.current.pasteText({ x: 0, y: 0 });
    expect(s.showNotice).toHaveBeenCalledWith("empty");
    expect(s.createFromText).not.toHaveBeenCalled();
  });

  it("says so when the browser blocks the clipboard", async () => {
    const s = setup(async () => {
      throw new Error("denied");
    });
    await s.result.current.pasteText({ x: 0, y: 0 });
    expect(s.setActionError).toHaveBeenCalledWith("blocked");
  });

  it("says so when the map has no room", async () => {
    const s = setup(async () => "short", null);
    await s.result.current.pasteText({ x: 0, y: 0 });
    expect(s.setActionError).toHaveBeenCalledWith("no room");
    expect(s.createFromText).not.toHaveBeenCalled();
  });
});
