import { nanoid } from "nanoid";
import mongoose from "mongoose";
import { Node, type NodeType, type WeaponIcon, type ZonePaletteColor } from "../models/Node.js";
import { Edge } from "../models/Edge.js";
import { findMemberMapByInternalIdDao } from "./mapsDao.js";
import { NODE_REF_FIELDS, NODE_REF_SELECT } from "./nodeRefs.js";
import { getHiddenNodesDao } from "./visibilityDao.js";
import { deleteImagesByNodesDao } from "./imageDao.js";

type MapInternalId = mongoose.Types.ObjectId | string;

export const findNodeByPublicIdDao = async (publicNodeId: string) => {
  return await Node.findOne({ nodeId: publicNodeId });
};

// Batched counterpart of findNodeByPublicIdDao — resolves several public
// nodeIds within one map in a single query, scoped to that map up front (a
// node belonging to a different map simply won't come back, same effective
// result as findNodeByPublicIdDao + a separate cross-map check). Used by
// packAbl.ts's member validation instead of one findNodeByPublicIdDao call
// per picked node. Unpopulated, same reasoning as findNodeByInternalIdDao —
// the caller only tests membership/ownership fields, not a client-shaped
// response.
export const findNodesByPublicIdsDao = async (
  publicNodeIds: string[],
  mapInternalId: MapInternalId,
) => {
  return await Node.find({ nodeId: { $in: publicNodeIds }, mapId: mapInternalId });
};

// Internal-id lookup, unpopulated — used specifically by attackAbl's
// retaliation rule to resolve a weapon node's own targetNodeId (an
// internal ObjectId ref, not a public nodeId) back to the real node it
// hit, so it can check who owns it. Not run through NODE_POPULATE like
// findNodeByPublicIdDao — the caller only ever reads userId/parentId off
// this, not a client-shaped response.
export const findNodeByInternalIdDao = async (
  nodeInternalId: mongoose.Types.ObjectId | string,
) => {
  return await Node.findById(nodeInternalId);
};

// Every Node handed back to a caller should carry the same public-id shape
// getNodesByMapDao's listing does (parentId/targetNodeId resolved to
// { nodeId, text, type }, userId to { username }) — otherwise a node that
// arrives via create/update/attack instead of the initial list fetch looks
// different (raw internal ObjectIds) until the next full reload.
// mapId is included (just its own public mapId field) so a populated node
// already carries the map's public id — a controller can read it straight
// off the node instead of a separate findPublicMapIdDao round-trip after a
// mutation that already returns a NODE_POPULATE'd node (see
// nodeController.ts/edgeController.ts).
export const NODE_POPULATE = [
  { path: "userId", select: "username" },
  ...NODE_REF_FIELDS.map((path) => ({ path, select: NODE_REF_SELECT })),
  { path: "mapId", select: "mapId" },
];

// Pure mutation — the membership check and the isFirstNode calculation both
// require looking at other collections first, so they live in abl/nodeAbl.ts
// and this just inserts the document once the caller's already decided it's
// allowed to.
export const createNodeMutationDao = async (
  mapInternalId: MapInternalId,
  nodeData: {
    text: string;
    title?: string;
    prompt?: string;
    ghost?: boolean;
    emoji?: string;
    order?: number | null;
    level?: number | null;
    area?: number;
    type: NodeType;
    x?: number;
    y?: number;
    color?: string;
    picture?: { id: string; kind: string; dot: number; color?: ZonePaletteColor | null } | null;
    isFirstNode: boolean;
    parentId?: mongoose.Types.ObjectId | string | null;
    userId: string;
  },
) => {
  const node = await Node.create({
    nodeId: nanoid(10),
    mapId: mapInternalId,
    userId: nodeData.userId,
    text: nodeData.text,
    title: nodeData.title,
    prompt: nodeData.prompt,
    ghost: nodeData.ghost,
    emoji: nodeData.emoji,
    order: nodeData.order,
    level: nodeData.level ?? null,
    area: nodeData.area ?? 0,
    type: nodeData.type,
    parentId: nodeData.parentId,
    x: nodeData.x,
    y: nodeData.y,
    color: nodeData.color,
    picture: nodeData.picture ?? null,
    isFirstNode: nodeData.isFirstNode,
  });
  return node.populate(NODE_POPULATE);
};

