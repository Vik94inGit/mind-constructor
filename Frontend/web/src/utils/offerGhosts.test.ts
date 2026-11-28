import { beforeEach, describe, expect, it } from "vitest";
import { ghostsUp, loadOfferGhosts, saveOfferGhosts, toggleGhostsFor } from "./offerGhosts";

describe("offerGhosts", () => {
  beforeEach(() => localStorage.clear());

  it("is on until turned off, and remembers the choice", () => {
    expect(loadOfferGhosts()).toBe(true);
    saveOfferGhosts(false);
    expect(loadOfferGhosts()).toBe(false);
    saveOfferGhosts(true);
    expect(loadOfferGhosts()).toBe(true);
  });

  it("offered: the ring is up round every node but the one whose ghosts were hidden", () => {
    expect(ghostsUp(true, "a", null)).toBe(true);
    expect(ghostsUp(true, "a", "a")).toBe(false);
    expect(ghostsUp(true, "b", "a")).toBe(true);
    expect(ghostsUp(true, null, null)).toBe(false);
  });

  it("not offered: the ring is up only round the node that asked for it", () => {
    expect(ghostsUp(false, "a", null)).toBe(false);
    expect(ghostsUp(false, "a", "a")).toBe(true);
    expect(ghostsUp(false, "b", "a")).toBe(false);
  });

  it("toggleGhostsFor gives what puts the ring up or down either way", () => {
    for (const offer of [true, false]) {
      for (const up of [true, false]) {
        expect(ghostsUp(offer, "a", toggleGhostsFor(offer, "a", up))).toBe(up);
      }
    }
  });
});
