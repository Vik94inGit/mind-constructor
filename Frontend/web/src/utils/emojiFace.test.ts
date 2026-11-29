import { beforeEach, describe, expect, it } from "vitest";
import { loadEmojiFirst, loadTypeEmoji, nodeEmojiFace, saveEmojiFirst, saveTypeEmoji, TYPE_SYMBOL, typeEmojiFor } from "./emojiFace";

describe("emoji first", () => {
  beforeEach(() => localStorage.clear());

  it("is off until the viewer turns it on, whatever the old setting said", () => {
    localStorage.setItem("mc_emoji_first", "1");
    expect(loadEmojiFirst()).toBe(false);
    saveEmojiFirst(true);
    expect(loadEmojiFirst()).toBe(true);
    saveEmojiFirst(false);
    expect(loadEmojiFirst()).toBe(false);
  });
});

describe("type emoji", () => {
  beforeEach(() => localStorage.clear());

  it("keeps every type on its symbol until the viewer picks an emoji for it", () => {
    expect(typeEmojiFor("Solution", {})).toBeNull();
    expect(typeEmojiFor("Solution", { Solution: "🌟" })).toBe("🌟");
  });

  it("has no emoji for a type kept on its own symbol", () => {
    expect(typeEmojiFor("Fail", { Fail: TYPE_SYMBOL })).toBeNull();
    saveTypeEmoji({ Fail: TYPE_SYMBOL });
    expect(loadTypeEmoji()).toEqual({ Fail: TYPE_SYMBOL });
  });

  it("keeps the viewer's own, dropping anything that isn't an emoji", () => {
    saveTypeEmoji({ Problem: "🔥" });
    localStorage.setItem("mc_type_emoji", JSON.stringify({ Problem: "🔥", Fail: "abc", Nope: "💡" }));
    expect(loadTypeEmoji()).toEqual({ Problem: "🔥" });
  });
});

describe("nodeEmojiFace", () => {
  it("emoji first: its own emoji face up and still, else its type's, turning over when chosen", () => {
    expect(nodeEmojiFace({ type: "Problem", emoji: "😡" }, true, {})).toEqual({ emoji: "😡", emojiUp: true, flips: false });
    expect(nodeEmojiFace({ type: "Problem", emoji: "" }, true, { Problem: "🔥" })).toEqual({ emoji: "🔥", emojiUp: true, flips: true });
  });

  it("emoji first: a type kept on its symbol shows the symbol, still", () => {
    expect(nodeEmojiFace({ type: "Fail" }, true, { Fail: TYPE_SYMBOL })).toEqual({ emoji: null, emojiUp: false, flips: false });
    expect(nodeEmojiFace({ type: "Fail", emoji: "😡" }, true, { Fail: TYPE_SYMBOL })).toEqual({ emoji: "😡", emojiUp: true, flips: false });
  });

  it("symbols first: the type's symbol up, but a node's own emoji replaces it outright", () => {
    expect(nodeEmojiFace({ type: "Problem", emoji: "😡" }, false, {})).toEqual({ emoji: "😡", emojiUp: true, flips: false });
    expect(nodeEmojiFace({ type: "Problem" }, false, {})).toEqual({ emoji: null, emojiUp: false, flips: false });
  });

  it("emoji first: a node without an emoji of its own shows its type's symbol by default", () => {
    expect(nodeEmojiFace({ type: "Idea" }, true, {})).toEqual({ emoji: null, emojiUp: false, flips: false });
    expect(nodeEmojiFace({ type: "Solution" }, true, {})).toEqual({ emoji: null, emojiUp: false, flips: false });
  });

  it("keeps a picture icon instead of the type's emoji", () => {
    expect(nodeEmojiFace({ type: "Problem", iconImage: "/api/images/x" }, true, {}).emoji).toBeNull();
  });

  it("a still emoji stays face up and never turns, either way", () => {
    for (const first of [true, false]) {
      expect(nodeEmojiFace({ type: "Solution", emoji: "🧭", emojiStill: true }, first, {})).toEqual({
        emoji: "🧭",
        emojiUp: true,
        flips: false,
      });
    }
  });
});
