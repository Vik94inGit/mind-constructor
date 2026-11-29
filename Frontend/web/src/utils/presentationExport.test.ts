import { describe, expect, it } from "vitest";
import { presentationFileName, presentationHtml } from "./presentationExport";
import { computeSlideGroups } from "./presentation";
import { NODE_TYPE_COLORS } from "./nodeType";
import { TRANSLATIONS } from "../i18n/translations";
import { makeNode } from "../test/fixtures";

const en = TRANSLATIONS.en;
const strings = {
  types: en.ui.types,
  prev: en.ui.presentation.prev,
  next: en.ui.presentation.next,
  under: en.ui.presentation.under,
  slideCount: en.ui.presentation.slideCount,
  note: en.ui.presentation.downloadNote,
};

describe("the downloaded presentation", () => {
  const slides = computeSlideGroups([
    makeNode({ nodeId: "trip", text: "Weekend <trip>", type: "Problem", createdAt: "2026-01-01T00:00:00Z" }),
    makeNode({ nodeId: "hotel", text: "Book a hotel", type: "Option", parentId: "trip", createdAt: "2026-01-02T00:00:00Z" }),
  ]);

  it("has every slide in order, with its children, the parent above, and its count", () => {
    const html = presentationHtml("My map", slides, NODE_TYPE_COLORS, strings);
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain("<title>My map</title>");
    const sections = html.match(/<section[\s\S]*?<\/section>/g)!;
    expect(sections).toHaveLength(2);
    expect(sections[0]).toContain("<h2>Weekend &lt;trip&gt;</h2>");
    expect(sections[0]).toContain("Book a hotel");
    expect(sections[0]).toContain("1 / 2");
    expect(sections[1]).toContain(`↑ ${en.ui.presentation.under("Weekend &lt;trip&gt;")}`);
  });

  it("escapes what the user wrote, so it can't run as markup", () => {
    const html = presentationHtml("<script>x</script>", computeSlideGroups([makeNode({ nodeId: "a", text: '"><img onerror=x>' })]), NODE_TYPE_COLORS, strings);
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt;");
  });

  it("names the file after the map", () => {
    expect(presentationFileName("Plans: 2026/27")).toBe("Plans 2026 27.html");
    expect(presentationFileName("  ")).toBe("presentation.html");
  });
});
