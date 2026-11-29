import { describe, beforeEach, it, expect, vi } from "vitest";
import {
  createMapDao,
  getMapByIdDao,
  setMemberColorMutationDao,
  getMapsDao,
  updateMapDao,
  inviteUserToMapDao,
  searchNodesDao,
} from "../src/dao/mapsDao.js";
import {
  createMapAbl,
  updateMapAbl,
  inviteUserToMapAbl,
  setMapColorAbl,
  getMapsAbl,
  searchNodesAbl,
  snippetAround,
  ColorTakenError,
  NotInviterError,
  InviteeNotFoundError,
  AlreadyMemberError,
} from "../src/abl/mapAbl.js";
import { createNodeAbl } from "../src/abl/nodeAbl.js";
import { findUserByIdDao } from "../src/dao/userDao.js";
import { hasNodesFromAreaDao } from "../src/dao/nodeDao.js";
import { ValidationError } from "../src/abl/errors.js";
import { createImageDao, deleteMapBackgroundImagesExceptDao } from "../src/dao/imageDao.js";

vi.mock("../src/dao/mapsDao.js", () => ({
  createMapDao: vi.fn(),
  getMapByIdDao: vi.fn(),
  setMemberColorMutationDao: vi.fn(),
  getMapsDao: vi.fn(),
  updateMapDao: vi.fn(),
  inviteUserToMapDao: vi.fn(),
  searchNodesDao: vi.fn(),
}));

// createMapAbl seeds a template's nodes through the real createNodeAbl (see
// mapAbl.ts's seedTemplateNodes) rather than a DAO directly — mocked here as
// its own module so template tests can assert on calls to it without also
// standing up createNodeAbl's own membership/parent-resolution DAOs.
vi.mock("../src/dao/userDao.js", () => ({
  findUserByIdDao: vi.fn(),
}));

vi.mock("../src/abl/nodeAbl.js", () => ({
  createNodeAbl: vi.fn(),
}));

vi.mock("../src/dao/nodeDao.js", () => ({
  hasNodesFromAreaDao: vi.fn(),
}));

vi.mock("../src/dao/imageDao.js", () => ({
  createImageDao: vi.fn(),
  deleteMapBackgroundImagesExceptDao: vi.fn(),
}));

