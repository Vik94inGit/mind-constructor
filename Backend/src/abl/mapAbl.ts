import { z } from "zod";
import {
  createMapDao,
  getMapByIdDao,
  setMemberColorMutationDao,
  getMapsDao,
  updateMapDao,
  inviteUserToMapDao,
  searchNodesDao,
} from "../dao/mapsDao.js";
import { findUserByIdDao } from "../dao/userDao.js";
import { hasNodesFromAreaDao } from "../dao/nodeDao.js";
import { parseOrThrow, ValidationError } from "./errors.js";
import { createImageDao, deleteMapBackgroundImagesExceptDao } from "../dao/imageDao.js";
import { IMAGE_URL_PREFIX } from "../models/Image.js";
import { createNodeAbl } from "./nodeAbl.js";
import { MAX_MAP_AREAS, ZONE_PALETTE } from "../models/palette.js";
import type { NodeType } from "../models/Node.js";
import { MAP_BACKGROUNDS, MAP_KINDS } from "../models/Map.js";
import { escapeRegExp } from "../utils/escapeRegExp.js";

// A Mongo ObjectId is always exactly 24 hex characters — cheap to check
// before ever handing the value to Mongoose, which would otherwise throw its
// own opaque CastError for a malformed one.
const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

export class ColorTakenError extends Error {}
export class NotInviterError extends Error {}
export class InviteeNotFoundError extends Error {}
export class AlreadyMemberError extends Error {}

// Map.backgroundImage — the frontend shrinks a picture to fit well under
// this, the same cap as a node's pictures (nodeAbl.ts MAX_IMAGE_CHARS).
export const MAX_BACKGROUND_IMAGE_CHARS = 400_000;
const BACKGROUND_IMAGE_RE = /^(data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+|\/api\/images\/[A-Za-z0-9_-]{8,32})$/;

const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const hexColor = (fieldName: string) =>
  z.string().regex(HEX_COLOR, `${fieldName} must be a hex color (e.g. #4f46e5)`);

// One node in a starting template's tree — seeded via createNodeAbl in the
// same parent-then-children order a user would build it by hand, so it goes
// through the exact same validation/membership/isFirstNode logic a real
// creation does. x/y are deliberately left unset: the frontend's own
// positions memo already falls back to a spiral layout for any node without
// them (see MapPage.tsx), so there's no canvas-geometry decision to make
// here at all.
interface TemplateNodeSpec {
  text: string;
  // Optional short canvas label — see Node.title. Omitted means the
  // frontend falls back to the start of `text`.
  title?: string;
  type: NodeType;
  children?: TemplateNodeSpec[];
}

const MAP_TEMPLATES = {
  // The long-standing default: creating a map has never seeded anything,
  // and most maps (this app's own test/demo ones included) still start
  // this way — kept as the first, and default, choice.
  blank: [] as TemplateNodeSpec[],
  // A minimal nudge to start branching from, for someone who'd rather not
  // stare at an empty canvas.
  "single-problem": [{ text: "Problem", type: "Problem" }],
  // A root Problem with two Option children already branched off it —
  // the shape a "weigh these alternatives" map ends up in anyway.
  "decision-tree": [
    {
      text: "Problem",
      type: "Problem",
      children: [
        { text: "Option A", type: "Option" },
        { text: "Option B", type: "Option" },
      ],
    },
  ],
  // A root topic with one halo-side and one horns-side child already
  // branched off it, priming both a case-for and a case-against.
  "pro-con": [
    {
      text: "Topic",
      type: "unknown",
      children: [
        { text: "Solution", type: "Solution" },
        { text: "Problematic option", type: "Problematic option" },
      ],
    },
  ],
  // Seeded onto every fresh demo account (see authAbl.ts's
  // createDemoSessionAbl). It shows what the app is for, untangling
  // something personal, so it is a decision of one's own, not a team's
  // meeting: a Problem with two Option children forms an auto-detected
  // circle (circleAbl.ts's 2+-children rule) right away, and each Option's
  // good and bad outcome shows how the pieces relate.
  demo: [
    {
      text: "Should I change jobs?",
      type: "Problem",
      children: [
        {
          text: "Take the new offer",
          type: "Option",
          children: [{ text: "More money and something new to learn", type: "Success" }],
        },
        {
          // Longer text than fits on the canvas, with a title standing in
          // for it — the other nodes here show the fallback (the text's own
          // first words) instead, so the demo shows both.
          text: "Stay where I am and ask my manager for a raise first",
          title: "Stay and ask for a raise",
          type: "Option",
          children: [{ text: "I might still feel stuck in a year", type: "Fail" }],
        },
      ],
    },
  ],
} satisfies Record<string, TemplateNodeSpec[]>;

const MAP_TEMPLATE_KEYS = Object.keys(MAP_TEMPLATES) as (keyof typeof MAP_TEMPLATES)[];

