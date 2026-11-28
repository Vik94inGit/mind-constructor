import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ExportTextModal } from "./ExportTextModal";
import { I18nProvider } from "../i18n/I18nContext";
import type { NodeDoc, NodeType } from "../types";

const node = (nodeId: string, type: NodeType, text: string, parentId: string | null = null, y = 0) =>
  ({ nodeId, type, text, parentId, x: 0, y }) as NodeDoc;

const nodes = [
  node("p", "Problem", "Slow app"),
  node("s", "Solution", "Cache it", "p", 1),
  node("o", "Option", "Fewer calls", "p", 2),
  node("x", "Problematic option", "Rewrite everything", "p", 3),
];

describe("ExportTextModal", () => {
  it("narrows a zone's text to its problem and solutions", async () => {
    render(
      <I18nProvider>
        <ExportTextModal
          mapName="Slow app"
          nodes={nodes}
          positions={new Map()}
          onClose={() => {}}
          subzone={{ label: "Problem and solutions", nodes: nodes.slice(0, 3) }}
        />
      </I18nProvider>,
    );
    const box = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(box.value).toContain("Rewrite everything");
    await userEvent.click(screen.getByRole("button", { name: "Problem and solutions" }));
    expect(box.value).toContain("Cache it");
    expect(box.value).toContain("Fewer calls");
    expect(box.value).not.toContain("Rewrite everything");
    await userEvent.click(screen.getByRole("button", { name: "Whole branch" }));
    expect(box.value).toContain("Rewrite everything");
  });

  it("offers no filter without a subzone", () => {
    render(
      <I18nProvider>
        <ExportTextModal mapName="Slow app" nodes={nodes} positions={new Map()} onClose={() => {}} />
      </I18nProvider>,
    );
    expect(screen.queryByTestId("extract-filter")).toBeNull();
  });

  it("keeps only the levels chosen", async () => {
    const deep = [
      node("a", "Problem", "Top"),
      node("b", "Solution", "Level one", "a", 1),
      node("c", "Idea", "Level two", "b", 2),
      node("d", "Idea", "Level three", "c", 3),
    ];
    render(
      <I18nProvider>
        <ExportTextModal mapName="Deep" nodes={deep} positions={new Map()} onClose={() => {}} />
      </I18nProvider>,
    );
    const box = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(box.value).toContain("Level three");
    await userEvent.click(screen.getByRole("button", { name: "1" }));
    expect(box.value).toContain("Level one");
    expect(box.value).not.toContain("Level two");
    await userEvent.click(screen.getByRole("button", { name: "2" }));
    expect(box.value).toContain("Level two");
    expect(box.value).not.toContain("Level three");
    await userEvent.click(screen.getByRole("button", { name: "All" }));
    expect(box.value).toContain("Level three");
  });

  it("offers no depth choice for a shallow tree", () => {
    render(
      <I18nProvider>
        <ExportTextModal mapName="Slow app" nodes={nodes} positions={new Map()} onClose={() => {}} />
      </I18nProvider>,
    );
    expect(screen.queryByTestId("extract-depth")).toBeNull();
  });
});
