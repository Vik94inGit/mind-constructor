import { NodeRevision } from "../models/NodeRevision.js";
import type mongoose from "mongoose";
import { Map, type MAP_KINDS } from "../models/Map.js";
import { Node, NODE_TYPES, type NodeType } from "../models/Node.js";
import { Edge } from "../models/Edge.js";
import { Line } from "../models/Line.js";
import { Attack } from "../models/Attack.js";
import { User } from "../models/User.js";
import { nanoid } from "nanoid";
import { getHiddenNodesDao } from "./visibilityDao.js";
import { removeMapFromAllFoldersDao } from "./folderDao.js";
import { removeMapViewStatesDao } from "./userStateDao.js";
import { deleteImagesByMapDao } from "./imageDao.js";
import { NODE_REF_FIELDS, NODE_REF_SELECT } from "./nodeRefs.js";

export const findMapByPublicIdDao = async (publicMapId: string) => {
  return await Map.findOne({ mapId: publicMapId });
};

export const getMapsDao = async (
  currentUserId: string,
  filterType: "all" | "owned" | "shared" = "all",
) => {
  const query =
    filterType === "owned"
      ? { ownerId: currentUserId }
      : filterType === "shared"
        ? { members: currentUserId, ownerId: { $ne: currentUserId } }
        : { members: currentUserId };
  // .lean() — this list is only ever serialized to JSON for the dashboard,
  // never mutated/saved back. A leaned result skips the schema's own toJSON
  // transform (which normally strips _id/__v), so those are stripped by
  // hand below instead, matching what toJSON() would have done.
  const maps = await Map.find(query).lean();
  if (maps.length === 0) return [];
  // A dashboard card only ever needs enough to render itself
  // (name/color/ownerId) plus how many members there are — memberColors/
  // pendingInvites/selectedCircle are left out: nothing in the frontend's own
  // list view reads any of them (a map's full detail, real member ids
  // included, is only ever fetched once you're actually on that map, or
  // opening Invite — see getMapByIdDao/InviteMemberModal's own on-demand
  // fetch). `members` itself is dropped the same way here, replaced by its
  // own length — never sent as the raw id array on this list endpoint.
  //
  // What a card *does* show — who owns the map, who the members are (just
  // their usernames), and how many nodes it has — comes back in this same
  // response instead of the dashboard asking for it afterwards: the owner and
  // member buttons and the node count then open/appear the instant the list
  // does, rather than after a follow-up request per map. Two extra queries
  // for the whole list, not per card.
  const userIds = new Set<string>();
  for (const m of maps as any[]) {
    userIds.add(String(m.ownerId));
    for (const id of m.members ?? []) userIds.add(String(id));
  }
  const [users, nodeCounts] = await Promise.all([
    User.find({ _id: { $in: Array.from(userIds) } })
      .select("username")
      .lean<{ _id: unknown; username: string }[]>(),
    Node.aggregate<{ _id: unknown; count: number }>([
      { $match: { mapId: { $in: maps.map((m) => m._id) } } },
      { $group: { _id: "$mapId", count: { $sum: 1 } } },
    ]),
  ]);
  const usernameById: Record<string, string> = {};
  for (const u of users) usernameById[String(u._id)] = u.username;
  const nodeCountByMap: Record<string, number> = {};
  for (const row of nodeCounts) nodeCountByMap[String(row._id)] = row.count;

  return maps.map((m) => {
    const { memberColors, pendingInvites, selectedCircle, members, _id, __v, ...rest } = m as any;
    const memberList: unknown[] = Array.isArray(members) ? members : [];
    return {
      ...rest,
      memberCount: memberList.length,
      memberNames: memberList.map((id) => usernameById[String(id)]).filter((n): n is string => !!n),
      ownerName: usernameById[String(rest.ownerId)] ?? null,
      nodeCount: nodeCountByMap[String(_id)] ?? 0,
    };
  });
};