describe("mapAbl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("createMapAbl", () => {
    it("rejects a missing name", async () => {
      await expect(
        createMapAbl({ ownerColor: "#4f46e5" }, "user1"),
      ).rejects.toThrow(ValidationError);
      expect(createMapDao).not.toHaveBeenCalled();
    });

    it("rejects a missing or invalid ownerColor", async () => {
      await expect(
        createMapAbl({ name: "Test", ownerColor: "not-a-color" }, "user1"),
      ).rejects.toThrow(ValidationError);
      expect(createMapDao).not.toHaveBeenCalled();
    });

    it("creates the map once input is valid", async () => {
      vi.mocked(createMapDao).mockResolvedValue({ mapId: "abc123" } as never);

      const result = await createMapAbl(
        { name: "Test Map", ownerColor: "#4f46e5" },
        "user1",
      );

      expect(createMapDao).toHaveBeenCalledWith({
        name: "Test Map",
        ownerColor: "#4f46e5",
        ownerId: "user1",
      });
      expect(result).toEqual({ mapId: "abc123" });
    });

    it("stores a map kind, and rejects one that is not a kind", async () => {
      vi.mocked(createMapDao).mockResolvedValue({ mapId: "abc123" } as never);

      await createMapAbl({ name: "Test Map", ownerColor: "#4f46e5", kind: "decision" }, "user1");
      expect(createMapDao).toHaveBeenCalledWith(expect.objectContaining({ kind: "decision" }));

      await expect(
        createMapAbl({ name: "Test Map", ownerColor: "#4f46e5", kind: "party" }, "user1"),
      ).rejects.toThrow(ValidationError);
    });

    it("rejects an unknown template", async () => {
      await expect(
        createMapAbl(
          { name: "Test Map", ownerColor: "#4f46e5", template: "not-a-real-template" },
          "user1",
        ),
      ).rejects.toThrow(ValidationError);
      expect(createMapDao).not.toHaveBeenCalled();
    });

    it("seeds no nodes for template: 'blank'", async () => {
      vi.mocked(createMapDao).mockResolvedValue({ mapId: "abc123" } as never);

      await createMapAbl({ name: "Test Map", ownerColor: "#4f46e5", template: "blank" }, "user1");

      expect(createNodeAbl).not.toHaveBeenCalled();
    });

    it("seeds no nodes when template is omitted, same as 'blank'", async () => {
      vi.mocked(createMapDao).mockResolvedValue({ mapId: "abc123" } as never);

      await createMapAbl({ name: "Test Map", ownerColor: "#4f46e5" }, "user1");

      expect(createNodeAbl).not.toHaveBeenCalled();
    });

    it("seeds a single root Problem node for 'single-problem'", async () => {
      vi.mocked(createMapDao).mockResolvedValue({ mapId: "abc123" } as never);
      vi.mocked(createNodeAbl).mockResolvedValue({ nodeId: "root1" } as never);

      await createMapAbl(
        { name: "Test Map", ownerColor: "#4f46e5", template: "single-problem" },
        "user1",
      );

      expect(createNodeAbl).toHaveBeenCalledTimes(1);
      expect(createNodeAbl).toHaveBeenCalledWith(
        { text: "Problem", type: "Problem", parentId: null },
        "abc123",
        "user1",
      );
    });

    it("seeds a root Problem with two Option children for 'decision-tree', children parented off the real created root", async () => {
      vi.mocked(createMapDao).mockResolvedValue({ mapId: "abc123" } as never);
      vi.mocked(createNodeAbl).mockResolvedValueOnce({ nodeId: "root1" } as never);
      vi.mocked(createNodeAbl).mockResolvedValue({ nodeId: "childN" } as never);

      await createMapAbl(
        { name: "Test Map", ownerColor: "#4f46e5", template: "decision-tree" },
        "user1",
      );

      expect(createNodeAbl).toHaveBeenCalledTimes(3);
      expect(createNodeAbl).toHaveBeenNthCalledWith(
        1,
        { text: "Problem", type: "Problem", parentId: null },
        "abc123",
        "user1",
      );
      expect(createNodeAbl).toHaveBeenNthCalledWith(
        2,
        { text: "Option A", type: "Option", parentId: "root1" },
        "abc123",
        "user1",
      );
      expect(createNodeAbl).toHaveBeenNthCalledWith(
        3,
        { text: "Option B", type: "Option", parentId: "root1" },
        "abc123",
        "user1",
      );
    });

    it("seeds a Solution child and a Problematic option child for 'pro-con'", async () => {
      vi.mocked(createMapDao).mockResolvedValue({ mapId: "abc123" } as never);
      vi.mocked(createNodeAbl).mockResolvedValueOnce({ nodeId: "root1" } as never);
      vi.mocked(createNodeAbl).mockResolvedValue({ nodeId: "childN" } as never);

      await createMapAbl({ name: "Test Map", ownerColor: "#4f46e5", template: "pro-con" }, "user1");

      expect(createNodeAbl).toHaveBeenCalledTimes(3);
      expect(createNodeAbl).toHaveBeenNthCalledWith(
        2,
        { text: "Solution", type: "Solution", parentId: "root1" },
        "abc123",
        "user1",
      );
      expect(createNodeAbl).toHaveBeenNthCalledWith(
        3,
        { text: "Problematic option", type: "Problematic option", parentId: "root1" },
        "abc123",
        "user1",
      );
    });
  });

  describe("setMapColorAbl", () => {
    it("rejects an invalid color before touching the database", async () => {
      await expect(
        setMapColorAbl("pub123", "user1", { color: "nope" }),
      ).rejects.toThrow(ValidationError);
      expect(getMapByIdDao).not.toHaveBeenCalled();
    });

    it("returns null when the map doesn't exist or the user isn't a member", async () => {
      vi.mocked(getMapByIdDao).mockResolvedValue(null as never);

      const result = await setMapColorAbl("pub123", "user1", { color: "#4f46e5" });

      expect(result).toBeNull();
      expect(setMemberColorMutationDao).not.toHaveBeenCalled();
    });

    it("rejects a color already taken by another member", async () => {
      vi.mocked(getMapByIdDao).mockResolvedValue({
        _id: "m1",
        memberColors: [{ userId: "user2", color: "#4f46e5" }],
      } as never);

      await expect(
        setMapColorAbl("pub123", "user1", { color: "#4F46E5" }),
      ).rejects.toThrow(ColorTakenError);
      expect(setMemberColorMutationDao).not.toHaveBeenCalled();
    });

    it("allows reusing your own current color", async () => {
      vi.mocked(getMapByIdDao).mockResolvedValue({
        _id: "m1",
        memberColors: [{ userId: "user1", color: "#4f46e5" }],
      } as never);
      vi.mocked(setMemberColorMutationDao).mockResolvedValue({ _id: "m1" } as never);

      await setMapColorAbl("pub123", "user1", { color: "#4f46e5" });

      expect(setMemberColorMutationDao).toHaveBeenCalledWith("m1", "user1", "#4f46e5");
    });
  });

  describe("updateMapAbl", () => {
    it("rejects an empty update body", async () => {
      await expect(updateMapAbl("pub123", "user1", {})).rejects.toThrow(ValidationError);
      expect(updateMapDao).not.toHaveBeenCalled();
    });

    it("rejects an invalid color", async () => {
      await expect(
        updateMapAbl("pub123", "user1", { color: "not-a-color" }),
      ).rejects.toThrow(ValidationError);
      expect(updateMapDao).not.toHaveBeenCalled();
    });

    it("rejects an empty name", async () => {
      await expect(updateMapAbl("pub123", "user1", { name: "" })).rejects.toThrow(ValidationError);
      expect(updateMapDao).not.toHaveBeenCalled();
    });

    it("passes a valid partial update straight through", async () => {
      vi.mocked(updateMapDao).mockResolvedValue({ mapId: "pub123", name: "Renamed" } as never);

      const result = await updateMapAbl("pub123", "user1", { name: "Renamed" });

      expect(updateMapDao).toHaveBeenCalledWith("pub123", "user1", { name: "Renamed" });
      expect(result).toEqual({ mapId: "pub123", name: "Renamed" });
    });

    it("extends a map up to five areas and gives an area back only when it is empty", async () => {
      vi.mocked(updateMapDao).mockResolvedValue({ mapId: "pub123" } as never);
      vi.mocked(getMapByIdDao).mockResolvedValue({ _id: "m1", areaCount: 3 } as never);

      await updateMapAbl("pub123", "user1", { areaCount: 4 });
      expect(updateMapDao).toHaveBeenCalledWith("pub123", "user1", { areaCount: 4 });
      await expect(updateMapAbl("pub123", "user1", { areaCount: 6 })).rejects.toThrow(ValidationError);
      await expect(updateMapAbl("pub123", "user1", { areaCount: 0 })).rejects.toThrow(ValidationError);

      vi.mocked(hasNodesFromAreaDao).mockResolvedValue(true);
      await expect(updateMapAbl("pub123", "user1", { areaCount: 2 })).rejects.toThrow("only an empty area");
      expect(hasNodesFromAreaDao).toHaveBeenCalledWith("m1", 2);
      vi.mocked(hasNodesFromAreaDao).mockResolvedValue(false);
      await updateMapAbl("pub123", "user1", { areaCount: 2 });
      expect(updateMapDao).toHaveBeenLastCalledWith("pub123", "user1", { areaCount: 2 });
    });

    it("saves a slide order, [] to go back to the automatic one, and refuses a bad one", async () => {
      vi.mocked(updateMapDao).mockResolvedValue({ mapId: "pub123" } as never);

      await updateMapAbl("pub123", "user1", { slideOrder: ["n2", "n1"] });
      expect(updateMapDao).toHaveBeenCalledWith("pub123", "user1", { slideOrder: ["n2", "n1"] });

      await updateMapAbl("pub123", "user1", { slideOrder: [] });
      expect(updateMapDao).toHaveBeenCalledWith("pub123", "user1", { slideOrder: [] });

      await expect(updateMapAbl("pub123", "user1", { slideOrder: [""] })).rejects.toThrow(ValidationError);
      await expect(updateMapAbl("pub123", "user1", { slideOrder: "n1" })).rejects.toThrow(ValidationError);
    });

    it("stores the slides the owner hid from the presentation", async () => {
      vi.mocked(updateMapDao).mockResolvedValue({ mapId: "pub123" } as never);
      await updateMapAbl("pub123", "user1", { slideHidden: ["n3"] });
      expect(updateMapDao).toHaveBeenCalledWith("pub123", "user1", { slideHidden: ["n3"] });
      await expect(updateMapAbl("pub123", "user1", { slideHidden: [""] })).rejects.toThrow(ValidationError);
    });

    it("accepts a known background, and null to go back to the default", async () => {
      vi.mocked(updateMapDao).mockResolvedValue({ mapId: "pub123" } as never);

      await updateMapAbl("pub123", "user1", { background: "lined" });
      expect(updateMapDao).toHaveBeenCalledWith("pub123", "user1", { background: "lined" });

      await updateMapAbl("pub123", "user1", { background: null });
      expect(updateMapDao).toHaveBeenCalledWith("pub123", "user1", { background: null });
    });

    it("accepts a soft background colour from the zone palette, null to clear it, and nothing else", async () => {
      vi.mocked(updateMapDao).mockResolvedValue({ mapId: "pub123" } as never);

      await updateMapAbl("pub123", "user1", { backgroundColor: "sage" });
      expect(updateMapDao).toHaveBeenCalledWith("pub123", "user1", { backgroundColor: "sage" });
      await updateMapAbl("pub123", "user1", { backgroundColor: null });
      expect(updateMapDao).toHaveBeenLastCalledWith("pub123", "user1", { backgroundColor: null });

      await expect(updateMapAbl("pub123", "user1", { backgroundColor: "#ff0000" })).rejects.toThrow(ValidationError);
    });

    it("accepts a picture shade from -100 (darker) to 100 (lighter), whole numbers only", async () => {
      vi.mocked(updateMapDao).mockResolvedValue({ mapId: "pub123" } as never);

      await updateMapAbl("pub123", "user1", { backgroundShade: -40 });
      expect(updateMapDao).toHaveBeenLastCalledWith("pub123", "user1", { backgroundShade: -40 });

      await expect(updateMapAbl("pub123", "user1", { backgroundShade: 101 })).rejects.toThrow(ValidationError);
      await expect(updateMapAbl("pub123", "user1", { backgroundShade: 2.5 })).rejects.toThrow(ValidationError);
    });

    it("stores an uploaded background picture for the owner and drops the one it replaces", async () => {
      vi.mocked(getMapByIdDao).mockResolvedValue({ _id: "m1", ownerId: "user1", backgroundImage: "/api/images/oldPicture1" } as never);
      vi.mocked(createImageDao).mockResolvedValue("/api/images/newPicture1");
      vi.mocked(updateMapDao).mockResolvedValue({ mapId: "pub123" } as never);

      await updateMapAbl("pub123", "user1", { backgroundImage: "data:image/jpeg;base64,AAAA" });
      expect(createImageDao).toHaveBeenCalledWith(expect.objectContaining({ mapId: "m1", nodeId: null, userId: "user1", mime: "image/jpeg" }));
      expect(updateMapDao).toHaveBeenCalledWith("pub123", "user1", { backgroundImage: "/api/images/newPicture1" });
      expect(deleteMapBackgroundImagesExceptDao).toHaveBeenCalledWith("m1", "newPicture1");
    });

    it("removes the background picture with an empty string", async () => {
      vi.mocked(getMapByIdDao).mockResolvedValue({ _id: "m1", ownerId: "user1", backgroundImage: "/api/images/oldPicture1" } as never);
      vi.mocked(updateMapDao).mockResolvedValue({ mapId: "pub123" } as never);

      await updateMapAbl("pub123", "user1", { backgroundImage: "" });
      expect(createImageDao).not.toHaveBeenCalled();
      expect(deleteMapBackgroundImagesExceptDao).toHaveBeenCalledWith("m1", null);
    });

    it("stores nothing for a member who isn't the owner, and refuses another map's picture", async () => {
      vi.mocked(getMapByIdDao).mockResolvedValue({ _id: "m1", ownerId: "owner", backgroundImage: "" } as never);
      expect(await updateMapAbl("pub123", "user1", { backgroundImage: "data:image/png;base64,AAAA" })).toBeNull();
      expect(createImageDao).not.toHaveBeenCalled();

      vi.mocked(getMapByIdDao).mockResolvedValue({ _id: "m1", ownerId: "user1", backgroundImage: "" } as never);
      await expect(updateMapAbl("pub123", "user1", { backgroundImage: "/api/images/someoneElses" })).rejects.toThrow(ValidationError);
      await expect(updateMapAbl("pub123", "user1", { backgroundImage: "https://example.com/x.png" })).rejects.toThrow(ValidationError);
    });

    it("rejects an unknown background", async () => {
      await expect(updateMapAbl("pub123", "user1", { background: "stars" })).rejects.toThrow(ValidationError);
      expect(updateMapDao).not.toHaveBeenCalled();
    });
  });

  describe("inviteUserToMapAbl", () => {
    it("rejects a missing userIdToInvite", async () => {
      await expect(inviteUserToMapAbl("pub123", {}, "user1")).rejects.toThrow(ValidationError);
      expect(inviteUserToMapDao).not.toHaveBeenCalled();
    });

    it("rejects a malformed userIdToInvite", async () => {
      await expect(
        inviteUserToMapAbl("pub123", { userIdToInvite: "not-an-id" }, "user1"),
      ).rejects.toThrow(ValidationError);
      expect(inviteUserToMapDao).not.toHaveBeenCalled();
    });

    const validId = "507f1f77bcf86cd799439011";
    const ownMap = { ownerId: "user1", members: ["user1"] };

    it("invites with a well-formed user id", async () => {
      vi.mocked(getMapByIdDao).mockResolvedValue(ownMap as never);
      vi.mocked(findUserByIdDao).mockResolvedValue({ username: "bob" } as never);
      vi.mocked(inviteUserToMapDao).mockResolvedValue({ mapId: "pub123" } as never);

      const result = await inviteUserToMapAbl("pub123", { userIdToInvite: validId }, "user1");

      expect(inviteUserToMapDao).toHaveBeenCalledWith("pub123", validId, "user1");
      expect(result).toEqual({ map: { mapId: "pub123" }, invitee: { _id: validId, username: "bob" } });
    });

    it("returns null for a map you're not on", async () => {
      vi.mocked(getMapByIdDao).mockResolvedValue(null as never);
      expect(await inviteUserToMapAbl("pub123", { userIdToInvite: validId }, "user1")).toBeNull();
    });

    it("refuses a member who isn't the owner", async () => {
      vi.mocked(getMapByIdDao).mockResolvedValue({ ownerId: "owner", members: ["owner", "user1"] } as never);
      await expect(inviteUserToMapAbl("pub123", { userIdToInvite: validId }, "user1")).rejects.toThrow(
        NotInviterError,
      );
    });

    it("refuses someone already on the map", async () => {
      vi.mocked(getMapByIdDao).mockResolvedValue({ ownerId: "user1", members: ["user1", validId] } as never);
      await expect(inviteUserToMapAbl("pub123", { userIdToInvite: validId }, "user1")).rejects.toThrow(
        AlreadyMemberError,
      );
    });

    it("refuses an unknown or blocked user", async () => {
      vi.mocked(getMapByIdDao).mockResolvedValue(ownMap as never);
      vi.mocked(findUserByIdDao).mockResolvedValue({ isBlocked: true } as never);
      await expect(inviteUserToMapAbl("pub123", { userIdToInvite: validId }, "user1")).rejects.toThrow(
        InviteeNotFoundError,
      );
      expect(inviteUserToMapDao).not.toHaveBeenCalled();
    });
  });

  describe("getMapsAbl", () => {
    it("falls back to 'all' for an invalid filter instead of erroring", async () => {
      vi.mocked(getMapsDao).mockResolvedValue([] as never);

      await getMapsAbl("user1", "not-a-real-filter");

      expect(getMapsDao).toHaveBeenCalledWith("user1", "all");
    });

    it("passes through a valid filter", async () => {
      vi.mocked(getMapsDao).mockResolvedValue([] as never);

      await getMapsAbl("user1", "owned");

      expect(getMapsDao).toHaveBeenCalledWith("user1", "owned");
    });
  });
});

