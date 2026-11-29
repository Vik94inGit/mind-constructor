// Mirrors src/models/*.ts on the backend. Keep in sync with docs/api-guide.html.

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
  "Title",
  "Question",
  // More study types: what a term means, a worked example, and the gist of a topic.
  "Definition",
  "Example",
  "Summary",
] as const;
export type NodeType = (typeof NODE_TYPES)[number];

// Mirrors Backend's CARD_SHAPES and the card size/text bounds (models/Node.ts).
export const CARD_SHAPES = ["rounded", "square", "round"] as const;
export type CardShape = (typeof CARD_SHAPES)[number];
export const CARD_SIZE_MIN = 40;
export const CARD_SIZE_MAX = 800;
export const CARD_FONT_MIN = 9;
export const CARD_FONT_MAX = 32;

export const WEAPON_ICONS = ["sword", "axe", "spear"] as const;
export type WeaponIcon = (typeof WEAPON_ICONS)[number];

// Manually forces an outcome-type node's OutcomeBadge inner symbol to a
// check or a cross, regardless of what its `type` would normally draw —
// see Node.symbolOverride on the backend. null/absent means "use the
// type's own default symbol." Doesn't apply to "unknown" nodes — they have
// no OutcomeBadge/inner symbol to override.
export const SYMBOL_OVERRIDES = ["check", "cross"] as const;
export type SymbolOverride = (typeof SYMBOL_OVERRIDES)[number];

export const WEAPONS = ["nitpick", "counterpoint", "fatalFlaw"] as const;
export type Weapon = (typeof WEAPONS)[number];

export const WEAPON_INFO: Record<Weapon, { label: string; damage: number }> = {
  nitpick: { label: "Nitpick", damage: 10 },
  counterpoint: { label: "Counterpoint", damage: 25 },
  fatalFlaw: { label: "Fatal flaw", damage: 50 },
};

/** What a hit on an attack heals the node it hit by (attackAbl.ts's RETALIATION_HEAL_AMOUNT). */
export const RETALIATION_HEAL = 10;

// An attack always creates a real content node alongside the damage now —
// every outcome type except "unknown" (mirrors attackAbl.ts's
// ATTACK_NODE_TYPES on the backend, which is the one that actually gets
// enforced) — retaliation in particular is naturally a positive claim
// ("my defense holds"), not just the negative-framed objection types.
export const ATTACK_NODE_TYPES = [
  "Problem",
  "Problematic option",
  "Solution",
  "Option",
  "Success",
  "Fail",
  "Idea",
] as const;
export type AttackNodeType = (typeof ATTACK_NODE_TYPES)[number];

// Reused as-is for protection nodes too — mirrors attackAbl.ts's own
// PROTECT_NODE_TYPES = ATTACK_NODE_TYPES alias.
export const PROTECT_NODE_TYPES = ATTACK_NODE_TYPES;

// Three visual size tiers (100%/115%/130% — see NodeCard's SIZE_MULTIPLIERS
// for the actual scale factors). Mirrors Node.SIZE_TIERS on the backend —
// see its own doc comment there for the null-vs-1 "never touched" contract,
// which every NodeDoc.sizeTier read site here has to respect too (`?? 1`,
// never assume 1 is the same as null).
export const SIZE_TIERS = [1, 2, 3] as const;
export type SizeTier = (typeof SIZE_TIERS)[number];

// A manually-placed zone ring around exactly one node — independent of the
// automatic circle detection (nodeGroups, computed from parentId). Mirrors
// Node.MANUAL_ZONE_COLORS on the backend. null means no manual zone.
export const MANUAL_ZONE_COLORS = ["positive", "negative"] as const;
export type ManualZoneColor = (typeof MANUAL_ZONE_COLORS)[number];

// The node's outline on the canvas — Node.NODE_SHAPES on the backend. null
// (or absent) means the usual circle.
export const NODE_SHAPES = ["circle", "square", "triangle"] as const;
export type NodeShape = (typeof NODE_SHAPES)[number];

// A zone's own look, set on its parent — Node.ZONE_PATTERNS / ZONE_PALETTE on
// the backend. null (or absent) keeps no pattern / the sentiment colour.
// Map.MAP_BACKGROUNDS — the map's canvas, see utils/mapBackground.ts.
export const MAP_BACKGROUNDS = ["dots", "plain", "lined", "dark"] as const;
export type MapBackground = (typeof MAP_BACKGROUNDS)[number];