export const getMapByIdDao = async (publicMapId: string, userId: string) => {
  // Single database lookup using public string mapId AND authorization check
  return await Map.findOne({ mapId: publicMapId, members: userId }).exec();
};

// Checks membership by the map's internal _id (use when you already have the
// Map document, e.g. from a Node's mapId field).
export const isMapMemberDao = async (mapInternalId: unknown, userId: string) => {
  const exists = await Map.exists({ _id: mapInternalId, members: userId });
  return !!exists;
};

// Fetches the full map by its internal _id — for callers that only ever see
// a Node's own mapId ref (e.g. attackAbl, which needs discussionMode) and
// so can't go through the public-id + membership lookup getMapByIdDao does.
export const getMapByInternalIdDao = async (mapInternalId: unknown) => {
  return await Map.findById(mapInternalId);
};

// The map by its internal _id, only if the caller is a member, with just
// enough to tell the owner apart — membership and ownership in one read
// (nodeDao.ts's findNodeDao).
export const findMemberMapByInternalIdDao = async (mapInternalId: unknown, userId: string) => {
  return await Map.findOne({ _id: mapInternalId, members: userId })
    .select("_id ownerId")
    .lean<{ _id: mongoose.Types.ObjectId; ownerId: { toString(): string } } | null>();
};

// A map the caller is a member of, by its public id, plus the internal ids
// of the nodes hidden from them (none for the owner) — what every read of a
// map's nodes starts with. null when the map is missing or not theirs.
const memberMapWithHiddenDao = async (publicMapId: string, userId: string) => {
  const map = await Map.findOne({ mapId: publicMapId, members: userId })
    .select("_id ownerId")
    .lean<{ _id: mongoose.Types.ObjectId; ownerId: { toString(): string } } | null>();
  if (!map) return null;
  const hiddenIds =
    map.ownerId.toString() === userId.toString() ? [] : [...(await getHiddenNodesDao(map._id)).ids];
  return { map, hiddenIds };
};

// Realtime broadcasts are addressed by the map's *public* id (Socket.IO
// rooms mirror the room a client actually joined, and a client only ever
// knows the public one) — mutations reached via a node/edge id only carry
// the map's internal ref, so this is how a controller gets from one to the
// other right before emitting.
export const findPublicMapIdDao = async (mapInternalId: unknown): Promise<string | null> => {
  const map = await Map.findById(mapInternalId, "mapId").lean<{ mapId: string } | null>();
  return map?.mapId ?? null;
};

// Batched counterpart of findPublicMapIdDao — resolves several internal map
// _ids to their public mapIds in one query instead of one round-trip each.
// Used by nodeController.ts's deleteManyNodes, which already has each
// deleted node's own (internal) mapId in hand and only needs to dedupe +
// resolve the unique ones actually touched by a given batch.
export const findPublicMapIdsDao = async (
  mapInternalIds: unknown[],
): Promise<Record<string, string>> => {
  const maps = await Map.find({ _id: { $in: mapInternalIds } }, "mapId").lean<
    { _id: { toString(): string }; mapId: string }[]
  >();
  const byInternalId: Record<string, string> = {};
  for (const m of maps) byInternalId[m._id.toString()] = m.mapId;
  return byInternalId;
};

