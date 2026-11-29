import { describe, expect, it, vi } from "vitest";
import { addStructurePicture, addTemplatePicture } from "./structurePicture";
import type { NodeDoc } from "../types";

vi.mock("../api/nodes", () => ({ updateNode: vi.fn() }));

describe("addStructurePicture", () => {
  it("adds the kind's painting as the root's picture and picture card", async () => {
    const fetchFile = vi.fn(async () => new File(["x"], "goal-cake.webp", { type: "image/webp" }));
    const update = vi.fn(async (nodeId: string) => ({ nodeId }) as NodeDoc);
    const node = await addStructurePicture("n1", "goal", {
      random: () => 0.99,
      fetchFile,
      shrink: async () => "data:image/webp;base64,big",
      makeCard: async () => "data:image/jpeg;base64,card",
      update,
    });
    expect(fetchFile).toHaveBeenCalledWith("goalCake");
    expect(update).toHaveBeenCalledWith("n1", { images: ["data:image/webp;base64,big"], cardImage: "data:image/jpeg;base64,card" });
    expect(node).toEqual({ nodeId: "n1" });
  });

  it("leaves the node alone when the painting can't be fetched", async () => {
    const update = vi.fn();
    const node = await addStructurePicture("n1", "idea", {
      fetchFile: async () => {
        throw new Error("offline");
      },
      update,
    });
    expect(node).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });
});

describe("addTemplatePicture", () => {
  const paint = {
    random: () => 0,
    fetchFile: vi.fn(async () => new File(["x"], "p.webp", { type: "image/webp" })),
    shrink: async () => "big",
    makeCard: async () => "card",
  };

  it("makes a node a template grows from a picture card of the template's kind", async () => {
    const update = vi.fn(async (nodeId: string) => ({ nodeId }) as NodeDoc);
    const get = vi.fn(async (nodeId: string) => ({ nodeId, images: [] }) as unknown as NodeDoc);
    await addTemplatePicture({ nodeId: "n1" } as NodeDoc, "retry", { ...paint, update, get });
    expect(get).toHaveBeenCalledWith("n1");
    expect(paint.fetchFile).toHaveBeenCalledWith("heartMirror");
    expect(update).toHaveBeenCalledWith("n1", { images: ["big"], cardImage: "card" });
  });

  it("keeps a picture the node already has, even one the map's list left out", async () => {
    const update = vi.fn();
    expect(await addTemplatePicture({ nodeId: "n1", cardImage: "mine" } as NodeDoc, "problem", { ...paint, update })).toBeNull();
    const get = vi.fn(async () => ({ nodeId: "n1", images: ["mine"] }) as unknown as NodeDoc);
    expect(await addTemplatePicture({ nodeId: "n1" } as NodeDoc, "problem", { ...paint, update, get })).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });
});
