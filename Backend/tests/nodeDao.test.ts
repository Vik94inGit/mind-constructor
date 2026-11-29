import { describe, beforeEach, it, expect, vi } from "vitest";
import { Node } from "../src/models/Node.js";
import { Edge } from "../src/models/Edge.js";
import { deleteNodeDao, findNodeDao, incrementBlockedDamageDao, setLockedNodesDao } from "../src/dao/nodeDao.js";
import { deleteImagesByNodesDao } from "../src/dao/imageDao.js";
import { findMemberMapByInternalIdDao } from "../src/dao/mapsDao.js";
import { getHiddenNodesDao } from "../src/dao/visibilityDao.js";

vi.mock("../src/dao/mapsDao.js", () => ({ findMemberMapByInternalIdDao: vi.fn() }));
vi.mock("../src/dao/visibilityDao.js", () => ({ getHiddenNodesDao: vi.fn() }));

vi.mock("../src/models/Node.js", () => ({
  Node: {
    findOne: vi.fn(),
    findOneAndDelete: vi.fn(),
    // The cascade's lookup of the weapon/protection nodes going with it.
    find: vi.fn(() => ({ lean: vi.fn().mockResolvedValue([{ _id: "w1" }]) })),
    findById: vi.fn(),
    findByIdAndUpdate: vi.fn(),
    updateMany: vi.fn().mockResolvedValue(undefined),
    deleteMany: vi.fn().mockResolvedValue(undefined),
  },
}));
vi.mock("../src/dao/imageDao.js", () => ({
  deleteImagesByNodesDao: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../src/models/Edge.js", () => ({
  Edge: { deleteMany: vi.fn().mockResolvedValue(undefined) },
}));

// findByIdAndUpdate(...).populate(...) — a real Mongoose Query stays
// chainable across populate() and is itself thenable, same pattern
// attackDao.test.ts's own applyDamageDao test already uses.
function populatedQuery(result: unknown) {
  return { populate: vi.fn().mockResolvedValue(result) } as never;
}

// deleteNodeDao populates node.mapId (instance-level .populate(), not a
// query-level one) after its own cascade queries finish — the plain object
// findOneAndDelete resolves to in these tests needs that same method, same
// as a real Mongoose document would have.
function deletedNode(fields: Record<string, unknown>) {
  const node: any = { ...fields };
  node.populate = vi.fn().mockResolvedValue(node);
  return node;
}

