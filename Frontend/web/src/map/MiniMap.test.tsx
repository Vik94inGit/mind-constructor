import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { MiniMap } from "./MiniMap";
import { I18nProvider } from "../i18n/I18nContext";

if (!("ResizeObserver" in window)) {
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
}

function renderMiniMap(subzones: React.ComponentProps<typeof MiniMap>["subzones"]) {
  const wrapRef = { current: document.createElement("div") };
  return render(
    <I18nProvider>
      <MiniMap
        wrapRef={wrapRef}
        nodes={[]}
        edges={[]}
        lines={[]}
        positions={new Map()}
        groups={[]}
        subzones={subzones}
        canvasW={2400}
        canvasH={1600}
        zoom={1}
        hScrollMargin={0}
        vScrollMargin={0}
        onPanTo={vi.fn()}
      />
    </I18nProvider>,
  );
}

describe("MiniMap subzones", () => {
  it("draws each subzone scaled down as a soft tone with no line, quieter than a zone", () => {
    const { container } = renderMiniMap([
      {
        rootId: "p",
        kind: "solutions",
        memberIds: ["p", "s"],
        outline: [
          { x: 0, y: 0 },
          { x: 2400, y: 0 },
          { x: 1200, y: 1600 },
        ],
      },
    ]);
    const drawn = container.querySelector('[data-testid="minimap-subzone"]')!;
    // Quieter than a zone (filled 0.26 with an edge): a soft tone, no line.
    expect(drawn.getAttribute("fill")).toBe("var(--zone-positive)");
    expect(Number(drawn.getAttribute("fill-opacity"))).toBeLessThan(0.26);
    expect(drawn.getAttribute("stroke")).toBe("none");
    const xs = drawn.getAttribute("points")!.split(" ").map((p) => Number(p.split(",")[0]));
    expect(Math.max(...xs)).toBeLessThan(2400);
  });

  it("draws none when there are none", () => {
    const { container } = renderMiniMap(undefined);
    expect(container.querySelector('[data-testid="minimap-subzone"]')).toBeNull();
  });
});