// Spawns a weapon node — a real Node, tagged isWeapon so it's identifiable,
// carrying the attacker's actual objection (type/text) and pointing at
// whatever it was aimed at. Called once per landed attack, so repeated
// attacks accumulate multiple weapon nodes around a target rather than
// upgrading a single one.
export const createWeaponNodeMutationDao = async (
  mapInternalId: MapInternalId,
  data: {
    targetNodeId: MapInternalId;
    weaponIcon: WeaponIcon;
    type: NodeType;
    text: string;
    userId: string;
    byOpponent?: boolean;
  },
) => {
  const weaponNode = await Node.create({
    nodeId: nanoid(10),
    mapId: mapInternalId,
    userId: data.userId,
    text: data.text,
    type: data.type,
    isFirstNode: false,
    isWeapon: true,
    weaponIcon: data.weaponIcon,
    targetNodeId: data.targetNodeId,
    byOpponent: !!data.byOpponent,
    // Parented to its own target on arrival, same as every other new node
    // gets an easy, already-chosen parent for free (branching off an existing
    // one via "create child here"/quick-add) — an objection reads naturally
    // as attached to the thing it objects to, and this can still be dragged
    // elsewhere or cleared later like any other node's parentId.
    parentId: data.targetNodeId,
  });
  return weaponNode.populate(NODE_POPULATE);
};

// Spawns a protection node — exact mirror of createWeaponNodeMutationDao,
// isProtection/protectsNodeId in place of isWeapon/weaponIcon/targetNodeId.
// Called once per POST /:nodeId/protect; multiple protection nodes can
// point at the same target (each renders its own shield arc — see
// ShieldMark.tsx — none of them "use up" or replace an existing one).
export const createProtectionNodeMutationDao = async (
  mapInternalId: MapInternalId,
  data: {
    protectsNodeId: MapInternalId;
    type: NodeType;
    text: string;
    userId: string;
    byOpponent?: boolean;
  },
) => {
  const protectionNode = await Node.create({
    nodeId: nanoid(10),
    mapId: mapInternalId,
    userId: data.userId,
    text: data.text,
    type: data.type,
    isFirstNode: false,
    isProtection: true,
    protectsNodeId: data.protectsNodeId,
    byOpponent: !!data.byOpponent,
  });
  return protectionNode.populate(NODE_POPULATE);
};

// A boolean gate, not a list — attackNodeAbl only ever needs "does at least
// one undefeated protection node currently guard this node," per the
// full-block-while-alive mechanic (no stacking, no partial absorption). The
// actual document (not just a boolean) is returned since attackNodeAbl also
// needs its _id to bank the blocked damage onto (see
// incrementBlockedDamageDao below).
export const findActiveProtectorDao = async (protectedNodeInternalId: MapInternalId) => {
  return await Node.findOne({
    isProtection: true,
    protectsNodeId: protectedNodeInternalId,
    defeated: false,
  });
};

// Banks a blocked hit's damage onto the protector instead of applying it to
// the node it defends — see Node.blockedDamage's own doc comment for why:
// a shield defers damage, it doesn't erase it. Returns the updated
// protector so the caller can hand it back to the client (its running
// total is worth surfacing — see NodePanel's own "this shield has
// absorbed N damage" line).
export const incrementBlockedDamageDao = async (protectorInternalId: MapInternalId, amount: number) => {
  return await Node.findByIdAndUpdate(
    protectorInternalId,
    { $inc: { blockedDamage: amount } },
    { new: true },
  ).populate(NODE_POPULATE);
};

// How many nodes are currently packed into this container — read *before*
// packNodesMutationDao runs, so packAbl.ts's auto-bump can tell "was this
// the container's first-ever pack" from "it already had members."
export const countPackedMembersDao = async (containerInternalId: MapInternalId) => {
  return await Node.countDocuments({ packedIntoNodeId: containerInternalId });
};

