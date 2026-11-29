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
  it("draws each subzone scaled down as an unfilled dashed ring, unlike a zone", () => {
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
    expect(container.querySelector('[data-testid="minimap-subzone"]')).not.toBeNull();
    const drawn = container.querySelector('[data-testid="minimap-subzone-ring"]')!;
    // Unlike a zone (filled, thin solid edge): no fill, a bold dashed ring.
    expect(drawn.getAttribute("fill")).toBe("none");
    expect(drawn.getAttribute("stroke-dasharray")).toBe("3 2");
    expect(drawn.getAttribute("stroke")).toBe("var(--zone-positive)");
    const xs = drawn.getAttribute("points")!.split(" ").map((p) => Number(p.split(",")[0]));
    expect(Math.max(...xs)).toBeLessThan(2400);
  });

  it("draws none when there are none", () => {
    const { container } = renderMiniMap(undefined);
    expect(container.querySelector('[data-testid="minimap-subzone"]')).toBeNull();
  });
});
