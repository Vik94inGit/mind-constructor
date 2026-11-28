import { DeletedMenu } from "./DeletedMenu";
import type { DeletedEntry } from "../hooks/useDeletedNodes";
import { useRef, useState } from "react";
import { useDismiss } from "../hooks/useDismiss";
import { PictureIcon } from "./PicturePicker";
import type { TypeEmoji } from "../utils/emojiFace";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n/I18nContext";
import { ThemeToggle } from "../components/ThemeToggle";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { AddMenu } from "./AddMenu";
import { DisplayMenu } from "./DisplayMenu";
import { PictureCropDialog } from "./PictureCropDialog";
import { cropImage, pictureBlob } from "../utils/images";
import { NodeSearch } from "./NodeSearch";
import { useMoreTools } from "../hooks/useMoreTools";
import { MoreToolsSwitch } from "../components/MoreToolsSwitch";
import type { MapBackground, NodeDoc, NodeType, ZonePaletteColor } from "../types";
import type { ZoneLayout } from "../utils/zoneLayout";

// Which commit this build is (Vercel fills VITE_VERCEL_GIT_COMMIT_SHA in on
// every deploy), shown small under the theme toggle so it's easy to tell
// whether a deploy has reached the browser. Empty in local builds.
const BUILD = (import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7);

interface Props {
  /** A demo session has exactly the one map it was seeded with — no way back to a dashboard. */
  isDemo: boolean;
  isOwner: boolean;
  isDiscussionMode: boolean;
  /** Offline: battle mode is paused and can't be switched (see MapPage). */
  offline?: boolean;
  /** Show the full cluster; false collapses it to a single "⋮" while a node's quick-add ring is up. */
  expanded: boolean;
  onExpand: () => void;
  moveMode: boolean;
  onToggleMove: () => void;
  /** Select mode (docs/gestures/select-mode.md): taps only pick nodes. */
  selectMode?: boolean;
  onToggleSelect?: () => void;
  /** Drawing a separator line (see DrawLineBar). */
  drawMode: boolean;
  onToggleDraw: () => void;
  compact: boolean;
  onToggleCompact: () => void;
  emojiFirst: boolean;
  nodeFade?: number;
  onNodeFade?: (fade: number, save: boolean) => void;
  onToggleEmojiFirst: () => void;
  /** "Offer ghosts" — see DisplayMenu. */
  offerGhosts?: boolean;
  onToggleOfferGhosts?: () => void;
  /** The viewer's own emoji per type — see DisplayMenu. */
  typeEmoji?: TypeEmoji;
  onTypeEmoji?: (type: NodeType, emoji: string | null) => void;
  /** How the whole map draws its zones — see DisplayMenu. */
  zoneLayout?: ZoneLayout;
  onPickZoneLayout?: (layout: ZoneLayout) => void;
  /** The map's canvas — see DisplayMenu. onPickBackground only for the map's owner. */
  background?: MapBackground | null;
  onPickBackground?: (background: MapBackground) => void;
  backgroundColor?: ZonePaletteColor | null;
  onPickBackgroundColor?: (color: ZonePaletteColor | null) => void;
  backgroundImage?: string;
  /** A picture (already cut to the part the owner chose) to upload, or null to remove it. */
  onPickBackgroundImage?: (file: Blob | null) => void;
  backgroundShade?: number;
  onPickBackgroundShade?: (shade: number, save: boolean) => void;
  /** Node search (see NodeSearch). */
  nodes: NodeDoc[];
  onLoadTexts: () => Promise<void>;
  onSearchMatches: (ids: Set<string> | null) => void;
  onPickSearchResult: (nodeId: string) => void;
  /** Node types picked in the search (empty = all); the rest dim. */
  nodeTypeFilter: NodeType[];
  onNodeTypeFilter: (types: NodeType[]) => void;
  onToggleMapMode: () => void;
  /** Discussion mode: opens the opponent's turn (see SiegePanel). */
  onOpponentTurn?: () => void;
  /** Ending the discussion (see utils/finish.ts): the owner's Finish, or another member's agree toggle. Absent: no button. */
  finish?: { title: string; pressed: boolean; muted: boolean; onClick: () => void };
  /** Opens the discussion's history of changes (map/HistoryPanel.tsx). */
  onHistory?: () => void;
  /** Demo sessions only: leave the demo (log out) to log in or register. */
  onExitDemo: () => void;
  onInvite: () => void;
  onCreateNode: () => void;
  onCreateCircle: () => void;
  /** Opens "Draw a picture" (map/PicturePicker.tsx), the picture going in the middle of the view. */
  onDrawPicture: () => void;
  onCopyMap: () => void;
  onPaste: () => void;
  onExportText: () => void;
  /** Deletes the whole map (owner only — see AddMenu). */
  onDeleteMap: () => void;
  /** Enters presentation mode (see MapPage's own presenting/PresentationOverlay) — offered from the display (layers icon) menu below. Not owner-gated — anyone viewing a map should be able to self-present it. */
  onPresent: () => void;
  /** Starts Quiz me (hooks/useQuiz.ts) — in the same display menu, under Presentation. */
  onQuiz?: () => void;
  /** Puts the last move back (hooks/useMoveUndo.ts); the button greys out with nothing to undo. */
  onUndo?: () => void;
  onTimeLapse?: () => void;
  canUndo?: boolean;
  /** What was deleted on this map since it was opened (hooks/useDeletedNodes), each to put back. */
  deletedEntries?: DeletedEntry[];
  onRestoreDeleted?: (id: number) => void;
  /** Computer mode (see hooks/useDesktopLayout): a panel docked down the left edge instead of a floating top-left cluster. */
  vertical?: boolean;
  /** A phone: the floating cluster folds to three buttons (Back, "+" and "⋯" More), the rest in a tray the More button opens. */
  phone?: boolean;
  /** How far the visible part of the page has slid (hooks/useVisualViewportOffset): the floating cluster moves with it, so a tablet's keyboard doesn't carry it off screen. */
  viewportOffset?: { top: number; left: number };
}