const createMapSchema = z.object({
  name: z.string().min(1, "Name is required"),
  ownerColor: hexColor("ownerColor"),
  color: hexColor("color").optional(),
  template: z.enum(MAP_TEMPLATE_KEYS).optional(),
  // See Map.discussionMode's own doc comment. Defaults to true (Discussion
  // — combat controls visible) via the Map model itself — omitting this is
  // exactly the same as sending true.
  discussionMode: z.boolean().optional(),
  // See MAP_KINDS.
  kind: z.enum(MAP_KINDS).optional(),
});

// Seeds one template's node tree via the real createNodeAbl, not a direct
// DAO call — a parent has to exist (and its public nodeId known) before a
// child can resolve parentId against it, same ordering createNodeAbl
// already enforces for a user branching by hand. Recurses depth-first so a
// grandchild template node (none exist yet, but nothing stops one) would
// still resolve against its own just-created parent.
async function seedTemplateNodes(
  specs: TemplateNodeSpec[],
  parentPublicId: string | null,
  publicMapId: string,
  ownerId: string,
) {
  for (const spec of specs) {
    const node = await createNodeAbl(
      { text: spec.text, title: spec.title, type: spec.type, parentId: parentPublicId },
      publicMapId,
      ownerId,
    );
    if (spec.children?.length) {
      await seedTemplateNodes(spec.children, node.nodeId, publicMapId, ownerId);
    }
  }
}

export const createMapAbl = async (input: unknown, ownerId: string) => {
  const { template, ...parsed } = parseOrThrow(createMapSchema, input);
  const map = await createMapDao({ ...parsed, ownerId });
  if (template && template !== "blank") {
    await seedTemplateNodes(MAP_TEMPLATES[template], null, map.mapId, ownerId);
  }
  return map;
};

// Every field optional (it's a partial update) but the object as a whole
// can't be empty — a no-op PATCH is almost always a client bug, not
// something worth silently accepting. Deliberately omits `name`/`members`/
// `mapId`/`ownerId` — ownership and membership change through their own
// endpoints (invite, admin actions), not a generic field-by-field PATCH.
export const MAX_SLIDE_ORDER = 5000;

const updateMapSchema = z
  .object({
    name: z.string().min(1, "Name is required").optional(),
    color: hexColor("color").optional(),
    // Toggled live from the map itself (not just at creation) — see
    // Map.discussionMode / attackAbl.ts.
    discussionMode: z.boolean().optional(),
    // See Map.MAP_BACKGROUNDS — null goes back to the default dot grid.
    background: z.enum(MAP_BACKGROUNDS).nullable().optional(),
    // See Map.backgroundColor — null goes back to the plain paper.
    backgroundColor: z.enum(ZONE_PALETTE).nullable().optional(),
    // See Map.backgroundImage: a picture as a data URL (stored on arrival),
    // the stored address it already has (kept), or "" to remove it.
    backgroundImage: z
      .union([
        z.literal(""),
        z
          .string()
          .max(MAX_BACKGROUND_IMAGE_CHARS, "background image is too large")
          .regex(BACKGROUND_IMAGE_RE, "background image must be a PNG, JPEG or WebP data URL"),
      ])
      .optional(),
    // See Map.backgroundShade — negative darkens the picture, positive lightens it.
    backgroundShade: z.number().int().min(-100).max(100).optional(),
    // See Map.slideOrder — [] goes back to the automatic order.
    slideOrder: z.array(z.string().min(1).max(64)).max(MAX_SLIDE_ORDER).optional(),
    // See Map.slideHidden — [] shows every slide again.
    slideHidden: z.array(z.string().min(1).max(64)).max(MAX_SLIDE_ORDER).optional(),
    // See Map.areaCount — the owner extends a full map one area at a time.
    areaCount: z.number().int().min(1).max(MAX_MAP_AREAS).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "No fields to update",
  });

export const updateMapAbl = async (
  publicMapId: string,
  userId: string,
  input: unknown,
) => {
  const updates = parseOrThrow(updateMapSchema, input);
  if (updates.areaCount !== undefined) {
    // Areas only go away empty: a node is never left on an area its map no
    // longer has.
    const map = await getMapByIdDao(publicMapId, userId);
    if (map && updates.areaCount < (map.areaCount ?? 1) && (await hasNodesFromAreaDao(map._id, updates.areaCount))) {
      throw new ValidationError("only an empty area can be removed");
    }
  }
  if (updates.backgroundImage === undefined) return await updateMapDao(publicMapId, userId, updates);

  // A new background picture goes to the image store and the map keeps its
  // address; only the owner may set it, checked before anything is stored.
  const map = await getMapByIdDao(publicMapId, userId);
  if (!map || map.ownerId.toString() !== userId.toString()) return null;
  const ref = updates.backgroundImage;
  if (ref.startsWith("data:")) {
    const [, mime, base64] = /^data:(image\/[a-z]+);base64,(.*)$/.exec(ref) ?? [];
    updates.backgroundImage = await createImageDao({ mapId: map._id, nodeId: null, userId, mime, data: Buffer.from(base64, "base64") });
  } else if (ref !== "" && ref !== map.backgroundImage) {
    throw new ValidationError("unknown picture");
  }
  const updated = await updateMapDao(publicMapId, userId, updates);
  // The picture it showed before (if replaced or removed) is deleted.
  const kept = updates.backgroundImage ? updates.backgroundImage.slice(IMAGE_URL_PREFIX.length) : null;
  await deleteMapBackgroundImagesExceptDao(map._id, kept);
  return updated;
};