export const getNodesByMapDao = async (publicMapId: string, userId: string) => {
  // Only members of the map may list its nodes; an invited member does not
  // get the branches the owner has hidden.
  const found = await memberMapWithHiddenDao(publicMapId, userId);
  if (!found) return null;
  const { map, hiddenIds } = found;

  // parentId/targetNodeId/protectsNodeId/packedIntoNodeId are all internal
  // ObjectId refs — populated with the same public-id projection Edge uses
  // for fromNodeId/toNodeId, so a caller never has to resolve Mongo's
  // internal ids itself. This list used to fall behind nodeDao.ts's own
  // NODE_POPULATE (the create/update/attack/protect/pack responses' shared
  // populate list) whenever a new ref field was added there — protectsNodeId
  // and packedIntoNodeId both came back missing from a fresh page load
  // (present on a freshly-created node's own response, since that goes
  // through NODE_POPULATE, but silently absent again the moment the page
  // reloaded and refetched through this query instead) — breaking
  // protection's shield rendering/positioning and packing's own hidden-node
  // filter for anyone who wasn't looking at a still-live tab. Both lists now
  // come from dao/nodeRefs.ts, so they can't fall out of step again.
  // .select("-text -images"): a node's own `text` (and its pictures, which
  // are far bigger still) are the fields this list deliberately leaves out — the frontend shows almost none of it up front
  // (captions are hidden by default, see NodeCard's showCaption), so sending
  // a whole map's worth of full node text on every initial load would mostly
  // go to waste. The client fetches the real text lazily, in
  // bulk, only for the nodes that actually need it right now — a circle's
  // own parent (always shown), a chosen cluster's members, or whatever
  // NodePanel/inline-edit/an export just opened — via getNodesTextDao
  // below. Populated refs (parentId/targetNodeId/…) keep their own small
  // "nodeId text type" projection as-is: those are reference labels for a
  // bounded few other nodes, not the whole map, so there's nothing to save
  // by stripping them too.
  // .lean() — this list is only ever serialized to JSON on every map load,
  // never mutated/saved back. A leaned result skips the schema's own toJSON
  // transform (which normally strips _id/__v on the node itself, and on any
  // populated Node-ref field, since those apply Node's own transform too
  // when serialized as nested documents) — replicated here via projection
  // instead: "-_id" on the node itself and on every populated Node ref.
  // userId (a User ref) is left as-is: User's own toJSON only strips __v,
  // not _id, so its populated shape here already matches that (select
  // "username" alone still includes _id by default, same as before).
  let query = Node.find({ mapId: map._id, _id: { $nin: hiddenIds } })
    .select("-text -images -_id -__v")
    .populate("userId", "username");
  for (const path of NODE_REF_FIELDS) query = query.populate(path, `-_id ${NODE_REF_SELECT}`);
  return await query.lean();
};

// Bulk, on-demand fetch of just the `text` field for a set of nodes on one
// map — what the frontend calls to backfill whatever getNodesByMapDao left
// out (see its own doc comment above) once it actually needs those nodes'
// real text. Same membership gate as getNodesByMapDao; ids outside this map
// (or belonging to a map the caller isn't a member of) are silently absent
// from the result rather than erroring — the caller only asked for text it
// can see, and anything else just isn't there.
export const getNodesTextDao = async (
  publicMapId: string,
  userId: string,
  nodeIds: string[],
): Promise<Record<string, string> | null> => {
  const found = await memberMapWithHiddenDao(publicMapId, userId);
  if (!found) return null;
  const { map, hiddenIds } = found;

  const rows = await Node.find(
    { mapId: map._id, nodeId: { $in: nodeIds }, _id: { $nin: hiddenIds } },
    "nodeId text",
  ).lean<{ nodeId: string; text: string }[]>();

  const byId: Record<string, string> = {};
  for (const row of rows) byId[row.nodeId] = row.text;
  return byId;
};

export const createMapDao = async (mapData: {
  name: string;
  ownerId: string;
  ownerColor: string; // the owner's personal color, required up front
  color?: string;
  members?: string[];
  discussionMode?: boolean;
  kind?: (typeof MAP_KINDS)[number];
}) => {
  const publicMapId = nanoid(10);
  return await Map.create({
    mapId: publicMapId,
    name: mapData.name,
    ownerId: mapData.ownerId,
    color: mapData.color,
    members: mapData.members ?? [mapData.ownerId],
    memberColors: [{ userId: mapData.ownerId, color: mapData.ownerColor }],
    discussionMode: mapData.discussionMode,
    kind: mapData.kind,
  });
};

