import type { QuizMarks } from "../utils/quiz";
import { apiRequest } from "./client";
import * as offline from "../offline/sync";
import type { ReadingMode } from "../utils/readingMode";
import type { NodeDisplay } from "../utils/nodeDisplay";
import type { ZoneDisplay } from "../utils/zoneDisplay";
import type { CardFills } from "../utils/cardFill";
import type { ZoneLayouts } from "../utils/zoneLayout";
import type { TypeEmoji } from "../utils/emojiFace";
import type { CheckIn, CheckIns, Feelings } from "../utils/feeling";

// The signed-in user's own state on the server (Backend: /api/state), so they
// pick up on any device where they left off.

export interface Preferences {
  theme?: "light" | "dark";
  language?: "en" | "cs" | "uk" | "ru";
  readingMode?: ReadingMode;
  compactView?: boolean;
  /** Emoji face up on nodes that have one; false (the default): symbols first (utils/emojiFace.ts). */
  emojiUp?: boolean;
  /** How strongly quiet nodes fade, 0..100 (utils/nodeFade.ts); unset: the app's own choice. */
  nodeFade?: number;
  /** Whether the ring of quick-add ghosts comes up by itself (utils/offerGhosts.ts); unset: it does. */
  offerGhosts?: boolean;
  /** The user's own emoji per node type. */
  typeEmoji?: TypeEmoji;
  /** Every tool on screen (utils/moreTools.ts); false for a new account, unset (on) for older ones. */
  moreTools?: boolean;
}

export interface MapViewState {
  nodeDisplay?: NodeDisplay;
  zoneDisplay?: ZoneDisplay;
  /** How zones are drawn, per parent and ("*") for the whole map (see utils/zoneLayout.ts). */
  zoneLayout?: ZoneLayouts;
  cardFills?: CardFills;
  /** The viewer's own feeling per node (utils/feeling.ts). */
  feelings?: Feelings;
  /** The viewer's own Quiz me mark per node (utils/quiz.ts). */
  quizMarks?: QuizMarks;
  /** How the viewer felt about this map before and after thinking it through. */
  checkIn?: CheckIn | null;
  /** Locked puzzle pieces' nodeIds. */
  blockLocks?: string[];
  /** Puzzle pieces taken out of their puzzle (see utils/pieceDetach.ts). */
  detachedPieces?: string[];
  /** The canvas point that was in the middle of the screen. */
  center?: { x: number; y: number } | null;
  selectedNodeId?: string | null;
}

export type DraftKind = "think" | "textSplit";

export async function getUserState(): Promise<{ preferences: Preferences; lastMapId: string | null }> {
  const res = await apiRequest<{ success: boolean; preferences: Preferences; lastMapId: string | null }>("/api/state");
  return { preferences: res.preferences ?? {}, lastMapId: res.lastMapId ?? null };
}

export async function savePreferences(preferences: Preferences): Promise<Preferences> {
  const res = await apiRequest<{ success: boolean; preferences: Preferences }>("/api/state/preferences", {
    method: "PATCH",
    body: preferences,
    offline: {
      merge: true,
      quiet: true,
      optimistic: async () => {
        let merged = preferences;
        await offline.patchCached<{ preferences?: Preferences }>("/api/state", (prev) => {
          merged = { ...prev.preferences, ...preferences };
          return { ...prev, preferences: merged };
        });
        return { success: true, preferences: merged };
      },
    },
  });
  return res.preferences;
}

export async function getMapViewState(mapId: string): Promise<MapViewState | null> {
  const res = await apiRequest<{ success: boolean; view: MapViewState | null }>(`/api/state/maps/${mapId}`);
  return res.view;
}

/** Saves the given fields (an empty object just marks the map as the last one opened). */
export async function saveMapViewState(mapId: string, fields: MapViewState): Promise<void> {
  await apiRequest(`/api/state/maps/${mapId}`, {
    method: "PATCH",
    body: fields,
    offline: {
      merge: true,
      quiet: true,
      optimistic: async () => {
        await offline.upsertCached<{ success: boolean; view: MapViewState | null }>(
          `/api/state/maps/${mapId}`,
          { success: true, view: null },
          (prev) => ({ ...prev, view: { ...prev.view, ...fields } }),
        );
        await offline.patchCached<{ lastMapId?: string | null }>("/api/state", (prev) => ({ ...prev, lastMapId: mapId }));
        if (fields.checkIn !== undefined) {
          await offline.patchCached<{ checkIns?: CheckIns }>("/api/state/check-ins", (prev) => {
            const checkIns = { ...prev.checkIns };
            if (fields.checkIn) checkIns[mapId] = fields.checkIn;
            else delete checkIns[mapId];
            return { ...prev, checkIns };
          });
        }
        return undefined;
      },
    },
  });
}

/** The user's check-in on every map that has one, for the dashboard. */
export async function getCheckIns(): Promise<CheckIns> {
  const res = await apiRequest<{ success: boolean; checkIns: CheckIns }>("/api/state/check-ins");
  return res.checkIns ?? {};
}

export async function getDraft(kind: DraftKind): Promise<{ data: unknown; clientUpdatedAt: number } | null> {
  const res = await apiRequest<{ success: boolean; draft: { data: unknown; clientUpdatedAt: number } | null }>(
    `/api/state/drafts/${kind}`,
  );
  return res.draft;
}

export async function saveDraft(kind: DraftKind, data: unknown, clientUpdatedAt: number): Promise<void> {
  await apiRequest(`/api/state/drafts/${kind}`, {
    method: "PATCH",
    body: { data, clientUpdatedAt },
    offline: {
      merge: true,
      quiet: true,
      optimistic: async () => {
        await offline.setCached(`/api/state/drafts/${kind}`, { success: true, draft: { data, clientUpdatedAt } });
        return undefined;
      },
    },
  });
}

export async function deleteDraft(kind: DraftKind): Promise<void> {
  await apiRequest(`/api/state/drafts/${kind}`, {
    method: "DELETE",
    offline: {
      quiet: true,
      optimistic: async () => {
        await offline.setCached(`/api/state/drafts/${kind}`, { success: true, draft: null });
        return undefined;
      },
    },
  });
}