// Folds the given members into containerInternalId — packAbl.ts has
// already validated eligibility/ownership by this point, so this is a
// plain bulk mutation, same division of labor as every other *MutationDao
// in this file. Returns the freshly-populated container + members so the
// caller can broadcast/respond with up-to-date shapes rather than the
// pre-mutation documents it started with.
export const packNodesMutationDao = async (
  containerInternalId: mongoose.Types.ObjectId,
  memberInternalIds: mongoose.Types.ObjectId[],
) => {
  await Node.updateMany(
    { _id: { $in: memberInternalIds } },
    { $set: { packedIntoNodeId: containerInternalId } },
  );
  const [container, members] = await Promise.all([
    Node.findById(containerInternalId).populate(NODE_POPULATE),
    Node.find({ _id: { $in: memberInternalIds } }).populate(NODE_POPULATE),
  ]);
  return { container, members };
};

// Unpacks one member — owner-of-the-member-itself scoped, same convention
// updateNodeDao already uses (any other node edit is gated by "you own the
// node being changed," not by who owns whatever it's connected to).
export const unpackNodeMutationDao = async (publicNodeId: string, userId: string) => {
  return await Node.findOneAndUpdate(
    { nodeId: publicNodeId, userId },
    { $set: { packedIntoNodeId: null } },
    { new: true },
  ).populate(NODE_POPULATE);
};

// Atomic guard for packAbl.ts's auto-bump: only ever succeeds while
// sizeTier is still null (never touched, manually or automatically) — a
// concurrent manual PATCH landing between packAbl's own "check" and this
// write loses the race cleanly instead of clobbering the user's explicit
// choice.
export const bumpSizeTierIfDefaultDao = async (
  nodeInternalId: mongoose.Types.ObjectId,
  tier: number,
) => {
  return await Node.findOneAndUpdate(
    { _id: nodeInternalId, sizeTier: null },
    { $set: { sizeTier: tier } },
    { new: true },
  ).populate(NODE_POPULATE);
};

// Only members of the node's map may view it.
export const findNodeDao = async (publicNodeId: string, userId: string) => {
  const node = await findNodeByPublicIdDao(publicNodeId);
  if (!node) return null;

  // One read answers both "is the caller a member?" and "are they the owner?".
  const map = await findMemberMapByInternalIdDao(node.mapId, userId);
  if (!map) return null;

  // An invited member cannot open a node in a branch the owner has hidden.
  if (map.ownerId.toString() !== userId.toString()) {
    const hidden = await getHiddenNodesDao(node.mapId);
    if (hidden.ids.has(node._id.toString())) return null;
  }

  return node;
};

// The map owner hides or shows a branch (its root and everything hanging from
// it) for the map's invited members. Not gated by who created the node —
// the caller (nodeAbl.setBranchHiddenAbl) has already checked map ownership.
export const setBranchHiddenMutationDao = async (publicNodeId: string, hidden: boolean) => {
  return await Node.findOneAndUpdate(
    { nodeId: publicNodeId },
    { $set: { hiddenFromMembers: hidden } },
    { new: true },
  ).populate(NODE_POPULATE);
};

// Only the node's creator may edit it.
export const updateNodeDao = async (
  publicNodeId: string,
  userId: string,
  updates: Record<string, any>,
) => {
  return await Node.findOneAndUpdate(
    { nodeId: publicNodeId, userId },
    { $set: updates },
    { new: true, runValidators: true },
  ).populate(NODE_POPULATE);
};

// A group of nodes moved at once (a dragged selection, glued cards, a
// parent's magnet): one write for all of them instead of one request per
// node. Same rule as updateNodeDao: only the node's creator may move it, so
// someone else's node in `moves` is left where it is and isn't returned.
export const moveNodesDao = async (
  moves: { nodeId: string; spot: Record<string, number | null> }[],
  userId: string,
) => {
  if (moves.length === 0) return [];
  await Node.bulkWrite(
    moves.map(({ nodeId, spot }) => ({ updateOne: { filter: { nodeId, userId }, update: { $set: spot } } })),
    { ordered: false },
  );
  return await Node.find({ nodeId: { $in: moves.map((m) => m.nodeId) }, userId }).populate(NODE_POPULATE);
};

