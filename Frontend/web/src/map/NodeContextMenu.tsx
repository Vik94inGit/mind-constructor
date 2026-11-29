import { useRef, useState } from "react";
import { useI18n } from "../i18n/I18nContext";
import { NODE_TYPES } from "../types";
import type { NodeType } from "../types";
import { ZONE_LAYOUTS, zoneLayoutLabel } from "../utils/zoneLayout";
import type { ZoneLayout } from "../utils/zoneLayout";
import type { ZonePaletteColor, ZonePattern } from "../types";
import { ZoneMenuBody } from "./ZoneMenuBody";
import type { ZoneStylePatch } from "./ZoneMenuBody";
import { ZONE_MODES } from "../utils/zoneDisplay";
import { FEELINGS, FEELING_EMOJI } from "../utils/feeling";
import type { Feeling } from "../utils/feeling";
import type { ZoneMode } from "../utils/zoneDisplay";
import { useDismiss } from "../hooks/useDismiss";

/** One of the node's links, as a row in the "Remove links" submenu. */
export interface NodeLinkItem {
  key: string;
  label: string;
  onRemove: () => void;
}

interface Props {
  x: number;
  y: number;
  /**
   * Anyone sees Open and Select; the owner also sees Create/Edit/Change
   * type/Cut/Delete, and the rest under More (docs/gestures/node-menu-crud.md). canAttack already folds
   * ownership in on its own (see MapPage's canAttackNode, which mirrors
   * attackAbl.ts's own-node rule — an attack always lands on your own node) —
   * so isOwner and canAttack are true together on your own node, showing
   * Attack alongside the owner actions instead of only ever replacing them.
   */
  isOwner: boolean;
  canAttack: boolean;
  /** The node's own current type — used to highlight it in the Change type submenu. */
  nodeType: NodeType;
  onCreate: () => void;
  /** Opens the node's panel on Info — for anyone, owner or not (Read). */
  onOpen: () => void;
  /** Owner only: opens the full node panel — distinct from the canvas's own
   *  inline editor (double-click), which stays untouched. */
  onEdit: () => void;
  /** Select mode with this node alone picked — for anyone. */
  onSelect: () => void;
  onChangeType: (type: NodeType) => void;
  onDelete: () => void;
  /** Owner only: copies the node with its whole branch, then removes it (docs/gestures/cut-nodes.md). */
  onCut?: () => void;
  onChoose: () => void;
  onAttack: () => void;
  /** Owner only, a node with text to cut up: "Split into nodes" (map/TextToNodesModal.tsx's split mode). */
  onSplit?: () => void;
  /** Owner only: this node is locked (utils/blockLock.ts) — the menu offers Unlock instead of Lock. */
  blockLocked?: boolean;
  onToggleBlockLock?: () => void;
  /** Owner only, puzzle cards only: taking it out of its puzzle on demand, or putting it back. */
  puzzle?: {
    detached: boolean;
    /** Part of an assembled puzzle right now (clicked together with another piece). */
    assembled: boolean;
    onDetach: () => void;
    onTakeApart: () => void;
    onAttach: () => void;
  };
  /** Owner only: the node's links (to its parent, its children, link edges), each removable on its own. */
  links?: NodeLinkItem[];
  onRemoveAllLinks?: () => void;
  /** A parent only: how its branch draws zones — its own choice, or null when it follows the map. */
  zoneLayout?: { value: ZoneLayout | null; onPick: (layout: ZoneLayout | null) => void };
  /** A parent you own: its zone's pattern, colour and edge brightness, shown under the layouts in the Zones submenu. */
  zoneStyle?: {
    pattern: ZonePattern | null;
    color: ZonePaletteColor | null;
    edge: number | null;
    autoColor: string;
    /** Palette colours other members' zones already wear, each with who has it — one person, one colour. */
    taken?: Partial<Record<ZonePaletteColor, string>>;
    onChange: (patch: ZoneStylePatch) => void;
  };
  /** A zone's parent: how this viewer reads the zone — the same views as the zone's own menu. */
  zoneView?: { value: ZoneMode | null; onPick: (mode: ZoneMode | null) => void };
  /** The viewer's own feeling about the node (utils/feeling.ts) — for anyone, owner or not. */
  feeling?: { value: Feeling | undefined; onPick: (feeling: Feeling | null) => void };
  /** How many nodes are on the app's clipboard; with onPasteNodes, 0 hides "Paste N nodes here". */
  pasteCount?: number;
  /** Pastes the copied nodes beside this node. */
  onPasteNodes?: () => void;
  /** Pastes whatever text was copied last as a note hanging from this node (hooks/usePasteText.ts). */
  onPasteText?: () => void;
  /** Opens this node's zone's text as one document. Unset when the node is in no zone. */
  onExtractText?: () => void;
  onClose: () => void;
}