export const ZONE_PATTERNS = ["dots", "stripes", "grid", "chess"] as const;
export type ZonePattern = (typeof ZONE_PATTERNS)[number];
export const ZONE_PALETTE = ["sand", "sage", "sky", "lavender", "rose", "slate"] as const;
export type ZonePaletteColor = (typeof ZONE_PALETTE)[number];

export interface User {
  _id: string;
  username: string;
  email: string;
  role?: "user" | "admin";
  isBlocked?: boolean;
  /** A throwaway "try without registering" account (see Backend's createDemoSessionAbl) — gates ProtectedRoute's dashboard/home redirect. */
  isDemo?: boolean;
  /** false: the username was picked for them on a first Google sign-in, and the app offers to change it once. */
  usernameConfirmed?: boolean;
}

/** One result of the invite box's search (GET /api/auth/users/search). */
export type UserSearchResult = Pick<User, "_id" | "username">;

export interface MemberColor {
  userId: string;
  color: string;
}

// A circle's own choice of stability, remembered on the Map (not the circle
// itself — circles aren't persisted, they're recomputed fresh from every
// node's parentId whenever needed). Membership is snapshotted at selection
// time. A "circle" is a node with 2+ direct parentId-children — see
// MapPage's nodeGroups for the same grouping, computed client-side.
export interface SelectedCircle {
  rootId: string;
  nodeIds: string[];
}

// Mirrors the MAP_TEMPLATES keys in backend/src/abl/mapAbl.ts — a starting
// node structure createMap can seed instead of an empty canvas. Not stored
// on the map itself (the backend only ever reads it once, at creation), so
// it isn't a field on MapDoc below.
export type MapTemplate = "blank" | "single-problem" | "decision-tree" | "pro-con";

// What a map is for — see MAP_KINDS on the backend. Picked when the map is created.
export const MAP_KINDS = ["problem", "decision", "goal", "retro", "idea", "study"] as const;
export type MapKind = (typeof MAP_KINDS)[number];

