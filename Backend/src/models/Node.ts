import mongoose from "mongoose";
import { MAX_MAP_AREAS, ZONE_PALETTE } from "./palette.js";

export const NODE_TYPES = [
  "Problem",
  "Problematic option",
  "Solution",
  "Option",
  "Success",
  "Fail",
  "Idea",
  "unknown",
  // Study types: a topic's heading, and a question to answer about it.
  // Neither is an outcome, so like "unknown" they draw no halo or horns and
  // can't be an attack's or a protection's type.
  "Title",
  "Question",
  // More study types: what a term means, a worked example, and the gist of a topic.
  "Definition",
  "Example",
  "Summary",
] as const;

export type NodeType = (typeof NODE_TYPES)[number];

// Shared by both the combat system (attackAbl.ts) and the passive
// attack-indicator computation (attackIndicatorAbl.ts) — lives here, on the
// model, rather than in either of those, specifically so neither has to
// import from the other just to agree on what a weapon icon is called.
export const WEAPON_ICONS = ["sword", "axe", "spear"] as const;
export type WeaponIcon = (typeof WEAPON_ICONS)[number];

// Manually forces an outcome-type node's OutcomeBadge inner symbol (see
// frontend OutcomeBadge.tsx) to a check or a cross, regardless of what its
// `type` would normally draw (e.g. a still-open Problem you already know
// is settled, marked with a check ahead of actually resolving it). Doesn't
// touch `type` itself, doesn't apply to "unknown" nodes (they have no
// OutcomeBadge/inner symbol to override), and null means "use the type's
// own default symbol" — the common case.
export const SYMBOL_OVERRIDES = ["check", "cross"] as const;
export type SymbolOverride = (typeof SYMBOL_OVERRIDES)[number];

// Three discrete visual scales (100%/115%/130%, applied client-side — this
// model just stores which one). `null` is a distinct state from `1`: it
// means "never touched, by anyone or anything" — packAbl.ts's auto-bump
// (a container gets bumped to 2 the first time something is ever packed
// into it) only ever fires while this is still null, and never fires again
// once it's been set to *any* tier, manually or automatically. Resetting a
// node's size via NodePanel explicitly writes `1`, not `null` — back to
// "untouched" would silently re-arm the auto-bump on the next pack, which
// isn't what "reset to 100%" should mean.
export const SIZE_TIERS = [1, 2, 3] as const;
export type SizeTier = (typeof SIZE_TIERS)[number];

// A manually-placed zone ring around exactly this one node — independent of
// (and drawn alongside, if both happen to apply) the automatic circle
// detection in circleAbl.ts, which only ever fires for a node with 2+
// direct parentId-children and picks its own color by majority vote. This
// is the opposite: any single node, color chosen outright rather than
// computed. null means no manual zone.
export const MANUAL_ZONE_COLORS = ["positive", "negative"] as const;
export type ManualZoneColor = (typeof MANUAL_ZONE_COLORS)[number];

// The node's outline on the canvas — a light per-node styling choice, purely
// visual. null (the default) means the usual circle.
export const NODE_SHAPES = ["circle", "square", "triangle"] as const;
// The outline of a node drawn as a card (Node.cardShape); null is "rounded".
export const CARD_SHAPES = ["rounded", "square", "round"] as const;
export type CardShape = (typeof CARD_SHAPES)[number];
// Bounds for a card's own size and text size (Node.cardW/cardH/cardFont), canvas units / px.
export const CARD_SIZE_MIN = 40;
export const CARD_SIZE_MAX = 800;
export const CARD_FONT_MIN = 9;
export const CARD_FONT_MAX = 32;
export type NodeShape = (typeof NODE_SHAPES)[number];

// A zone's own look, set on the parent it radiates from: a faint pattern over
// the fill and a colour from a small calm palette in place of the sentiment
// colour. null on either keeps the default (no pattern / sentiment colour).
export const ZONE_PATTERNS = ["dots", "stripes", "grid", "chess"] as const;
export type ZonePattern = (typeof ZONE_PATTERNS)[number];
export { ZONE_PALETTE } from "./palette.js";
export type { ZonePaletteColor } from "./palette.js";