// Only the node's creator may delete it. Deleting a node takes the rest of
// the graph down with it too, so nothing is left dangling (an Edge's
// fromNodeId/toNodeId populating as null, say): edges touching the node,
// branch-children's parentId, and weapon nodes that were aimed at it.
//
// Returns { node, damagedProtectedNode } instead of just `node` now —
// deleting a protection node with a nonzero blockedDamage releases that
// whole running total onto whatever it was defending in the same breath
// (see Node.blockedDamage's own doc comment), and the caller needs that
// second, separately-updated node to broadcast so every open tab picks up
// the health change live rather than only on next reload (unlike the other
// cascades below, which stay silent — a health change is worth more than
// those).
// Shared by deleteNodeDao/deleteManyNodesDao — runs the same protection-
// release + cascade cleanup for one already-deleted node document. Kept
// separate so a bulk delete doesn't re-fetch/re-derive any of this per node
// differently from the single-node path.
const cascadeAfterNodeDeleted = async (node: InstanceType<typeof Node>) => {
  let damagedProtectedNode = null;
  if (node.isProtection && node.protectsNodeId && node.blockedDamage > 0) {
    const protectedNode = await Node.findById(node.protectsNodeId);
    if (protectedNode) {
      const newHealth = Math.max(0, (protectedNode.health ?? 100) - node.blockedDamage);
      damagedProtectedNode = await Node.findByIdAndUpdate(
        protectedNode._id,
        { $set: { health: newHealth, defeated: newHealth <= 0 } },
        { new: true },
      ).populate(NODE_POPULATE);
    }
  }

  // The weapon and protection nodes deleted below go with their pictures too.
  const dependents = await Node.find(
    {
      $or: [
        { mapId: node.mapId, isWeapon: true, targetNodeId: node._id },
        { isProtection: true, protectsNodeId: node._id },
      ],
    },
    "_id",
  ).lean();

  await Promise.all([
    deleteImagesByNodesDao([node._id, ...dependents.map((d) => d._id)]),
    Edge.deleteMany({ $or: [{ fromNodeId: node._id }, { toNodeId: node._id }] }),
    // Scoped to the deleted node's own map — without mapId these two would
    // scan every node in the whole database looking for a matching
    // parentId/targetNodeId, not just this node's own map.
    Node.updateMany({ mapId: node.mapId, parentId: node._id }, { $set: { parentId: null } }),
    Node.deleteMany({ mapId: node.mapId, isWeapon: true, targetNodeId: node._id }),
    // Deleting a protected node takes its shields down with it — same
    // "the thing it points at is gone, so it goes too" reasoning as the
    // weapon-node line above. Any *other* protector's own blockedDamage
    // (a second shield also guarding this same node) is simply lost along
    // with it here, same as any other in-progress state a deleted node's
    // relations carry — there's no third node left to release it onto.
    Node.deleteMany({ isProtection: true, protectsNodeId: node._id }),
    // Deleting a container unpacks its members instead of leaving them
    // forever hidden with a dangling packedIntoNodeId — mirrors the
    // parentId line above (deleting a parent doesn't delete its children,
    // it just clears the link). Scoped to the map like the parentId line
    // (packAbl.ts only ever packs nodes of the container's own map).
    Node.updateMany({ mapId: node.mapId, packedIntoNodeId: node._id }, { $set: { packedIntoNodeId: null } }),
  ]);

  return damagedProtectedNode;
};

export const deleteNodeDao = async (publicNodeId: string, userId: string) => {
  const node = await Node.findOneAndDelete({ nodeId: publicNodeId, userId });
  if (!node) return null;

  // cascadeAfterNodeDeleted needs node.mapId as a raw ObjectId to scope its
  // own queries, so it runs before this populates it — only afterward do we
  // resolve it to the map's public id, so the controller can read it straight
  // off the returned node instead of its own separate findPublicMapIdDao call.
  const damagedProtectedNode = await cascadeAfterNodeDeleted(node);
  await node.populate({ path: "mapId", select: "mapId" });
  return { node, damagedProtectedNode };
};