// Pure mutation: remove this member's old memberColors entry (if any), add
// the new one. Whether the color is actually available is a business rule,
// not a query concern — decided in abl/mapAbl.ts before this ever runs.
export const setMemberColorMutationDao = async (
  mapInternalId: unknown,
  userId: string,
  color: string,
) => {
  await Map.updateOne({ _id: mapInternalId }, { $pull: { memberColors: { userId } } });
  await Map.updateOne({ _id: mapInternalId }, { $push: { memberColors: { userId, color } } });

  return await Map.findById(mapInternalId);
};

export const updateMapDao = async (
  publicMapId: string,
  userId: string,
  updates: {
    name?: string;
    color?: string;
    parentId?: string | null;
    members?: string[];
    discussionMode?: boolean;
    background?: string | null;
    backgroundColor?: string | null;
    backgroundImage?: string;
    backgroundShade?: number;
    slideOrder?: string[];
    slideHidden?: string[];
    areaCount?: number;
  },
) => {
  return await Map.findOneAndUpdate(
    { mapId: publicMapId, ownerId: userId },
    { $set: updates },
    { new: true, runValidators: true },
  );
};

export const inviteUserToMapDao = async (
  publicMapId: string,
  userIdToInvite: string,
  currentUserId: string,
) => {
  const map = await findMapByPublicIdDao(publicMapId);
  if (!map) return null;
  return await Map.findOneAndUpdate(
    {
      _id: map._id,
      ownerId: currentUserId,
    },
    {
      $addToSet: { members: userIdToInvite },
    },
    { new: true },
  ).populate("members", "username");
};

export const deleteMapDao = async (publicMapId: string, userId: string) => {
  // Only the owner may delete a map; null when it doesn't exist or isn't theirs.
  const map = await Map.findOne({ mapId: publicMapId, ownerId: userId });
  if (!map) return null;
  return await deleteMapCascadeDao(map);
};

// The admin page's delete: any map, whoever owns it. null if it doesn't exist.
export const adminDeleteMapDao = async (publicMapId: string) => {
  const map = await Map.findOne({ mapId: publicMapId });
  if (!map) return null;
  return await deleteMapCascadeDao(map);
};

// Everything scoped to the map's own id, then the map itself. Each delete
// matches by the map alone, not by another collection's rows, so they don't
// depend on one another and all go out at once; the map goes last, so a
// failure part-way still leaves it there to delete again.
const deleteMapCascadeDao = async (map: { _id: mongoose.Types.ObjectId; mapId: string }) => {
  await Promise.all([
    Edge.deleteMany({ mapId: map._id }),
    Line.deleteMany({ mapId: map._id }),
    Node.deleteMany({ mapId: map._id }),
    NodeRevision.deleteMany({ mapId: map._id }),
    Attack.deleteMany({ mapId: map._id }),
    deleteImagesByMapDao(map._id),
    removeMapFromAllFoldersDao(map.mapId),
    removeMapViewStatesDao(map.mapId),
  ]);
  return await Map.findByIdAndDelete(map._id);
};

export const listMapsByOwnerDao = async (ownerId: string) => {
  return await Map.find({ ownerId });
};

// Strips a user out of every map they're a member (but not owner) of —
// pulls both their `members` entry and their `memberColors` entry in one
// update. Used when an admin deletes a user account; maps they *own* are
// handled separately (deleted, not just membership-pulled).
export const removeUserFromMapsDao = async (userId: string) => {
  await Map.updateMany(
    { members: userId },
    { $pull: { members: userId, memberColors: { userId } } },
  );
};

// Pure mutation — pass null to clear the selection (deselect).
export const setSelectedCircleDao = async (
  mapInternalId: unknown,
  selectedCircle: {
    rootId: string;
    nodeIds: string[];
  } | null,
) => {
  return await Map.findByIdAndUpdate(
    mapInternalId,
    { $set: { selectedCircle } },
    { new: true },
  );
};

