import { describe, expect, it } from "vitest";
import { cleanPastedText, isShortPaste, SHORT_PASTE_MAX } from "./pasteText";

describe("cleanPastedText", () => {
  it("trims and makes line ends plain", () => {
    expect(cleanPastedText("  a\r\nb\rc \n")).toBe("a\nb\nc");
  });
  it("treats nothing as empty", () => {
    expect(cleanPastedText(null)).toBe("");
    expect(cleanPastedText(undefined)).toBe("");
    expect(cleanPastedText(" \n ")).toBe("");
  });
});

describe("isShortPaste", () => {
  it("takes one short paragraph", () => {
    expect(isShortPaste("A copied line")).toBe(true);
    expect(isShortPaste("two\nlines")).toBe(true);
    expect(isShortPaste("x".repeat(SHORT_PASTE_MAX))).toBe(true);
  });
  it("sends long text or several paragraphs to Text → nodes", () => {
    expect(isShortPaste("x".repeat(SHORT_PASTE_MAX + 1))).toBe(false);
    expect(isShortPaste("first\n\nsecond")).toBe(false);
    expect(isShortPaste("first\n  \nsecond")).toBe(false);
  });
});