const inviteUserSchema = z.object({
  userIdToInvite: z
    .string()
    .min(1, "userIdToInvite is required")
    .regex(OBJECT_ID, "userIdToInvite must be a valid user id"),
});

export const inviteUserToMapAbl = async (
  publicMapId: string,
  input: unknown,
  currentUserId: string,
) => {
  const { userIdToInvite } = parseOrThrow(inviteUserSchema, input);

  // null (→ 404) when the map doesn't exist or you're not on it at all;
  // a member who isn't the owner gets told why instead of the same 404.
  const map = await getMapByIdDao(publicMapId, currentUserId);
  if (!map) return null;
  if (map.ownerId.toString() !== currentUserId.toString()) throw new NotInviterError();
  if (map.members.some((m: unknown) => String(m) === userIdToInvite)) throw new AlreadyMemberError();

  // Blocked accounts can't sign in, so inviting one would only ever look
  // like it worked.
  const invitee = await findUserByIdDao(userIdToInvite);
  if (!invitee || invitee.isBlocked) throw new InviteeNotFoundError();

  const updated = await inviteUserToMapDao(publicMapId, userIdToInvite, currentUserId);
  if (!updated) return null;
  return { map: updated, invitee: { _id: userIdToInvite, username: invitee.username } };
};

const setColorSchema = z.object({ color: hexColor("color") });

// Two members can't share a color on the same map, so contributions stay
// visually distinct — that decision lives here, not in the DAO.
export const setMapColorAbl = async (
  publicMapId: string,
  userId: string,
  input: unknown,
) => {
  const { color } = parseOrThrow(setColorSchema, input);

  const map = await getMapByIdDao(publicMapId, userId);
  if (!map) return null; // doesn't exist, or you're not a member

  const takenByOther = map.memberColors.some(
    (mc) =>
      mc.userId.toString() !== userId.toString() &&
      mc.color.toLowerCase() === color.toLowerCase(),
  );
  if (takenByOther) throw new ColorTakenError();

  return await setMemberColorMutationDao(map._id, userId, color);
};

const MAP_FILTERS = ["all", "owned", "shared"] as const;
type MapFilter = (typeof MAP_FILTERS)[number];

const isMapFilter = (value: unknown): value is MapFilter =>
  typeof value === "string" && (MAP_FILTERS as readonly string[]).includes(value);

// Invalid/missing filter silently falls back to "all" rather than erroring —
// this one's a display preference, not a security boundary, so being lenient
// costs nothing.
export const getMapsAbl = async (userId: string, rawFilter: unknown) => {
  const filter = isMapFilter(rawFilter) ? rawFilter : "all";
  return await getMapsDao(userId, filter);
};

// ========== SEARCH ACROSS ALL THOUGHTS ==========
const SEARCH_LIMIT = 50;
const SNIPPET_AROUND = 60;
const searchSchema = z.object({
  q: z.string().trim().min(2, "q must be at least 2 characters").max(100, "q must be at most 100 characters"),
});

/** The part of `text` around the first match, so a long note shows where the words are. */
export const snippetAround = (text: string, query: string): string => {
  const flat = text.replace(/\s+/g, " ").trim();
  const at = flat.toLowerCase().indexOf(query.toLowerCase());
  if (at < 0) return flat.length > SNIPPET_AROUND * 2 ? `${flat.slice(0, SNIPPET_AROUND * 2)}…` : flat;
  const start = Math.max(0, at - SNIPPET_AROUND);
  const end = Math.min(flat.length, at + query.length + SNIPPET_AROUND);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
};

// Every node the caller can see whose text, title, prompt or zone name holds
// the words, across all their maps — a notes app has to find a thought
// without knowing which map it went into. Plain substring match, case-
// insensitive; the full text never leaves the server, only a snippet.
export const searchNodesAbl = async (userId: string, input: unknown) => {
  const { q } = parseOrThrow(searchSchema, input);
  const rows = await searchNodesDao(userId, new RegExp(escapeRegExp(q), "i"), SEARCH_LIMIT);
  return rows.map(({ text, prompt, ...rest }) => ({
    ...rest,
    snippet: snippetAround(text || prompt, q),
  }));
};