// Fixed to the viewport (not the canvas) at the click point, like a native
// context menu — the canvas scrolls independently, so canvas-relative
// coordinates would drift away from the cursor as soon as anyone scrolled.
export function NodeContextMenu({
  x,
  y,
  isOwner,
  canAttack,
  nodeType,
  onCreate,
  onOpen,
  onEdit,
  onSelect,
  onChangeType,
  onDelete,
  onCut,
  onChoose,
  onAttack,
  onSplit,
  onClose,
  blockLocked = false,
  onToggleBlockLock,
  puzzle,
  links = [],
  onRemoveAllLinks,
  zoneLayout,
  zoneStyle,
  zoneView,
  feeling,
  pasteCount = 0,
  onPasteNodes,
  onPasteText,
  onExtractText,
}: Props) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement | null>(null);
  // A one-level drill-down (root actions <-> the type list) instead of a
  // native-style flyout submenu — simpler to keep on-screen at every click
  // position, and this menu only ever needs the one extra level.
  const [mode, setMode] = useState<"root" | "more" | "type" | "links" | "zones" | "feeling">("root");

  // The node's own actions (create, open, change, select, cut, delete) stay on
  // the first level; everything else waits under "More ›"
  // (docs/gestures/node-menu-crud.md). Each submenu's Back goes to the level
  // it was opened from.
  const parentOf = (m: typeof mode): typeof mode => (m === "type" || m === "more" ? "root" : "more");

  useDismiss(ref, onClose, {
    // Escape backs out of a submenu first, same as most drill-down menus;
    // only Escape on the first level (or a press outside) actually closes.
    onEscape: () => (mode !== "root" ? setMode(parentOf(mode)) : onClose()),
  });

  const showLinks = isOwner && links.length > 0;
  const puzzleItemCount = !puzzle ? 0 : puzzle.detached ? 1 : puzzle.assembled ? 2 : 0;
  const moreItemCount =
    (isOwner ? 1 + (onSplit ? 1 : 0) + (showLinks ? 1 : 0) + (onToggleBlockLock ? 1 : 0) + puzzleItemCount : 0) +
    (feeling ? 1 : 0) +
    (zoneLayout ? 1 : 0) +
    (onPasteNodes && pasteCount > 0 ? 1 : 0) +
    (onPasteText ? 1 : 0) +
    (onExtractText ? 1 : 0);
  const rootItemCount =
    1 + // Open
    1 + // Select
    (isOwner ? 4 + (onCut ? 1 : 0) : 0) + // Create branch, Edit, Change type, Delete (+ Cut)
    (moreItemCount > 0 ? 1 : 0) +
    (canAttack ? 1 : 0);

  // Keep the menu on-screen even when the click was near an edge. Wider in
  // type mode — some locales' longer type names (e.g. Czech "Problematická
  // varianta") wrap inside the root menu's normal 168px.
  const MENU_W = mode === "type" || mode === "feeling" ? 220 : mode === "links" || mode === "zones" ? 260 : 180;
  const ITEM_H = 34;
  const linkItemCount = links.length + (onRemoveAllLinks && links.length > 1 ? 1 : 0);
  const itemCount =
    mode === "type"
      ? NODE_TYPES.length + 1
      : mode === "more"
        ? moreItemCount + 1
      : mode === "feeling"
        ? FEELINGS.length + 2
      : mode === "links"
        ? linkItemCount + 1
        : mode === "zones"
          ? ZONE_LAYOUTS.length + 3 + (zoneView ? ZONE_MODES.length + 2 : 0) + (zoneStyle ? 6 : 0)
          : rootItemCount;
  const MENU_H = itemCount * ITEM_H + 10;
  const left = Math.min(x, window.innerWidth - MENU_W - 8);
  const top = Math.max(8, Math.min(y, window.innerHeight - MENU_H - 8));

  const item = "block w-full cursor-pointer rounded-[6px] px-[0.6rem] py-[0.45rem] text-left text-[0.85rem] text-ink hover:bg-surface-2";
  const itemDanger = "block w-full cursor-pointer rounded-[6px] px-[0.6rem] py-[0.45rem] text-left text-[0.85rem] text-danger hover:bg-surface-2";
  const itemActive = "block w-full cursor-pointer rounded-[6px] px-[0.6rem] py-[0.45rem] text-left text-[0.85rem] font-semibold text-accent bg-surface-2";
  const back = (
    <button className={item} onClick={() => setMode(parentOf(mode))}>
      ‹ {t.ui.contextMenu.back}
    </button>
  );
  /** A row that does its thing and closes the menu. */
  const act = (fn: () => void) => () => {
    fn();
    onClose();
  };

  return (
    <div
      ref={ref}
      // Scrolls inside itself when it's taller than the room below it (its
      // zone section can be long), so a phone screen never cuts it off.
      className="fixed z-[60] flex min-w-[160px] flex-col gap-[0.15rem] overflow-y-auto overscroll-contain rounded-card border border-line bg-surface p-[0.35rem] shadow-card"
      style={{ left, top, maxHeight: window.innerHeight - top - 8 }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {mode === "root" && (
        <>
          {isOwner && (
            <button className={item} onClick={onCreate}>
              {t.ui.contextMenu.createBranch}
            </button>
          )}
          <button className={item} onClick={onOpen}>
            {t.ui.contextMenu.open}
          </button>
          {isOwner && (
            <>
              <button className={item} onClick={onEdit}>
                {t.ui.contextMenu.edit}
              </button>
              <button className={item} onClick={() => setMode("type")}>
                {t.ui.contextMenu.changeType} ›
              </button>
            </>
          )}
          <button className={item} onClick={onSelect}>
            {t.ui.contextMenu.select}
          </button>
          {isOwner && onCut && (
            <button className={item} onClick={onCut}>
              {t.ui.clipboard.cut}
            </button>
          )}
          {isOwner && (
            <button className={itemDanger} onClick={onDelete}>
              {t.ui.contextMenu.delete}
            </button>
          )}
          {moreItemCount > 0 && (
            <button className={item} onClick={() => setMode("more")}>
              {t.ui.contextMenu.more} ›
            </button>
          )}
          {canAttack && (
            <button className={itemDanger} onClick={onAttack}>
              {t.ui.contextMenu.attack}
            </button>
          )}
        </>
      )}
      {mode === "more" && (
        <>
          {back}
          {isOwner && (
            <button className={item} onClick={onChoose}>
              {t.ui.contextMenu.choose}
            </button>
          )}
          {isOwner && onSplit && (
            <button className={item} onClick={act(onSplit)}>
              {t.ui.textNodes.splitEntry}
            </button>
          )}
          {showLinks && (
            <button className={item} onClick={() => setMode("links")}>
              {t.ui.contextMenu.unlink} ›
            </button>
          )}
          {isOwner && onToggleBlockLock && (
            <button className={item} onClick={act(onToggleBlockLock)}>
              {blockLocked ? `🔓 ${t.ui.display.unlockBlock}` : `🔒 ${t.ui.display.lockBlock}`}
            </button>
          )}
          {isOwner && puzzle?.detached && (
            <button className={item} onClick={act(puzzle.onAttach)}>
              🧩 {t.ui.display.attachPiece}
            </button>
          )}
          {isOwner && puzzle && !puzzle.detached && puzzle.assembled && (
            <>
              <button className={item} onClick={act(puzzle.onDetach)}>
                ✂️ {t.ui.display.detachPiece}
              </button>
              <button className={item} onClick={act(puzzle.onTakeApart)}>
                🧱 {t.ui.display.takePuzzleApart}
              </button>
            </>
          )}
          {feeling && (
            <button className={item} onClick={() => setMode("feeling")}>
              {feeling.value ? `${FEELING_EMOJI[feeling.value]} ` : ""}
              {t.ui.feelings.label} ›
            </button>
          )}
          {zoneLayout && (
            <button className={item} onClick={() => setMode("zones")}>
              {t.ui.contextMenu.zones} ›
            </button>
          )}
          {onPasteNodes && pasteCount > 0 && (
            <button className={item} onClick={act(onPasteNodes)}>
              {t.ui.clipboard.pasteHere(pasteCount)}
            </button>
          )}
          {onPasteText && (
            <button className={item} onClick={act(onPasteText)}>
              {t.ui.clipboard.pasteText}
            </button>
          )}
          {onExtractText && (
            <button className={item} title={t.ui.node.extractTextTitle} onClick={act(onExtractText)}>
              {t.ui.node.extractText}
            </button>
          )}
        </>
      )}
      {mode === "links" && (
        <>
          {back}
          {links.map((l) => (
            <button
              key={l.key}
              className={`${item} truncate`}
              title={l.label}
              onClick={act(l.onRemove)}
            >
              ✂️ {l.label}
            </button>
          ))}
          {onRemoveAllLinks && links.length > 1 && (
            <button className={itemDanger} onClick={act(onRemoveAllLinks)}>
              {t.ui.contextMenu.unlinkAll}
            </button>
          )}
        </>
      )}
      {mode === "zones" && zoneLayout && (
        <>
          {back}
          {/* The same body as the zone's own right-click / long-press menu. */}
          <ZoneMenuBody
            idPrefix="node-menu-zone"
            view={zoneView}
            layout={zoneLayout}
            style={zoneStyle}
            onPicked={onClose}
          />
        </>
      )}
      {mode === "feeling" && feeling && (
        <>
          {back}
          {FEELINGS.map((f) => (
            <button
              key={f}
              className={f === feeling.value ? itemActive : item}
              aria-pressed={f === feeling.value}
              onClick={act(() => feeling.onPick(f === feeling.value ? null : f))}
            >
              <span aria-hidden="true">{FEELING_EMOJI[f]}</span> {t.ui.feelings.names[f]}
            </button>
          ))}
          {feeling.value && (
            <button className={item} onClick={act(() => feeling.onPick(null))}>
              {t.ui.feelings.none}
            </button>
          )}
        </>
      )}
      {mode === "type" && (
        <>
          {back}
          {NODE_TYPES.map((ty) => (
            <button
              key={ty}
              className={ty === nodeType ? itemActive : item}
              onClick={act(() => {
                if (ty !== nodeType) onChangeType(ty);
              })}
            >
              {t.ui.types[ty]}
            </button>
          ))}
        </>
      )}
    </div>
  );
}