// Bulk counterpart of deleteNodeDao, for the multi-select "Delete N nodes"
// action — one query per id rather than a single $in delete, since each
// node's own cascade (protection release, edge/parentId/weapon/pack
// cleanup) has to run against *that* node's real document, not a batch.
// Ownership is enforced the same way as the single-delete path (nodeId +
// userId in the same findOneAndDelete filter): an id the caller doesn't own,
// or that's already gone, is silently skipped rather than failing the whole
// batch — the caller only asked to delete their own selection, and any ids
// that don't match just weren't deleted, same as if they'd never been sent.
export const deleteManyNodesDao = async (publicNodeIds: string[], userId: string) => {
  const results: { node: InstanceType<typeof Node>; damagedProtectedNode: InstanceType<typeof Node> | null }[] = [];
  for (const publicNodeId of publicNodeIds) {
    const node = await Node.findOneAndDelete({ nodeId: publicNodeId, userId });
    if (!node) continue;
    const damagedProtectedNode = await cascadeAfterNodeDeleted(node);
    results.push({ node, damagedProtectedNode });
  }
  return results;
};

// Locks exactly the given nodes and unlocks everything else on the map —
// used when a cluster selection changes, so "locked" always matches
// "member of the currently-selected cluster" with nothing left over from a
// previous selection. Passing an empty array unlocks the whole map, which
// is exactly what deselecting a cluster wants.
export const setLockedNodesDao = async (
  mapInternalId: MapInternalId,
  lockedNodeIds: string[],
) => {
  // The two sets don't overlap, so both writes go out at once.
  await Promise.all([
    Node.updateMany({ mapId: mapInternalId, nodeId: { $in: lockedNodeIds } }, { $set: { locked: true } }),
    Node.updateMany({ mapId: mapInternalId, nodeId: { $nin: lockedNodeIds } }, { $set: { locked: false } }),
  ]);
};

// Takes the map's internal _id (not the public mapId) — the caller is
// expected to have already looked the map up, e.g. as part of a membership
// check, rather than this doing a second lookup of its own.
// Only ever asked "are there none yet?" (createNodeAbl's first-node check),
// so it stops at the first node: 0 or 1, however big the map is.
export const countNodesByMapInternalIdDao = async (mapInternalId: MapInternalId) => {
  return await Node.countDocuments({ mapId: mapInternalId }, { limit: 1 });
};

// Whether any node sits on area `from` or a later one (Node.area) — a map
// can only give up areas that are empty.
export const hasNodesFromAreaDao = async (mapInternalId: MapInternalId, from: number) => {
  return (await Node.countDocuments({ mapId: mapInternalId, area: { $gte: from } }, { limit: 1 })) > 0;
};

// Minimal projection for translating internal _ids back to public nodeIds —
// used by graph-analysis code (attack indicators) that works with Edge
// documents storing internal ObjectId references. Carries parentId too, so
// abl/circleAbl.ts can group by it without a second query.
export const listNodesByMapInternalIdDao = async (mapInternalId: MapInternalId) => {
  return await Node.find({ mapId: mapInternalId }, "nodeId parentId").lean();
};

// The newest node on a map — whose word was last, for abl/finishAbl.ts.
export const findLatestNodeOnMapDao = async (mapInternalId: MapInternalId) => {
  return await Node.findOne({ mapId: mapInternalId })
    .sort({ createdAt: -1, _id: -1 })
    .select("userId byOpponent createdAt")
    .lean<{ userId: { toString(): string }; byOpponent?: boolean; createdAt?: Date } | null>();
};

// Whether the imitated opponent has made any move on the map.
export const hasOpponentMovesDao = async (mapInternalId: MapInternalId) => {
  return !!(await Node.exists({ mapId: mapInternalId, byOpponent: true }));
};

// Whether another member's node on the map already wears this zone colour —
// each person's zones keep a colour of their own (nodeAbl's ZoneColorTakenError).
export const zoneColorTakenDao = async (mapInternalId: MapInternalId, zoneColor: ZonePaletteColor, userId: string) => {
  return !!(await Node.exists({ mapId: mapInternalId, zoneColor, userId: { $ne: userId } }));
};