export const getMapSummaryDao = async (publicMapId: string, userId: string) => {
  // Same membership check as every other map-read endpoint — a non-member
  // gets the same "not found" as a truly nonexistent map.
  const map = await Map.findOne({ mapId: publicMapId, members: userId }).lean();
  if (!map) {
    return null;
  }

  const [nodeCount, typeCounts] = await Promise.all([
    Node.countDocuments({ mapId: map._id }),
    Node.aggregate<{ _id: NodeType; count: number }>([
      { $match: { mapId: map._id } },
      { $group: { _id: "$type", count: { $sum: 1 } } },
    ]),
  ]);

  // Every known type gets an entry, zero-filled, not just the ones present —
  // a chart built from this shouldn't have to know the full NODE_TYPES list
  // itself just to render an empty bar for "no Fail nodes yet".
  const nodesByType = Object.fromEntries(NODE_TYPES.map((t) => [t, 0])) as Record<NodeType, number>;
  for (const row of typeCounts) nodesByType[row._id] = row.count;

  // .lean() returns a plain object, so it skips the schema's toJSON
  // transform — strip _id/__v by hand to match every other Map response.
  const { _id, __v, ...publicMap } = map;

  return {
    ...publicMap,
    nodeCount,
    nodesByType,
  };
};

// Search across every thought the caller can see: the text, title, prompt or
// zone name of any node on any map they're a member of, newest first. Same
// hidden-branch rule as getNodesByMapDao — on a map someone else owns, a
// branch the owner hid never matches. `pattern` is matched as-is (searchNodesAbl
// escapes the person's words into it).
export const searchNodesDao = async (userId: string, pattern: RegExp, limit: number) => {
  const maps = await Map.find({ members: userId })
    .select("_id mapId name ownerId")
    .lean<{ _id: mongoose.Types.ObjectId; mapId: string; name: string; ownerId: { toString(): string } }[]>();
  if (maps.length === 0) return [];

  // Branches hidden in maps shared with this user, every map at once.
  const hidden = await Promise.all(
    maps.filter((m) => m.ownerId.toString() !== userId.toString()).map((m) => getHiddenNodesDao(m._id)),
  );
  const hiddenIds = hidden.flatMap((h) => [...h.ids]);

  const rows = await Node.find({
    mapId: { $in: maps.map((m) => m._id) },
    _id: { $nin: hiddenIds },
    $or: [{ text: pattern }, { title: pattern }, { prompt: pattern }, { zoneName: pattern }],
  })
    .select("-_id nodeId mapId text title prompt zoneName type updatedAt")
    .sort({ updatedAt: -1 })
    .limit(limit)
    .lean<
      {
        nodeId: string;
        mapId: { toString(): string };
        text?: string;
        title?: string;
        prompt?: string;
        zoneName?: string;
        type: NodeType;
        updatedAt?: Date;
      }[]
    >();

  const mapsById = new globalThis.Map(maps.map((m) => [m._id.toString(), m]));
  return rows.map((r) => {
    const m = mapsById.get(r.mapId.toString());
    return {
      nodeId: r.nodeId,
      mapId: m?.mapId ?? "",
      mapName: m?.name ?? "",
      type: r.type,
      title: r.title ?? "",
      text: r.text ?? "",
      prompt: r.prompt ?? "",
      zoneName: r.zoneName ?? "",
      updatedAt: r.updatedAt,
    };
  });
};

// ========== FINISHING A DISCUSSION (see abl/finishAbl.ts) ==========
// null reopens it, and forgets who agreed to end it.
export const setMapFinishedDao = async (mapInternalId: unknown, finishedAt: Date | null) => {
  const update = finishedAt ? { $set: { finishedAt } } : { $set: { finishedAt: null, finishAgreedBy: [] } };
  return await Map.findByIdAndUpdate(mapInternalId, update, { new: true });
};

export const setFinishAgreementDao = async (mapInternalId: unknown, userId: string, agree: boolean) => {
  const update = agree ? { $addToSet: { finishAgreedBy: userId } } : { $pull: { finishAgreedBy: userId } };
  return await Map.findByIdAndUpdate(mapInternalId, update, { new: true });
};