const iconBtn =
  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border text-[0.95rem] font-semibold hover:bg-surface-2";
const idle = "border-transparent bg-transparent text-ink";
const pressed = "border-accent bg-accent-soft text-accent-ink";

// The whole top toolbar collapses to this one compact floating cluster — Back
// + a single "+" menu (Invite/Create/Node types) + Move + display options —
// pinned top-left instead of a separate full-width bar. z-[45] like the
// minimap/zoom-controls cluster: above canvas/panel, below a real modal.
export function MapToolbar({
  isDemo,
  isOwner,
  isDiscussionMode,
  offline,
  onOpponentTurn,
  finish,
  onHistory,
  expanded,
  onExpand,
  moveMode,
  selectMode = false,
  onToggleSelect,
  onToggleMove,
  drawMode,
  onToggleDraw,
  compact,
  onToggleCompact,
  emojiFirst,
  nodeFade,
  onNodeFade,
  onToggleEmojiFirst,
  offerGhosts,
  onToggleOfferGhosts,
  typeEmoji,
  onTypeEmoji,
  zoneLayout,
  onPickZoneLayout,
  background,
  onPickBackground,
  backgroundColor,
  onPickBackgroundColor,
  backgroundImage,
  onPickBackgroundImage,
  backgroundShade,
  onPickBackgroundShade,
  nodes,
  onLoadTexts,
  onSearchMatches,
  onPickSearchResult,
  nodeTypeFilter,
  onNodeTypeFilter,
  onToggleMapMode,
  onExitDemo,
  onInvite,
  onCreateNode,
  onCreateCircle,
  onDrawPicture,
  onCopyMap,
  onPaste,
  onExportText,
  onDeleteMap,
  onPresent,
  onQuiz,
  onUndo,
  onTimeLapse,
  canUndo = false,
  deletedEntries = [],
  onRestoreDeleted,
  vertical = false,
  phone = false,
  viewportOffset,
}: Props) {
  const { t } = useI18n();
  // Only the basics until the user turns on More tools (utils/moreTools.ts):
  // select, lines, pictures and the display menu (looks, presentation, Quiz
  // me, time-lapse) wait behind it, and so does switching a map to Discussion.
  const { moreTools } = useMoreTools();
  // Each dropdown's own open/closed state.
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showDisplayMenu, setShowDisplayMenu] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  // On a phone everything but Back and "+" waits in the More tray.
  const folded = phone && !vertical;
  const [showMore, setShowMore] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);
  useDismiss(moreRef, () => setShowMore(false), { enabled: folded && showMore });
  // A tray button that does its thing at once (a mode, undo, a panel) folds
  // the tray away first, so the canvas is free again. Its menus stay open.
  const fold = <A extends unknown[]>(action: (...args: A) => void) => (...args: A) => {
    setShowMore(false);
    action(...args);
  };
  const act = <A extends unknown[]>(action: (...args: A) => void) => (folded ? fold(action) : action);
  // A background picture waiting for the owner to choose the part of it to keep
  // (PictureCropDialog): a newly picked file, or the picture already set.
  const [cropFile, setCropFile] = useState<Blob | null>(null);
  const pickBackgroundImage =
    onPickBackgroundImage &&
    ((file: Blob | null) => {
      if (!file) return onPickBackgroundImage(null);
      setShowDisplayMenu(false);
      setCropFile(file);
    });
  const choosePictureAgain =
    onPickBackgroundImage && backgroundImage
      ? () => {
          setShowDisplayMenu(false);
          void pictureBlob(backgroundImage).then((blob) => blob && setCropFile(blob));
        }
      : undefined;
  const modeTitle = offline
    ? t.map.toolbar.discussionOffline
    : isDiscussionMode
      ? t.map.toolbar.discussionTooltip
      : t.map.toolbar.personalTooltip;
  // A menu item closes the menu, then does its thing.
  const closeAddThen = (action: () => void) => () => {
    setShowAddMenu(false);
    action();
  };

  // Menus open beside a docked panel's button rather than below it.
  const side = vertical ? "right" : "below";
  // The docked panel never covers the canvas, so it has no reason to collapse.
  const showAll = expanded || vertical;

  // A menu open from the toolbar lifts it above the bottom-right corner's
  // zoom and minimap (z-[45] too, later on the page), which otherwise cover
  // the bottom of a long menu on a phone.
  const layer = showAddMenu || showDisplayMenu || showSearch || showMore ? "z-[50]" : "z-[45]";
  // A mode left on, or a search filter, behind the folded More button: a dot on it says so.
  const moreBusy = moveMode || selectMode || drawMode || nodeTypeFilter.length > 0;

  const tools = (
    <>
      {/* Off by default — arming drag from a bare pointerdown would read
          as accidental relocation on any touch imprecision. */}
      <button
        type="button"
        className={`${iconBtn} ${moveMode ? pressed : idle}`}
        title={moveMode ? t.map.toolbar.moveOn : t.map.toolbar.moveOff}
        aria-label={moveMode ? t.map.toolbar.moveOn : t.map.toolbar.moveOff}
        aria-pressed={moveMode}
        onClick={act(onToggleMove)}
      >
        ✥
      </button>
      {moreTools && onToggleSelect && (
        <button
          type="button"
          data-select-mode
          className={`${iconBtn} ${selectMode ? pressed : idle}`}
          title={selectMode ? t.map.toolbar.selectOn : t.map.toolbar.selectOff}
          aria-label={selectMode ? t.map.toolbar.selectOn : t.map.toolbar.selectOff}
          aria-pressed={selectMode}
          onClick={act(onToggleSelect)}
        >
          ☑
        </button>
      )}
      {onUndo && (
        <button
          type="button"
          className={`${iconBtn} ${idle} disabled:cursor-not-allowed disabled:opacity-40`}
          title={t.map.toolbar.undo}
          aria-label={t.map.toolbar.undo}
          disabled={!canUndo}
          onClick={act(onUndo)}
        >
          ↶
        </button>
      )}
      {onRestoreDeleted && (
        <DeletedMenu entries={deletedEntries} onRestore={onRestoreDeleted} side={side} buttonClass={`${iconBtn} ${idle}`} />
      )}
      {/* Draw a separator line: click empty spots to place its points. */}
      {moreTools && (
        <button
          type="button"
          className={`${iconBtn} ${drawMode ? pressed : idle}`}
          title={t.ui.lines.toolbar}
          aria-label={t.ui.lines.toolbar}
          aria-pressed={drawMode}
          onClick={act(onToggleDraw)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2.5 13 L13.5 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
          </svg>
        </button>
      )}
      {/* Draw a picture (map/PicturePicker.tsx): its own button, not only
          the "+" menu, so it is one tap away on a phone, where there is
          no right-click. */}
      {moreTools && (
        <button
          type="button"
          className={`${iconBtn} ${idle}`}
          title={t.ui.pictures.title}
          aria-label={t.ui.pictures.title}
          onClick={act(onDrawPicture)}
        >
          <PictureIcon />
        </button>
      )}
      {/* Display options — compact view, emoji first, zone layouts and
          presentation. Layers icon, not an eye: the eye in the bottom-right
          corner (ViewCorner) owns how much detail the map shows, reading
          mode included, so this menu doesn't repeat it. */}
      {moreTools && (
        <div className="relative">
          <button
            type="button"
            className={`${iconBtn} ${showDisplayMenu ? pressed : idle}`}
            title={t.map.toolbar.displayMenu}
            aria-label={t.map.toolbar.displayMenu}
            aria-expanded={showDisplayMenu}
            onClick={() => setShowDisplayMenu((v) => !v)}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 1.8 L14.5 5 L8 8.2 L1.5 5 Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="none" />
              <path d="M1.5 8 L8 11.2 L14.5 8" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" fill="none" />
              <path d="M1.5 11 L8 14.2 L14.5 11" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" fill="none" />
            </svg>
          </button>
          {showDisplayMenu && (
            <DisplayMenu
              side={side}
              compact={compact}
              onToggleCompact={onToggleCompact}
              emojiFirst={emojiFirst}
              nodeFade={nodeFade}
              onNodeFade={onNodeFade}
              onToggleEmojiFirst={onToggleEmojiFirst}
              offerGhosts={offerGhosts}
              onToggleOfferGhosts={onToggleOfferGhosts}
              typeEmoji={typeEmoji}
              onTypeEmoji={onTypeEmoji}
              zoneLayout={zoneLayout}
              onPickZoneLayout={onPickZoneLayout}
              background={background}
              onPickBackground={onPickBackground}
              backgroundColor={backgroundColor}
              onPickBackgroundColor={onPickBackgroundColor}
              backgroundImage={backgroundImage}
              onPickBackgroundImage={pickBackgroundImage}
              onChoosePicturePart={choosePictureAgain}
              backgroundShade={backgroundShade}
              onPickBackgroundShade={onPickBackgroundShade}
              onPresent={() => {
                setShowDisplayMenu(false);
                setShowMore(false);
                onPresent();
              }}
              onQuiz={
                onQuiz &&
                (() => {
                  setShowDisplayMenu(false);
                  setShowMore(false);
                  onQuiz();
                })
              }
              onTimeLapse={
                onTimeLapse &&
                (() => {
                  setShowDisplayMenu(false);
                  setShowMore(false);
                  onTimeLapse();
                })
              }
              onClose={() => setShowDisplayMenu(false)}
            />
          )}
        </div>
      )}
      {/* Node search — find a node by its title/text; the matches stay lit. */}
      <div className="relative">
        <button
          type="button"
          className={`${iconBtn} relative ${showSearch || nodeTypeFilter.length > 0 ? pressed : idle}`}
          title={nodeTypeFilter.length > 0 ? `${t.ui.search.title} · ${t.ui.search.filtered(nodeTypeFilter.length)}` : t.ui.search.title}
          aria-label={nodeTypeFilter.length > 0 ? `${t.ui.search.title} · ${t.ui.search.filtered(nodeTypeFilter.length)}` : t.ui.search.title}
          aria-expanded={showSearch}
          onClick={() => setShowSearch((v) => !v)}
        >
          <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="6.5" cy="6.5" r="4.2" stroke="currentColor" strokeWidth="1.8" fill="none" />
            <path d="M9.8 9.8 L14 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          {nodeTypeFilter.length > 0 && (
            <span className="absolute -right-[2px] -top-[2px] h-[7px] w-[7px] rounded-full bg-accent" aria-hidden="true" />
          )}
        </button>
        {showSearch && (
          <NodeSearch
            side={side}
            nodes={nodes}
            onLoadTexts={onLoadTexts}
            onMatches={onSearchMatches}
            onPick={act(onPickSearchResult)}
            types={nodeTypeFilter}
            onTypes={onNodeTypeFilter}
            onClose={() => setShowSearch(false)}
          />
        )}
      </div>
    </>
  );
  const settings = (
    <>
      {/* The global Navbar (which normally hosts these) is hidden on the
          map route — see App.tsx's onMapPage check — so this is the only
          place a map-page user can reach them. */}
      {/* Docked: pinned to the bottom of the panel, like a taskbar's tray. */}
      <div
        className={
          vertical
            ? "order-last mt-auto flex flex-col items-center gap-1 border-t border-line pt-2"
            : folded
              ? "flex items-center gap-1 border-t border-line pt-1"
              : "ml-1 flex items-center gap-1 border-l border-line pl-1"
        }
      >
        <MoreToolsSwitch className={vertical ? "w-full whitespace-normal" : "whitespace-nowrap"} />
        <LanguageSwitcher />
        <ThemeToggle />
        {BUILD && <span className="text-[0.6rem] text-ink-soft select-all">{BUILD}</span>}
      </div>
    </>
  );
  const discussionButtons = (
    <>
      {/* Owner-only — updateMapDao's own ownerId filter would reject this from
          anyone else anyway, so the button just doesn't offer what the server
          would refuse. Discussion (the default) shows every combat control;
          Personal hides them. Exempted from the collapse above (unlike
          Back/+/Move): toggling combat visibility is just as likely to be
          wanted while a node's quick-add ring is up as any other time. */}
      {isOwner && (moreTools || isDiscussionMode) && (
        <button
          type="button"
          className={`${iconBtn} ${isDiscussionMode ? idle : pressed}`}
          title={modeTitle}
          aria-label={modeTitle}
          disabled={offline}
          onClick={act(onToggleMapMode)}
        >
          {/* Plain text-presentation glyphs (no emoji variation selector), not
              a colorful emoji — matches the rest of this cluster's
              monochrome icons. */}
          {isDiscussionMode ? "⚔" : "✎"}
        </button>
      )}
      {/* The opponent's turn: an imitated opponent attacks one of your
          castles (see SiegePanel). Owner-only for the same reason as the
          toggle — it attacks with whatever type the strategy calls for,
          which only the owner may do in battle mode. */}
      {isOwner && isDiscussionMode && onOpponentTurn && (
        <button type="button" className={`${iconBtn} ${idle}`} title={t.ui.siege.open} aria-label={t.ui.siege.open} onClick={act(onOpponentTurn)}>
          ♜
        </button>
      )}
      {/* Finish the discussion (owner) or agree to finish (everyone else) —
          muted while the owner may not finish yet; the press then says why. */}
      {isDiscussionMode && onHistory && (
        <button type="button" className={`${iconBtn} ${idle}`} title={t.ui.siege.history.open} aria-label={t.ui.siege.history.open} onClick={act(onHistory)}>
          ◷
        </button>
      )}
      {isDiscussionMode && finish && (
        <button
          type="button"
          className={`${iconBtn} ${finish.pressed ? pressed : idle} ${finish.muted ? "opacity-50" : ""}`}
          title={finish.title}
          aria-label={finish.title}
          aria-pressed={finish.pressed}
          onClick={act(finish.onClick)}
        >
          ⚐
        </button>
      )}
    </>
  );
  // Whether there's any discussion button at all, for the tray's own row.
  const discussion =
    (isOwner && (moreTools || isDiscussionMode)) || (isDiscussionMode && (onHistory || finish)) ? discussionButtons : null;

  return (
    <div
      className={
        vertical
          ? "z-[45] flex h-full w-[4.75rem] shrink-0 flex-col items-center gap-1 border-r border-line bg-surface px-1 py-2 shadow-card"
          : // Wraps onto a second row rather than running off a phone's edge
            // (discussion mode adds the opponent, history and finish buttons).
            `absolute top-3 left-3 ${layer} flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1 rounded-card border border-line bg-surface p-1 shadow-card`
      }
      style={
        !vertical && viewportOffset && (viewportOffset.top || viewportOffset.left)
          ? { transform: `translate(${viewportOffset.left}px, ${viewportOffset.top}px)` }
          : undefined
      }
      role={vertical ? "navigation" : undefined}
    >
      {showAll ? (
        <>
          {!isDemo && (
            <Link
              to="/"
              // Replaces the map's back guard (see useBackGuard) rather than
              // stacking the dashboard on top of it.
              replace
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-transparent bg-transparent text-[0.95rem] font-semibold text-ink hover:bg-surface-2"
              title={t.map.toolbar.back}
              aria-label={t.map.toolbar.back}
            >
              &larr;
            </Link>
          )}
          <div className="relative">
            <button
              type="button"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-transparent bg-transparent text-[1.05rem] font-semibold text-ink hover:bg-surface-2"
              title={t.map.toolbar.add}
              aria-label={t.map.toolbar.add}
              aria-expanded={showAddMenu}
              onClick={() => setShowAddMenu((v) => !v)}
            >
              +
            </button>
            {showAddMenu && (
              <AddMenu
                side={side}
                isOwner={isOwner}
                onClose={() => setShowAddMenu(false)}
                onInvite={closeAddThen(onInvite)}
                onCreateNode={closeAddThen(onCreateNode)}
                onCreateCircle={closeAddThen(onCreateCircle)}
                onDrawPicture={closeAddThen(onDrawPicture)}
                onCopyMap={closeAddThen(onCopyMap)}
                onPaste={closeAddThen(onPaste)}
                onExportText={closeAddThen(onExportText)}
                onDeleteMap={isDemo ? undefined : closeAddThen(onDeleteMap)}
              />
            )}
          </div>
          {folded ? (
            <div className="relative" ref={moreRef}>
              <button
                type="button"
                className={`${iconBtn} relative ${showMore ? pressed : idle}`}
                title={t.map.toolbar.more}
                aria-label={t.map.toolbar.more}
                aria-expanded={showMore}
                onClick={() => setShowMore((v) => !v)}
              >
                ⋯
                {moreBusy && (
                  <span className="absolute -right-[2px] -top-[2px] h-[7px] w-[7px] rounded-full bg-accent" aria-hidden="true" />
                )}
              </button>
              {showMore && (
                <div
                  data-more-tray
                  className="absolute left-0 top-[calc(100%+0.4rem)] z-[60] flex w-max max-w-[calc(100vw-1.5rem)] flex-col gap-1 rounded-card border border-line bg-surface p-1 shadow-card"
                >
                  <div className="flex flex-wrap items-center gap-1">{tools}</div>
                  {discussion && <div className="flex flex-wrap items-center gap-1 border-t border-line pt-1">{discussion}</div>}
                  {settings}
                </div>
              )}
            </div>
          ) : (
            <>
              {tools}
              {settings}
            </>
          )}
        </>
      ) : (
        // Collapsed while a node's own quick-add ring is up: expands the full
        // cluster back (without waiting for quick-add to end) rather than
        // opening some separate menu of its own.
        <button
          type="button"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-transparent bg-transparent text-[0.95rem] font-semibold text-ink hover:bg-surface-2"
          title={t.map.toolbar.expandToolbar}
          aria-label={t.map.toolbar.expandToolbar}
          onClick={onExpand}
        >
          ⋮
        </button>
      )}
      {!folded && discussion}
      {/* A demo session has no dashboard to go back to (see ProtectedRoute) and
          the global Navbar is hidden here, so this is its only way out to the
          login page. Kept outside the collapse, like the mode toggle. */}
      {isDemo && (
        <button
          type="button"
          className={`${vertical ? "mt-1 w-full whitespace-normal" : "ml-1 whitespace-nowrap"} inline-flex min-h-7 cursor-pointer items-center justify-center rounded-md border border-line bg-transparent px-2 text-[0.72rem] font-semibold text-ink hover:bg-surface-2`}
          title={t.ui.demo.exitTitle}
          onClick={onExitDemo}
        >
          {t.ui.demo.exit}
        </button>
      )}
      {cropFile && onPickBackgroundImage && (
        <PictureCropDialog
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onDone={(rect) => {
            const file = cropFile;
            setCropFile(null);
            // A picture that can't be read is passed on as it is, so the upload reports it.
            void cropImage(file, rect)
              .catch(() => file)
              .then((part) => onPickBackgroundImage(part));
          }}
        />
      )}
    </div>
  );
}