export interface MapDoc {
  mapId: string;
  name: string;
  ownerId: string;
  // Both optional now: GET /api (listMaps, the dashboard's own card list)
  // omits the real member list entirely — see mapsDao.ts's own comment —
  // and sends memberCount instead. A single map's full detail (getMap,
  // used once you're actually on that map, or by InviteMemberModal's own
  // on-demand fetch) still carries the real `members`/`memberColors`; a
  // list card never has memberCount undefined, and a full detail response
  // never has members undefined, but nothing here can statically tell the
  // two shapes apart, so both fields stay optional for either caller.
  members?: string[] | { _id: string; username: string }[];
  memberCount?: number;
  /** Members' usernames, and the owner's — sent with the maps list so the dashboard's owner/members buttons open without a follow-up request. Absent on a single map's full detail. */
  memberNames?: string[];
  ownerName?: string | null;
  /** How many nodes the map has — also sent with the maps list, instead of one summary request per card. */
  nodeCount?: number;
  memberColors?: MemberColor[];
  color?: string;
  selectedCircle?: SelectedCircle | null;
  // Inverts combat's own-node rule map-wide: normally you can only attack
  // someone else's node; in discussion mode you can only attack your own
  // (self-critique instead of combat) — see attackAbl.ts server-side.
  // Owner-only to toggle, live, via updateMap — unlike MapTemplate above,
  // this isn't a one-time creation choice.
  discussionMode?: boolean;
  kind?: MapKind | null;
  /** The canvas behind the nodes (Map.background) — null / absent: the dot grid. Owner-only to change. */
  background?: MapBackground | null;
  /** A soft tint over the background (Map.backgroundColor), from the zones' calm palette — null / absent: plain paper. */
  backgroundColor?: ZonePaletteColor | null;
  /** The owner's own wallpaper (Map.backgroundImage): a stored picture's address, or a data URL while it uploads. "" / absent: none. */
  backgroundImage?: string;
  /** How much darker (below 0) or lighter (above 0) the wallpaper is drawn, -100..100 (Map.backgroundShade). 0 / absent: as it is. */
  backgroundShade?: number;
  /** The order the owner chose for the presentation's slides (Map.slideOrder): nodeIds, first slide first. Empty / absent: the automatic order (utils/presentation.ts applySlideOrder). */
  slideOrder?: string[];
  /** The slides the owner left out of the presentation (Map.slideHidden): nodeIds. Empty / absent: every slide shows. */
  slideHidden?: string[];
  /** How many areas the map has (Map.areaCount, 1..5): each a whole canvas, shown one at a time (utils/mapAreas.ts). Absent: 1. */
  areaCount?: number;
  /** When the owner finished the discussion (Map.finishedAt) — null / absent: still open. A finished map takes no new nodes, attacks or shields until reopened. */
  finishedAt?: string | null;
  /** Members other than the owner who agreed to finish (user ids) — see utils/finish.ts. */
  finishAgreedBy?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface NodeUserRef {
  _id: string;
  username: string;
}

export type EdgeSentiment = "positive" | "negative" | "neutral";

// Shape the backend populates onto any Node/Edge ref field it resolves for
// the caller (parentId, targetNodeId, fromNodeId, toNodeId) — a public
// nodeId plus enough to render a preview, deliberately not the same shape
// as NodeUserRef (no _id: internal ids never cross this boundary). See
// utils/nodeType.ts's nodeRefId() for pulling the id back out of one of
// these — idOf() is for NodeUserRef-shaped refs (userId), not this.
export interface EdgeNodeRef {
  nodeId: string;
  text: string;
  type: NodeType;
}

export interface NodeDoc {
  nodeId: string;
  text: string;
  /** Optional short canvas label (see Backend's Node.title). Empty/absent means "none" — the canvas falls back to the start of `text`. Unlike `text` this arrives with the initial node list, no lazy backfill needed. */
  title?: string;
  /** A ghost's prompt (see Backend's Node.prompt): the question shown as the node's placeholder while its text is empty. Arrives with the node list like `title`. */
  prompt?: string;
  /** True while the node has never been written in (see Backend's Node.ghost) — the canvas draws it faded until someone fills it. */
  ghost?: boolean;
  /** Which dot of a picture this node is (see Backend's Node.picture and utils/pictures.ts); null/absent for every other node. */
  picture?: { id: string; kind: string; dot: number; color?: ZonePaletteColor | null } | null;
  /** Optional step number (1..9999) for labeling a process's steps — see Backend's Node.order. null/absent means "not numbered". */
  order?: number | null;
  /** Which round of a leveled template this ghost belongs to (see Backend's Node.level); null/absent for every other node. A later round stays locked until the earlier ones are filled in (utils/templateLevels.ts). */
  level?: number | null;
  /** Which area of the map this node lives on (Node.area): 0 (or absent) is the main one. */
  area?: number;
  type: NodeType;
  x?: number;
  y?: number;
  color?: string;
  // null when there's no parent; also comes back null if the node it
  // pointed at was deleted (see deleteNodeDao's cascade).
  parentId: string | EdgeNodeRef | null;
  userId: NodeUserRef | string;
  isFirstNode?: boolean;
  mapId?: string;
  health: number;
  defeated: boolean;
  isWeapon?: boolean;
  /** A move the map's owner made for the imitated opponent (the opponent's turn, map/SiegePanel.tsx). */
  byOpponent?: boolean;
  weaponIcon?: WeaponIcon;
  targetNodeId?: string | EdgeNodeRef | null;
  // Protection node: true for a real, typed content node created via
  // POST /api/nodes/:nodeId/protect (owner-of-the-target only), same "real
  // Node, tagged so a frontend can tell it apart" shape as isWeapon.
  isProtection?: boolean;
  // Only set when isProtection is true — which node this shield defends.
  // While any protectsNodeId-linked, undefeated protection node exists,
  // every attack on that node does 0 damage (see attackNode's own
  // `blocked` field below).
  protectsNodeId?: string | EdgeNodeRef | null;
  // Only meaningful when isProtection is true — the running total of
  // damage this shield has blocked *instead of* applying it to protectsNodeId
  // (see attackNode's own `protector` field below). Not erased: deleting
  // this node releases the whole total onto protectsNodeId at once.
  blockedDamage?: number;
  // Set once this node has been packed into a container (see
  // PackPickerPanel/packNodes) — null when not packed. A packed node is
  // filtered out of MapPage's own canvas rendering (visibleNodes) but still
  // a real node otherwise; unpack clears this back to null.
  packedIntoNodeId?: string | EdgeNodeRef | null;
  // See SIZE_TIERS above — null (not 1) means "never touched."
  sizeTier?: SizeTier | null;
  // True while this node is a member of the map's currently-*chosen* circle
  // (see SelectedCircle) — set/cleared server-side only, via the circle
  // select/deselect endpoints, never directly editable. A node that's in
  // some circle but not this flag is the "unchosen" case: free to drift
  // (see NodeCard's chaotic-drift rendering).
  locked?: boolean;
  // Manual override of this node's OutcomeBadge inner symbol — see
  // SYMBOL_OVERRIDES above. Owner-editable via PATCH, same as text/type.
  symbolOverride?: SymbolOverride | null;
  // A manually-placed zone ring around just this node — see
  // MANUAL_ZONE_COLORS above. Owner-editable via PATCH, same as
  // symbolOverride; independent of (and drawn alongside, if both apply)
  // MapPage's own automatic nodeGroups zones.
  manualZone?: ManualZoneColor | null;
  /** The node's outline (Node.shape) — null / absent is the usual circle. */
  shape?: NodeShape | null;
  /** A circle parent's zone pattern (Node.zonePattern) — null / absent: none. */
  zonePattern?: ZonePattern | null;
  /** A circle parent's zone colour from the calm palette (Node.zoneColor) — null / absent: the sentiment colour. */
  zoneColor?: ZonePaletteColor | null;
  /** How bright the zone's outline is, 0..1 (Node.zoneEdge) — null / absent: the default, a soft 0.25. */
  zoneEdge?: number | null;
  /** Where the node sits while drawn as a puzzle card (Node.cardX/cardY), apart from the icon's x/y. null / absent: never placed as a card, so it sits at x/y. */
  cardX?: number | null;
  cardY?: number | null;
  /** A card's own size in canvas units (Node.cardW/cardH) — null / absent: sized to its text. */
  cardW?: number | null;
  cardH?: number | null;
  /** A card's text size, px (Node.cardFont) — null / absent: the default. */
  cardFont?: number | null;
  /** A card's outline (Node.cardShape) — null / absent: rounded. */
  cardShape?: CardShape | null;
  /** Ignored now: a node's own emoji always stays face up and never turns over (Node.emojiStill). */
  emojiStill?: boolean;
  /** Set by the map owner on the root of a branch hidden from invited members — see Node.hiddenFromMembers on the backend. */
  hiddenFromMembers?: boolean;
  /** Optional emoji — replaces the node's icon outright, never flipping to the type's symbol. See Backend's Node.emoji. "" / absent = none. */
  emoji?: string;
  /** A small square thumbnail drawn as the node's icon (Node.iconImage); "" or absent means none. */
  iconImage?: string;
  /** A small copy of one of the pictures shown as a picture card on the map (Node.cardImage); "" or absent means none. Independent of iconImage. */
  cardImage?: string;
  /** Pictures attached to the node (stored pictures' /api/images/… addresses, or older data URLs; see utils/images.ts imageSrc) — see Node.images on the backend. Absent on the map's node list, which leaves them out like `text`; fetched with the single node when its panel opens. */
  images?: string[];
  /** Name of the zone this node is the parent of — see Node.zoneName on the backend. */
  zoneName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface EdgeDoc {
  edgeId: string;
  mapId: string;
  // null when the node this pointed at was deleted out from under the edge —
  // the populate comes back empty instead of a string id or a ref object.
  fromNodeId: string | EdgeNodeRef | null;
  toNodeId: string | EdgeNodeRef | null;
  sentiment: EdgeSentiment;
  userId: NodeUserRef | string;
}

/** A drawn separator line — a polyline of canvas points (see Backend's Line model). */
export interface LineDoc {
  lineId: string;
  mapId?: string;
  userId: NodeUserRef | string;
  points: { x: number; y: number }[];
  createdAt?: string;
}

export interface Attack {
  weapon: Weapon;
  damage: number;
  attackerId: { _id: string; username: string } | string;
  createdAt: string;
}

/** One kept change in a discussion (GET /api/:mapId/history, Backend's NodeRevision): an edit of what a node says, or its deletion. */
export interface NodeRevisionDoc {
  revisionId: string;
  nodeId: string;
  userId: { _id: string; username: string } | string;
  action: "edit" | "delete";
  before: { text: string; title: string; type: string };
  after: { text: string; title: string; type: string } | null;
  createdAt: string;
}

/** One attack on a map, oldest first (GET /api/:mapId/attacks) — what the replay rebuilds health from. */
export interface MapAttack {
  targetNodeId: string;
  weapon: Weapon;
  damage: number;
  blocked: boolean;
  byOpponent: boolean;
  createdAt: string;
}

export interface AttackIndicator {
  nodeId: string;
  incomingNegativeEdges: number;
  weapon: WeaponIcon;
}

export interface ApiError {
  success: false;
  error: string;
  readyAt?: string;
}

// A user's own dashboard folder (see the backend's models/Folder.ts). Only
// its owner ever sees it. mapIds are public mapIds; one may name a map the
// user can no longer see, which the dashboard simply leaves out.
export interface FolderDoc {
  folderId: string;
  name: string;
  mapIds: string[];
}