describe("nodeDao", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("deleteNodeDao", () => {
    it("returns null when the node doesn't exist or isn't owned by the caller", async () => {
      vi.mocked(Node.findOneAndDelete).mockResolvedValue(null as never);

      const result = await deleteNodeDao("node1", "user1");

      expect(result).toBeNull();
      expect(Node.findById).not.toHaveBeenCalled();
    });

    it("skips the damage-release step for a plain (non-protection) node", async () => {
      vi.mocked(Node.findOneAndDelete).mockResolvedValue(deletedNode({
        _id: "n1", mapId: "map1", isProtection: false, protectsNodeId: null, blockedDamage: 0,
      }));

      const result = await deleteNodeDao("node1", "user1");

      expect(Node.findById).not.toHaveBeenCalled();
      expect(result).toEqual({ node: expect.objectContaining({ _id: "n1" }), damagedProtectedNode: null });
      // The usual cascade still runs regardless, scoped to the node's own map.
      expect(Edge.deleteMany).toHaveBeenCalled();
      // Its pictures go too, along with those of the weapon nodes aimed at it.
      expect(deleteImagesByNodesDao).toHaveBeenCalledWith(["n1", "w1"]);
      expect(Node.updateMany).toHaveBeenCalledWith(
        { mapId: "map1", parentId: "n1" },
        { $set: { parentId: null } },
      );
      // A deleted container unpacks its members, looked for in its own map only.
      expect(Node.updateMany).toHaveBeenCalledWith(
        { mapId: "map1", packedIntoNodeId: "n1" },
        { $set: { packedIntoNodeId: null } },
      );
    });

    it("skips the damage-release step for a protection node with nothing banked", async () => {
      vi.mocked(Node.findOneAndDelete).mockResolvedValue(deletedNode({
        _id: "shield1", mapId: "map1", isProtection: true, protectsNodeId: "target1", blockedDamage: 0,
      }));

      const result = await deleteNodeDao("shield1", "owner1");

      expect(Node.findById).not.toHaveBeenCalled();
      expect(result!.damagedProtectedNode).toBeNull();
    });

    it("releases the protector's whole banked blockedDamage onto the node it defended", async () => {
      vi.mocked(Node.findOneAndDelete).mockResolvedValue(deletedNode({
        _id: "shield1", mapId: "map1", isProtection: true, protectsNodeId: "target1", blockedDamage: 35,
      }));
      vi.mocked(Node.findById).mockResolvedValue({ _id: "target1", health: 60 } as never);
      const damagedNode = { _id: "target1", health: 25, defeated: false };
      vi.mocked(Node.findByIdAndUpdate).mockReturnValue(populatedQuery(damagedNode));

      const result = await deleteNodeDao("shield1", "owner1");

      expect(Node.findById).toHaveBeenCalledWith("target1");
      expect(Node.findByIdAndUpdate).toHaveBeenCalledWith(
        "target1",
        { $set: { health: 25, defeated: false } },
        { new: true },
      );
      expect(result!.damagedProtectedNode).toEqual(damagedNode);
    });

    it("floors the release at 0 health and marks the target defeated", async () => {
      vi.mocked(Node.findOneAndDelete).mockResolvedValue(deletedNode({
        _id: "shield1", mapId: "map1", isProtection: true, protectsNodeId: "target1", blockedDamage: 999,
      }));
      vi.mocked(Node.findById).mockResolvedValue({ _id: "target1", health: 40 } as never);
      vi.mocked(Node.findByIdAndUpdate).mockReturnValue(populatedQuery({ _id: "target1", health: 0, defeated: true }));

      await deleteNodeDao("shield1", "owner1");

      expect(Node.findByIdAndUpdate).toHaveBeenCalledWith(
        "target1",
        { $set: { health: 0, defeated: true } },
        { new: true },
      );
    });

    it("skips the release when the protected node was itself already deleted", async () => {
      vi.mocked(Node.findOneAndDelete).mockResolvedValue(deletedNode({
        _id: "shield1", mapId: "map1", isProtection: true, protectsNodeId: "target1", blockedDamage: 20,
      }));
      vi.mocked(Node.findById).mockResolvedValue(null as never);

      const result = await deleteNodeDao("shield1", "owner1");

      expect(Node.findByIdAndUpdate).not.toHaveBeenCalled();
      expect(result!.damagedProtectedNode).toBeNull();
    });
  });

  describe("incrementBlockedDamageDao", () => {
    it("increments the protector's own blockedDamage by the given amount", async () => {
      const updated = { _id: "shield1", blockedDamage: 60 };
      vi.mocked(Node.findByIdAndUpdate).mockReturnValue(populatedQuery(updated));

      const result = await incrementBlockedDamageDao("shield1", 25);

      expect(Node.findByIdAndUpdate).toHaveBeenCalledWith(
        "shield1",
        { $inc: { blockedDamage: 25 } },
        { new: true },
      );
      expect(result).toEqual(updated);
    });
  });

  describe("findNodeDao", () => {
    it("refuses a caller who isn't a member of the node's map", async () => {
      vi.mocked(Node.findOne).mockResolvedValue({ _id: "n1", mapId: "m1" } as never);
      vi.mocked(findMemberMapByInternalIdDao).mockResolvedValue(null);

      expect(await findNodeDao("node1", "stranger")).toBeNull();
      expect(findMemberMapByInternalIdDao).toHaveBeenCalledWith("m1", "stranger");
    });

    it("gives the owner the node without looking at hidden branches", async () => {
      const node = { _id: "n1", mapId: "m1" };
      vi.mocked(Node.findOne).mockResolvedValue(node as never);
      vi.mocked(findMemberMapByInternalIdDao).mockResolvedValue({ _id: "m1", ownerId: "owner1" } as never);

      expect(await findNodeDao("node1", "owner1")).toBe(node);
      expect(getHiddenNodesDao).not.toHaveBeenCalled();
    });

    it("hides a node in a hidden branch from an invited member", async () => {
      vi.mocked(Node.findOne).mockResolvedValue({ _id: "n1", mapId: "m1" } as never);
      vi.mocked(findMemberMapByInternalIdDao).mockResolvedValue({ _id: "m1", ownerId: "owner1" } as never);
      vi.mocked(getHiddenNodesDao).mockResolvedValue({ ids: new Set(["n1"]), publicIds: new Set(["node1"]) });

      expect(await findNodeDao("node1", "member1")).toBeNull();
    });
  });

  describe("setLockedNodesDao", () => {
    it("locks the given nodes and unlocks the rest of the map", async () => {
      await setLockedNodesDao("m1", ["a", "b"]);

      expect(Node.updateMany).toHaveBeenCalledWith({ mapId: "m1", nodeId: { $in: ["a", "b"] } }, { $set: { locked: true } });
      expect(Node.updateMany).toHaveBeenCalledWith({ mapId: "m1", nodeId: { $nin: ["a", "b"] } }, { $set: { locked: false } });
    });
  });
});