describe("searchNodesAbl", () => {
  it("refuses a query shorter than two characters", async () => {
    await expect(searchNodesAbl("user1", { q: " a " })).rejects.toThrow(ValidationError);
    expect(searchNodesDao).not.toHaveBeenCalled();
  });

  it("matches the words literally, case-insensitively, and sends back a snippet instead of the text", async () => {
    vi.mocked(searchNodesDao).mockResolvedValue([
      { nodeId: "n1", mapId: "m1", mapName: "Work", type: "Option", title: "", text: "Call the (new) client", prompt: "", zoneName: "", updatedAt: undefined },
      { nodeId: "n2", mapId: "m1", mapName: "Work", type: "Option", title: "", text: "", prompt: "Who is the (new) owner?", zoneName: "", updatedAt: undefined },
    ] as never);
    const results = await searchNodesAbl("user1", { q: "(NEW)" });
    const pattern = vi.mocked(searchNodesDao).mock.calls[0][1];
    expect(pattern.test("a (new) one")).toBe(true);
    expect(pattern.test("a new one")).toBe(false);
    expect(results[0]).toMatchObject({ nodeId: "n1", mapName: "Work", snippet: "Call the (new) client" });
    expect(results[0]).not.toHaveProperty("text");
    expect(results[1].snippet).toBe("Who is the (new) owner?");
  });

  it("cuts a long text around the match", () => {
    const text = `${"a".repeat(100)} needle ${"b".repeat(100)}`;
    const snippet = snippetAround(text, "needle");
    expect(snippet.startsWith("…")).toBe(true);
    expect(snippet.endsWith("…")).toBe(true);
    expect(snippet).toContain("needle");
  });
});
