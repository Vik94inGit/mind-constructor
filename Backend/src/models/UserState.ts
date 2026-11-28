import mongoose from "mongoose";

// Where a user left off, kept on the server so it follows them from device
// to device: their own display preferences, the map they last had open,
// how each map looks to them, and unfinished drafts. Never shared with
// anyone else — every document here belongs to one user.

export const THEMES = ["light", "dark"] as const;
export const LANGUAGES = ["en", "cs", "uk", "ru"] as const;
export const READING_MODES = ["puzzle", "mixed", "iconText", "actual"] as const;
export const ZONE_MODES = [...READING_MODES, "dots"] as const;
// How zones are drawn — per parent, and under "*" for the whole map (see the frontend's utils/zoneLayout.ts).
export const ZONE_LAYOUTS = ["zones", "nested", "none"] as const;
// How a thought feels to the one looking at it (MapViewState.feelings) and
// how they felt about the map before and after thinking it through (checkIn).
export const FEELINGS = [
  "worried",
  "anxious",
  "scared",
  "sad",
  "angry",
  "frustrated",
  "confused",
  "tired",
  "curious",
  "hopeful",
  "excited",
  "happy",
  "proud",
  "grateful",
  "calm",
  "relieved",
] as const;
// What the viewer last said about a card in Quiz me (MapViewState.quizMarks; the frontend's utils/quiz.ts).
export const QUIZ_MARKS = ["notYet", "shaky", "know"] as const;
export const CHECK_IN_STRENGTH_MIN = 1;
export const CHECK_IN_STRENGTH_MAX = 5;
export const DRAFT_KINDS = ["think", "textSplit"] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];

// One per user: preferences that apply everywhere, and the last map opened.
const UserStateSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    preferences: {
      _id: false,
      theme: { type: String, enum: THEMES },
      language: { type: String, enum: LANGUAGES },
      readingMode: { type: String, enum: READING_MODES },
      compactView: { type: Boolean },
      // Emoji face up on nodes that have one (their own, or their type's from typeEmoji); false or unset: the type's symbol up.
      emojiUp: { type: Boolean },
      // How strongly quiet nodes fade on the canvas, 0 (not at all) to 100 (the full fade); unset: the app's own choice.
      nodeFade: { type: Number, min: 0, max: 100 },
      // The old name for emojiUp, from when emoji first was the default and saved for everyone; no longer read.
      emojiFirst: { type: Boolean },
      // Whether the ring of quick-add ghosts comes up by itself round each node
      // opened (the frontend's utils/offerGhosts.ts); unset: it does.
      offerGhosts: { type: Boolean },
      // The user's own emoji for each node type (type -> emoji), over the app's defaults.
      typeEmoji: { type: mongoose.Schema.Types.Mixed },
      // Every tool on screen (the frontend's utils/moreTools.ts). A new
      // account starts with false (authAbl.ts startSimple), so it sees only
      // the basics; unset (accounts from before the switch) keeps every tool.
      moreTools: { type: Boolean },
    },
    lastMapId: { type: String, default: null }, // public mapId
  },
  { timestamps: true },
);
export const UserState = mongoose.model("UserState", UserStateSchema);

// One per user per map: how that map looks to them, and where they were on it.
const MapViewStateSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    mapId: { type: String, required: true }, // public mapId
    nodeDisplay: { type: mongoose.Schema.Types.Mixed, default: {} }, // nodeId -> reading mode
    zoneDisplay: { type: mongoose.Schema.Types.Mixed, default: {} }, // zone root nodeId -> zone mode
    zoneLayout: { type: mongoose.Schema.Types.Mixed, default: {} }, // parent nodeId (or "*": the whole map) -> zone layout
    cardFills: { type: mongoose.Schema.Types.Mixed, default: {} }, // nodeId -> #rrggbb
    feelings: { type: mongoose.Schema.Types.Mixed, default: {} }, // nodeId -> feeling, this viewer's own
    quizMarks: { type: mongoose.Schema.Types.Mixed, default: {} }, // nodeId -> QUIZ_MARKS, this viewer's own
    // { before, after }: each { feeling, strength 1-5, at (ms) } or null
    checkIn: { type: mongoose.Schema.Types.Mixed, default: null },
    blockLocks: { type: [String], default: [] }, // locked puzzle pieces' nodeIds
    detachedPieces: { type: [String], default: [] }, // puzzle pieces taken out of their puzzle
    center: { type: { _id: false, x: Number, y: Number }, default: null }, // canvas point in the middle of the screen
    selectedNodeId: { type: String, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: any) {
        delete ret._id;
        delete ret.__v;
        delete ret.userId;
        return ret;
      },
    },
  },
);
// Every lookup is one user's view of one map; deleteMapDao drops a map's views.
MapViewStateSchema.index({ userId: 1, mapId: 1 }, { unique: true });
MapViewStateSchema.index({ mapId: 1 });
export const MapViewState = mongoose.model("MapViewState", MapViewStateSchema);

// One per user per kind: an unfinished "Think it through" or "Text → map".
const DraftSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: DRAFT_KINDS, required: true },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
    // When the device that saved it last changed it (ms) — lets a device
    // holding its own copy tell which one is newer.
    clientUpdatedAt: { type: Number, required: true },
  },
  { timestamps: true },
);
DraftSchema.index({ userId: 1, kind: 1 }, { unique: true });
export const Draft = mongoose.model("Draft", DraftSchema);
