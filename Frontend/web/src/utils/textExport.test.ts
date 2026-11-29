import { describe, expect, it } from "vitest";
import { buildTreeExport, exportWords } from "./textExport";
import { formatChain } from "./copyScopes";
import { loadTranslation } from "../i18n/translations";
import type { NodeDoc, NodeType } from "../types";

const node = (nodeId: string, type: NodeType, text: string, parentId: string | null = null, y = 0) =>
  ({ nodeId, type, text, parentId, x: 0, y }) as NodeDoc;

describe("buildTreeExport", () => {
  it("writes each node once, its children nested under it", () => {
    const nodes = [
      node("p", "Problem", "Business logic overlaps"),
      node("o1", "Option", "Column names are guesses", "p", 1),
      node("o2", "Option", "Data and import", "p", 2),
      node("u", "unknown", "Edit the SELECT later", "o1", 3),
      node("s", "Solution", "Keep two import paths", "o2", 4),
      node("d", "Idea", "Data stays local", "s", 5),
    ];
    expect(buildTreeExport(nodes, new Map())).toBe(
      [
        "## Problem: Business logic overlaps",
        "- Option: Column names are guesses",
        "  - unknown: Edit the SELECT later",
        "- Option: Data and import",
        "  - Solution: Keep two import paths",
        "    - Idea: Data stays local",
      ].join("\n"),
    );
  });

  it("keeps a long text's later lines under its first", () => {
    const nodes = [node("p", "Problem", "Top"), node("o", "Option", "Line one\nLine two", "p", 1)];
    expect(buildTreeExport(nodes, new Map())).toBe("## Problem: Top\n- Option: Line one\n  Line two");
  });

  it("puts nodes with no branch under Other thoughts, and leaves attacks out", () => {
    const nodes = [
      node("a", "Idea", "Alone"),
      { ...node("w", "Problem", "Attack", null, 1), isWeapon: true } as NodeDoc,
    ];
    expect(buildTreeExport(nodes, new Map())).toBe("## Other thoughts\n- Idea: Alone");
  });

  it("orders by step number, then position", () => {
    const nodes = [
      node("p", "Problem", "Top"),
      node("b", "Idea", "Lower", "p", 9),
      { ...node("a", "Idea", "Step", "p", 99), order: 1 } as NodeDoc,
    ];
    expect(buildTreeExport(nodes, new Map())).toBe("## Problem: Top\n- 1. Idea: Step\n- Idea: Lower");
  });
});

describe("export words in the interface language", () => {
  it("names types, loose thoughts and an empty map in Russian", async () => {
    const words = exportWords(await loadTranslation("ru"));
    const nodes = [node("p", "Problem", "Top"), node("s", "Solution", "Fix", "p", 1), node("x", "Idea", "Alone", null, 2)];
    expect(buildTreeExport(nodes, new Map(), words)).toBe(
      "## Проблема: Top\n- Решение: Fix\n\n## Другие мысли\n- Идея: Alone",
    );
    expect(buildTreeExport([], new Map(), words)).toBe("Пока нечего экспортировать — на этой карте нет мыслей.");
  });

  it("drops the hint in brackets and works for the copied chain too", async () => {
    const words = exportWords(await loadTranslation("cs"));
    const chain = [node("t", "Title", "Topic"), node("u", "unknown", "Why?", "t", 1)];
    expect(formatChain(chain, undefined, words)).toBe("Nadpis: Topic\n  Otázka: Why?");
  });
});