export const NodeSchema = new mongoose.Schema(
  {
    nodeId: { type: String, required: true, unique: true }, // public id, safe to expose in URLs/JSON
    // Empty for a node sketched on the canvas first and written later (a
    // branch dragged out of the quick-add ring); every other way of making a
    // node checks for text in its own ABL schema.
    text: { type: String, default: "" },
    // An optional short label shown on the canvas in place of the text's
    // first words. Empty (the default) means "no title" — the frontend then
    // falls back to the start of `text`. Unlike `text`, this rides along on
    // the initial node list (see getNodesByMapDao's own `-text` projection):
    // it's capped small enough that a whole map's titles are a rounding
    // error next to what stripping `text` saved.
    title: { type: String, default: "", trim: true, maxlength: 80 },
    // A ghost node's prompt: the question a template (or a person) leaves
    // for whoever fills the node in — shown as the node's placeholder while
    // its text is empty. Small, so it rides along on the node list like
    // `title`. Empty (the default) means no prompt.
    prompt: { type: String, default: "", trim: true, maxlength: 200 },
    // True for a node made without text (a ghost waiting to be filled in —
    // from a template, or sketched on the canvas). Stored rather than derived
    // because the node list strips `text`, so a client can't otherwise tell
    // an empty node from one whose text simply hasn't loaded. createNodeAbl
    // sets it from the text; the first non-empty text on update clears it.
    ghost: { type: Boolean, default: false },
    // An optional name for the zone (circle) this node is the parent of —
    // shown under the parent on the canvas and on the minimap. Only
    // meaningful on a circle parent; empty (the default) means unnamed.
    zoneName: { type: String, default: "", trim: true, maxlength: 40 },
    // An optional step number (1, 2, 3, …) for describing a process by
    // labeling nodes in sequence — a frontend draws it as a small badge on the
    // node. Purely a label: nothing orders, links or validates against other
    // nodes' numbers, so two nodes can share one (parallel steps). null (the
    // default) means "not numbered". Rides along on the initial node list like
    // `title` — a bare integer is nothing next to the text it sits beside.
    order: {
      type: Number,
      default: null,
      min: 1,
      max: 9999,
      validate: { validator: (v: number | null) => v === null || Number.isInteger(v), message: "order must be a whole number" },
    },
    // Which level of a template this ghost belongs to (1, 2, 3, …): a
    // template asks its questions in rounds, and the frontend keeps a
    // level's ghosts locked (drawn but not yet writable) until every ghost of
    // the levels before it under the same template root has been filled in.
    // Set at creation only. null (the default) for a template's root and
    // every node that isn't part of a leveled template. Rides along on the
    // node list like `order`.
    level: {
      type: Number,
      default: null,
      min: 1,
      max: 9,
      validate: { validator: (v: number | null) => v === null || Number.isInteger(v), message: "level must be a whole number" },
    },
    // Which area of the map this node lives on (Map.areaCount): a map that
    // has filled its canvas can grow up to MAX_MAP_AREAS - 1 more, each a
    // full canvas of its own, and the frontend shows one area at a time.
    // 0 (the default) is the main area, so every older node stays there.
    // Set at creation only.
    area: {
      type: Number,
      default: 0,
      min: 0,
      max: MAX_MAP_AREAS - 1,
      validate: { validator: (v: number) => Number.isInteger(v), message: "area must be a whole number" },
    },
    // Which dot of a picture this node is, for a node made by "Draw a
    // picture": the frontend lays a picture out as ghost nodes, one per dot,
    // and draws its lines between them as they are filled in, so a finished
    // picture shows the thoughts are all there. `id` names one picture on the
    // map (its dots share it), `kind` which picture it is (the frontend owns
    // the list, utils/pictures.ts) and `dot` the node's place in it. Set at
    // creation only. null (the default) for every other node.
    picture: {
      type: {
        _id: false,
        id: { type: String, required: true, maxlength: 40 },
        kind: { type: String, required: true, maxlength: 20 },
        dot: { type: Number, required: true, min: 0, max: 63 },
        // The picture's own fill colour, from ZONE_PALETTE (every dot of a
        // picture carries the same one; null: the picture's own colour).
        // The only part that changes after creation (nodeAbl's pictureColor).
        color: { type: String, enum: ZONE_PALETTE, default: null },
      },
      default: null,
    },
    // An optional emoji for the node — a frontend draws the node's icon as a
    // two-sided card, this emoji on one face and the type's own symbol on the
    // other. Empty (the default) means none. Small, so it rides along on the
    // map's node list like `title`.
    emoji: { type: String, default: "", trim: true, maxlength: 32 },
    // Pictures attached to the node — screenshots, photos, sketches. Each
    // entry is a stored picture's address (/api/images/<imageId>, see
    // models/Image.ts — updateNodeAbl moves every data URL it receives into
    // the image store); older nodes may still hold inline data URLs until
    // `npm run images:move` runs. Stripped from the map's node list like
    // `text` (see getNodesByMapDao): a frontend fetches them with the single
    // node when its panel opens.
    images: { type: [String], default: [] },
    // A small square thumbnail cut from one of the pictures, drawn as the
    // node's icon instead of its type symbol. Stored like `images`, so only
    // its address rides along on the map's node list. "" (the default)
    // means none.
    iconImage: { type: String, default: "" },
    // A small copy of one of the pictures shown on the map as a picture card
    // under the node, stored like `iconImage`. "" means none; independent of
    // iconImage, so a node can show either or both.
    cardImage: { type: String, default: "" },
    type: { type: String, enum: NODE_TYPES, required: true }, // mandatory: forces the author to categorize every node
    x: Number, // Coordinates for the UI
    y: Number,
    // Where the node sits while it's drawn as a puzzle card — kept apart from
    // x/y because a card is far bigger than an icon, so a spot that suits one
    // crowds (or strands) the other. null means "never placed as a card": a
    // frontend falls back to x/y until the card is first moved.
    cardX: { type: Number, default: null },
    cardY: { type: Number, default: null },
    // A card's own size (canvas units) and text size (px) — null: the
    // default, sized to its text. Shared like cardX/cardY, so every member
    // sees the same cards touch or keep apart.
    cardW: { type: Number, default: null },
    cardH: { type: Number, default: null },
    cardFont: { type: Number, default: null },
    cardShape: { type: String, enum: CARD_SHAPES, default: null },
    // The node's own emoji stays face up and never turns over (no flip to
    // the type's symbol) — a fixed icon of the owner's choosing.
    emojiStill: { type: Boolean, default: false },
    color: String,
    parentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Node",
      default: null,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    isFirstNode: { type: Boolean, default: false },
    mapId: { type: mongoose.Schema.Types.ObjectId, ref: "Map", required: true }, // Map's internal _id, not the public nanoid mapId
    health: { type: Number, default: 100 }, // combat: depleted by attacks from other members
    defeated: { type: Boolean, default: false }, // true once health hits 0 — stays visible, can't be attacked further

    // Weapon nodes: auto-spawned by an attack, one per attack landed. Real
    // Node documents on purpose — they show up in normal listings and
    // counts like any other node; isWeapon is just how a frontend (or you)
    // tells them apart from user-authored ones.
    isWeapon: { type: Boolean, default: false },
    // A weapon or protection node placed by the imitated opponent (the map
    // owner's "Opponent's turn") rather than by its account's own person —
    // so the map and its replay can tell the two sides apart, and so the
    // opponent's move counts as the opponent's last word (abl/finishAbl.ts).
    byOpponent: { type: Boolean, default: false },
    weaponIcon: { type: String, enum: WEAPON_ICONS }, // only set when isWeapon is true
    targetNodeId: { type: mongoose.Schema.Types.ObjectId, ref: "Node", default: null }, // which node this weapon points at

    // Protection nodes: created via POST /:nodeId/protect (abl/attackAbl.ts),
    // same "real Node, tagged so a frontend can tell it apart" shape as a
    // weapon node. While any protection node with isProtection:true and
    // defeated:false points at a given node (protectsNodeId), every attack
    // on that node does 0 damage — see attackNodeAbl's own `blocked` check.
    isProtection: { type: Boolean, default: false },
    protectsNodeId: { type: mongoose.Schema.Types.ObjectId, ref: "Node", default: null }, // which node this shield defends

    // A shield doesn't erase the damage it blocks, it defers it: every hit
    // attackNodeAbl blocks for this protector adds that weapon's damage
    // here instead of applying it to protectsNodeId. Deleting this node
    // releases the whole running total onto protectsNodeId at once (see
    // deleteNodeDao) — "the protected node has its own damage back," per
    // the feature's own ask. Only ever meaningful while isProtection is
    // true; a plain node has no use for it.
    blockedDamage: { type: Number, default: 0 },

    // Packing: folds this node off the canvas, nested inside another node
    // (abl/packAbl.ts). Set only via POST /:nodeId/pack (on the *container*,
    // for one or more member ids at once) and cleared via POST
    // /:memberId/unpack — not a plain PATCH field like symbolOverride, since
    // packing has its own eligibility rule (the member must already be
    // Edge-linked or branch-linked to the container) that a bare PATCH
    // can't enforce. null means "not packed into anything."
    packedIntoNodeId: { type: mongoose.Schema.Types.ObjectId, ref: "Node", default: null },
    // Set by the map's owner on the root of a branch to hide that branch (the
    // node and everything hanging from it) from the map's invited members —
    // see dao/visibilityDao.ts. The owner always sees it.
    hiddenFromMembers: { type: Boolean, default: false },

    // See SIZE_TIERS above for the null-vs-1 contract.
    sizeTier: { type: Number, enum: SIZE_TIERS, default: null },

    // Set only via a map's circle-selection endpoints (abl/circleAbl.ts),
    // never directly through PATCH /api/nodes/:nodeId — it's derived from
    // "is this node in the currently-selected circle," not something a
    // user hand-edits. A frontend's layout/physics loop is expected to
    // treat this as "don't reposition me."
    locked: { type: Boolean, default: false },

    // Manual override of the OutcomeBadge inner symbol — see
    // SYMBOL_OVERRIDES above. Unlike `locked`, this one IS settable through
    // PATCH /api/nodes/:nodeId (by the node's owner, same as text/type).
    symbolOverride: { type: String, enum: SYMBOL_OVERRIDES, default: null },

    // See MANUAL_ZONE_COLORS above — also settable through plain
    // PATCH /api/nodes/:nodeId, same owner-only gating as symbolOverride.
    manualZone: { type: String, enum: MANUAL_ZONE_COLORS, default: null },

    // See NODE_SHAPES above — settable through plain PATCH by the owner.
    shape: { type: String, enum: NODE_SHAPES, default: null },

    // See ZONE_PATTERNS / ZONE_PALETTE above — plain owner-only PATCH fields.
    zonePattern: { type: String, enum: ZONE_PATTERNS, default: null },
    zoneColor: { type: String, enum: ZONE_PALETTE, default: null },
    // How bright the zone's outline is drawn: 0 (no outline) to 1 (full
    // colour). null keeps the default (0.5). Owner-only PATCH, like the two above.
    zoneEdge: { type: Number, min: 0, max: 1, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: any) {
        // nodeId is the public identifier — Mongo's own _id and version key
        // are internal implementation details, not part of the API contract.
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// mapId: every map-load query (getNodesByMapDao, listNodesByMapInternalIdDao,
// countNodesByMapInternalIdDao, ...) filters on this.
NodeSchema.index({ mapId: 1 });
// mapId + hiddenFromMembers: visibilityDao's "does this map hide any branch?"
// check, run on every live event and every map load, answered from the index
// alone instead of reading each of the map's nodes.
NodeSchema.index({ mapId: 1, hiddenFromMembers: 1 });
// parentId: circleAbl.ts's circle detection and the cascadeAfterNodeDeleted
// parentId-clearing update both filter on this unscoped by anything else.
NodeSchema.index({ parentId: 1 });
// targetNodeId: cascadeAfterNodeDeleted's weapon-node cleanup filters on this
// (combined with isWeapon) unscoped by anything else.
NodeSchema.index({ targetNodeId: 1 });
// Compound, matching findActiveProtectorDao's exact filter shape (checked on
// every attack).
NodeSchema.index({ protectsNodeId: 1, isProtection: 1, defeated: 1 });
// packedIntoNodeId: packAbl.ts's countPackedMembersDao counts a container's
// members by this alone, unscoped by map.
NodeSchema.index({ packedIntoNodeId: 1 });
// mapId + createdAt: finishAbl.ts's "whose word was last" (findLatestNodeOnMapDao)
// takes the map's newest node straight from the index instead of sorting
// every node of the map.
NodeSchema.index({ mapId: 1, createdAt: -1, _id: -1 });

export const Node = mongoose.model("Node", NodeSchema);
