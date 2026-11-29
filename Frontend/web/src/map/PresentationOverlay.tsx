import { useI18n } from "../i18n/I18nContext";
import { NODE_TYPE_COLORS } from "../utils/nodeType";
import { NodeTypeSymbol } from "./NodeTypeSymbol";
import { nodeRefId } from "../utils/nodeType";
import { imageSrc } from "../utils/images";
import { useSlidePictures } from "../hooks/useSlidePictures";
import { useEffect, useRef, useState } from "react";
import { useDismiss } from "../hooks/useDismiss";
import { PresentationAddNode } from "./PresentationAddNode";
import { downloadHtml, presentationFileName, presentationHtml } from "../utils/presentationExport";
import { feature } from "../utils/usage";
import type { NodeDoc, NodeType } from "../types";
import { PresentationSummary, TypeFilterChips } from "./PresentationSummary";
import { slideHeadSize, slideSubSize } from "../utils/presentation";
import { SlideOrderList } from "./SlideOrderList";
import type { SlideGroup } from "../utils/presentation";
import { MathText } from "./MathText";

interface Props {
  /** One slide per parent, with its children — see computeSlideGroups (utils/presentation.ts). */
  slides: SlideGroup[];
  index: number;
  onIndexChange: (i: number) => void;
  onExit: () => void;
  /** Closes the presentation and opens this node on the map. */
  onOpenNode: (nodeId: string) => void;
  /** Everything in the presentation's scope, unanswered ghosts included: what the Summary tab and the type chips read. */
  summaryNodes?: NodeDoc[];
  /** The node types picked in the chips (empty: every type); the slides arrive already narrowed to them. */
  typeFilter?: NodeType[];
  onTypeFilterChange?: (types: NodeType[]) => void;
  /** The slide order the map's owner saved (Map.slideOrder); empty / absent: automatic. */
  savedOrder?: string[];
  /** Saves a new slide order (the whole map's, [] for automatic). Only for the map's owner: without it there is no Order tab. */
  onOrderChange?: (order: string[]) => void;
  /** Every slide in play order, hidden ones included: what Compose lists. Absent: `slides`. */
  composeSlides?: SlideGroup[];
  /** The slides the owner left out (Map.slideHidden). */
  hiddenSlides?: string[];
  /** Saves which slides are left out. Owner only: without it Compose has no eyes. */
  onHiddenChange?: (hidden: string[]) => void;
  /** Makes a node while presenting (parent null: one of its own). Without it the menu has no "Add a node". */
  onAddNode?: (parent: NodeDoc | null, text: string, type: NodeType) => Promise<NodeDoc | null>;
  /** The map's name: the downloaded file's title and name. */
  title?: string;
}

const linkCls =
  "cursor-pointer rounded-md border border-line bg-surface px-[0.6rem] py-[0.3rem] text-[0.8rem] font-semibold text-accent-ink transition-colors duration-[120ms] hover:bg-surface-2";

// Full-map takeover for presentation mode — replaces every editing
// affordance (toolbar/minimap/zoom controls/node panel — see MapPage's own
// `presenting`-gated JSX) with a big-text "slide": one node, large, with the
// children hanging from it as cards below — tap one to go to its own slide,
// or the "Under …" line to go back up. The slides walk a parent, its own
// children, then the next parent (computeSlideGroups). Each node on a slide
// has a "Show on map" link back to the node itself. Sits at Modal.tsx's own top-of-stack
// z-index (z-50) — effectively a full-screen modal that owns the viewport.
export function PresentationOverlay({
  slides,
  index,
  onIndexChange,
  onExit,
  onOpenNode,
  summaryNodes = [],
  typeFilter = [],
  onTypeFilterChange,
  savedOrder,
  onOrderChange,
  composeSlides,
  hiddenSlides,
  onHiddenChange,
  onAddNode,
  title = "",
}: Props) {
  const { t } = useI18n();
  // Slides (one node at a time) or Summary (the whole map gathered up, see
  // PresentationSummary). Personal to this presentation, starts on slides.
  const [tab, setTab] = useState<"slides" | "summary" | "order">("slides");
  const slide = slides[index];
  const pictures = useSlidePictures(slide?.node);
  // The picture shown full size, if any: which node's, and which of its
  // pictures. Tied to the node so moving on (arrows, keys) closes it.
  const [zoom, setZoom] = useState<{ nodeId: string; i: number } | null>(null);
  const zoomed = zoom && zoom.nodeId === slide?.node.nodeId ? zoom.i : null;
  const setZoomed = (i: number | null) =>
    setZoom(i === null || !slide ? null : { nodeId: slide.node.nodeId, i });
  const hasSummary = summaryNodes.length > 0;
  // The owner's Compose list (from the ⋯ menu): every slide, hidden ones
  // too, to rearrange and hide.
  const allSlides = composeSlides ?? slides;
  const canOrder = !!onOrderChange && allSlides.length > 0;
  // The ⋯ menu, and the "Add a node" sheet it opens.
  const [menuOpen, setMenuOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  // A node just added as a slide of its own: its slide is gone to once the slides have it.
  const [goToId, setGoToId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  useDismiss([menuRef, menuButtonRef], () => setMenuOpen(false), { enabled: menuOpen });
  // Escape closes the menu or the sheet, not the whole presentation: caught
  // on the way down, before the map's own keys (useMapKeyboard) see it.
  useEffect(() => {
    if (!menuOpen && !adding) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setMenuOpen(false);
      setAdding(false);
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [menuOpen, adding]);
  useEffect(() => {
    if (!goToId) return;
    const i = slides.findIndex((g) => g.node.nodeId === goToId);
    if (i >= 0) {
      onIndexChange(i);
      setGoToId(null);
    }
  }, [goToId, slides, onIndexChange]);
  if (!slide && !hasSummary && allSlides.length === 0) return null;
  const node = slide?.node;
  const children = slide?.children ?? [];
  // The parent the slide's own head hangs from, when that one is in the show.
  const parentId = node ? nodeRefId(node.parentId) : null;
  const parent = parentId
    ? slides
        .flatMap((s) => [s.node, ...s.children])
        .find((n) => n.nodeId === parentId)
    : undefined;
  // A node's own slide (every node has one — see computeSlideGroups).
  const goTo = (nodeId: string) => {
    const i = slides.findIndex((g) => g.node.nodeId === nodeId);
    if (i >= 0) onIndexChange(i);
  };
  const atStart = index === 0;
  const atEnd = index >= slides.length - 1;
  // A summary row: its own slide when it has one, else (an unanswered
  // question, which never gets a slide) the node on the map.
  const pickFromSummary = (nodeId: string) => {
    const i = slides.findIndex((g) => g.node.nodeId === nodeId);
    if (i >= 0) {
      onIndexChange(i);
      setTab("slides");
    } else {
      onOpenNode(nodeId);
    }
  };
  function download() {
    setMenuOpen(false);
    feature("presentation_download");
    const html = presentationHtml(title, slides, NODE_TYPE_COLORS, {
      types: t.ui.types,
      prev: t.ui.presentation.prev,
      next: t.ui.presentation.next,
      under: t.ui.presentation.under,
      slideCount: t.ui.presentation.slideCount,
      note: t.ui.presentation.downloadNote,
    });
    downloadHtml(presentationFileName(title), html);
  }
  const itemCls =
    "flex w-full cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-3 py-2 text-left text-[0.85rem] text-ink hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40";
  const tabCls = (on: boolean) =>
    `cursor-pointer rounded-md border-0 px-[0.7rem] py-[0.3rem] text-[0.8rem] font-semibold transition-colors duration-[120ms] ${
      on ? "bg-surface text-ink shadow-sm" : "bg-transparent text-ink-soft hover:text-ink"
    }`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-surface">
      <div className="flex items-center justify-between px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <span className="min-w-[3.5rem] text-[0.85rem] text-ink-soft">
          {tab === "slides" && slides.length > 0 && t.ui.presentation.slideCount(index + 1, slides.length)}
        </span>
        {hasSummary && (
          <div className="flex gap-1 rounded-lg bg-surface-2 p-[3px]" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "slides"} className={tabCls(tab === "slides")} onClick={() => setTab("slides")}>
              {t.ui.presentation.slidesTab}
            </button>
            {hasSummary && (
              <button type="button" role="tab" aria-selected={tab === "summary"} className={tabCls(tab === "summary")} onClick={() => setTab("summary")}>
                {t.ui.presentation.summaryTab}
              </button>
            )}
          </div>
        )}
        <div className="flex items-center gap-2">
        <div className="relative">
          <button
            ref={menuButtonRef}
            type="button"
            aria-label={t.ui.presentation.menu}
            title={t.ui.presentation.menu}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex h-[2.1rem] w-[2.4rem] cursor-pointer items-center justify-center rounded-lg border border-line bg-surface text-[1.1rem] leading-none font-bold text-ink transition-colors duration-[120ms] hover:bg-surface-2"
            onClick={() => setMenuOpen((o) => !o)}
          >
            ⋯
          </button>
          {menuOpen && (
            <div
              ref={menuRef}
              role="menu"
              className="absolute top-[calc(100%+6px)] right-0 z-[55] flex min-w-[200px] flex-col rounded-lg border border-line bg-surface p-1 shadow-card"
            >
              {onAddNode && (
                <button
                  type="button"
                  role="menuitem"
                  className={itemCls}
                  onClick={() => {
                    setMenuOpen(false);
                    setTab("slides");
                    setAdding(true);
                  }}
                >
                  <span aria-hidden="true">＋</span> {t.ui.presentation.addNode}
                </button>
              )}
              {canOrder && (
                <button
                  type="button"
                  role="menuitem"
                  className={itemCls}
                  onClick={() => {
                    setMenuOpen(false);
                    setTab("order");
                  }}
                >
                  <span aria-hidden="true">☰</span> {t.ui.presentation.compose}
                </button>
              )}
              <button type="button" role="menuitem" className={itemCls} disabled={slides.length === 0} onClick={download}>
                <span aria-hidden="true">⤓</span> {t.ui.presentation.download}
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onExit}
          className="cursor-pointer rounded-lg border border-line bg-surface px-[0.7rem] py-[0.4rem] text-[0.8rem] font-semibold text-ink transition-colors duration-[120ms] hover:bg-surface-2"
        >
          {t.ui.presentation.exit}
        </button>
        </div>
      </div>

      {onTypeFilterChange && (
        <TypeFilterChips nodes={summaryNodes} value={typeFilter} onChange={onTypeFilterChange} />
      )}

      {/* min-h-0: a flex child otherwise refuses to shrink below its
          content, so overflow-y-auto never kicks in and the rows above and
          below get pushed off screen. The centering is my-auto on an inner
          column, not justify-center here: justify-center pushes a slide
          taller than the screen out past *both* edges, and the part above
          the top can't be scrolled back to. my-auto centers a short slide
          and lets a long one start at the top and scroll. */}
      <div
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-4 text-center sm:px-8"
        data-slide-body
      >
        {tab === "summary" ? (
          <div className="mx-auto flex w-full flex-col items-center">
            <PresentationSummary nodes={summaryNodes} typeFilter={typeFilter} onPick={pickFromSummary} />
          </div>
        ) : tab === "order" && canOrder && onOrderChange ? (
          <div className="mx-auto flex w-full max-w-[640px] flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 text-[1rem] font-bold text-ink">{t.ui.presentation.orderTab}</h2>
              <button type="button" className={linkCls} onClick={() => setTab("slides")}>
                {t.ui.common.done}
              </button>
            </div>
            <SlideOrderList
              slides={allSlides}
              currentId={node?.nodeId}
              savedOrder={savedOrder}
              onChange={onOrderChange}
              hidden={hiddenSlides}
              onHiddenChange={onHiddenChange}
              onPick={(id) => {
                const i = slides.findIndex((g) => g.node.nodeId === id);
                if (i >= 0) onIndexChange(i);
                setTab("slides");
              }}
            />
          </div>
        ) : !node ? (
          <p className="my-auto text-center text-ink-soft">
            {allSlides.length > 0 && slides.length === 0
              ? t.ui.presentation.hiddenCount(allSlides.length)
              : t.ui.presentation.noMatch}
          </p>
        ) : (
        <div className="my-auto flex w-full flex-col items-center gap-4">
          {parent && (
            <button
              type="button"
              className="line-clamp-2 max-w-[700px] cursor-pointer rounded-md px-2 py-1 text-[0.95rem] break-words text-ink-soft hover:bg-surface-2"
              onClick={() => goTo(parent.nodeId)}
            >
              ↑ <MathText text={t.ui.presentation.under(parent.title || parent.text || "")} compact />
            </button>
          )}
          <SlideHead node={node} compact={children.length > 0} />
          {pictures.length > 0 && (
            // The node's own pictures, under its text the way the node
            // panel shows them: one runs wide, more go two (three on a
            // wide screen) to a row. Tap one to see it full size.
            <div
              data-slide-pictures
              className={`grid w-full gap-3 ${
                pictures.length === 1
                  ? "max-w-[800px] grid-cols-1"
                  : "max-w-[900px] grid-cols-2 sm:grid-cols-3"
              }`}
            >
              {pictures.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  className="block w-full cursor-zoom-in overflow-hidden rounded-md border border-line bg-surface-2 p-0"
                  aria-label={t.ui.images.open}
                  onClick={() => setZoomed(i)}
                >
                  <img
                    src={imageSrc(src)}
                    alt=""
                    className={`mx-auto block max-w-full object-contain ${
                      pictures.length === 1
                        ? "h-auto max-h-[45vh] w-full"
                        : "h-[140px] w-full sm:h-[180px]"
                    }`}
                  />
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className={linkCls}
            onClick={() => onOpenNode(node.nodeId)}
          >
            {t.ui.presentation.showOnMap}
          </button>
          {children.length > 0 && (
            <ul className="m-0 mt-2 grid w-full max-w-[900px] list-none grid-cols-1 gap-3 p-0 text-left sm:grid-cols-2">
              {children.map((c) => (
                <li
                  key={c.nodeId}
                  className="flex min-w-0 flex-col gap-2 rounded-card border-2 bg-surface p-3 transition-colors duration-[120ms] hover:bg-surface-2"
                  style={{ borderColor: NODE_TYPE_COLORS[c.type] }}
                >
                  {/* Tapping the card opens this child's own slide. */}
                  <button
                    type="button"
                    data-slide-child
                    className="flex min-w-0 cursor-pointer flex-col gap-2 border-0 bg-transparent p-0 text-left"
                    onClick={() => goTo(c.nodeId)}
                  >
                    <div className="flex items-center gap-2">
                      <NodeTypeSymbol type={c.type} size={18} />
                      <span
                        className="text-[0.75rem] font-bold tracking-[0.05em] uppercase"
                        style={{ color: NODE_TYPE_COLORS[c.type] }}
                      >
                        {t.ui.types[c.type]}
                      </span>
                    </div>
                    <p className="m-0 text-[1.05rem] leading-snug font-semibold break-words text-ink">
                      <MathText text={c.title || c.text || ""} />
                    </p>
                    {c.title && (
                      <p className="m-0 text-[0.9rem] break-words text-ink-soft">
                        <MathText text={c.text || ""} />
                      </p>
                    )}
                    {/* The child's picture card from the map, if it has one;
                        all its pictures are on its own slide. */}
                    {c.cardImage && (
                      <img
                        src={imageSrc(c.cardImage)}
                        alt=""
                        className="block max-h-[160px] w-full rounded-md border border-line bg-surface-2 object-contain"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    className={`${linkCls} self-start`}
                    onClick={() => onOpenNode(c.nodeId)}
                  >
                    {t.ui.presentation.showOnMap}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        )}
      </div>

      {tab === "slides" && (
      <div className="flex items-center justify-center gap-4 px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          disabled={atStart}
          onClick={() => onIndexChange(index - 1)}
          className="cursor-pointer rounded-lg border border-line bg-surface px-[1rem] py-[0.6rem] text-[0.9rem] font-semibold text-ink transition-colors duration-[120ms] enabled:hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
        >
          ← {t.ui.presentation.prev}
        </button>
        <button
          type="button"
          disabled={atEnd}
          onClick={() => onIndexChange(index + 1)}
          className="cursor-pointer rounded-lg border border-accent bg-accent-soft px-[1rem] py-[0.6rem] text-[0.9rem] font-semibold text-accent-ink transition-colors duration-[120ms] enabled:hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t.ui.presentation.next} →
        </button>
      </div>
      )}

      {adding && onAddNode && (
        <PresentationAddNode
          under={node}
          onAdd={onAddNode}
          onCancel={() => setAdding(false)}
          onAdded={(made, asChild) => {
            setAdding(false);
            // A child shows on this slide's cards; a node of its own gets a slide, gone to.
            if (!asChild) setGoToId(made.nodeId);
          }}
        />
      )}

      {zoomed !== null && pictures[zoomed] && (
        // Full-size view, above the slide; a click anywhere closes it.
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-label={t.ui.images.title}
          onClick={() => setZoomed(null)}
        >
          <img
            src={imageSrc(pictures[zoomed])}
            alt=""
            className="max-h-full max-w-full rounded-md object-contain shadow-card"
          />
          <button
            type="button"
            autoFocus
            className="absolute top-3 right-3 cursor-pointer rounded-full border-0 bg-surface px-3 py-1 text-[0.85rem] font-semibold text-ink"
            onKeyDown={(e) => e.key === "Escape" && setZoomed(null)}
            onClick={() => setZoomed(null)}
          >
            {t.ui.images.close}
          </button>
        </div>
      )}
    </div>
  );
}

// The slide's parent: its type icon, large, its type, and its title (else
// text) as the headline, with the text as a second line when there is a
// title. Both shrink with their length (and a long one reads left-aligned),
// so they fit; smaller still when children share the slide.
function SlideHead({ node, compact }: { node: NodeDoc; compact: boolean }) {
  const { t } = useI18n();
  const headline = node.title || node.text || "";
  // Sized to its own length so a long thought fits (utils/presentation.ts).
  const head = slideHeadSize(headline, compact);
  const sub = slideSubSize(node.text || "");
  return (
    <>
      <div
        className={`flex items-center justify-center rounded-full border-2 ${compact ? "h-12 w-12" : "h-16 w-16"}`}
        style={{ borderColor: NODE_TYPE_COLORS[node.type] }}
      >
        <NodeTypeSymbol type={node.type} size={compact ? 26 : 34} />
      </div>
      <span
        className="text-[1rem] font-bold tracking-[0.05em] uppercase"
        style={{ color: NODE_TYPE_COLORS[node.type] }}
      >
        {t.ui.types[node.type]}
      </span>
      <h1
        className={`m-0 w-full max-w-[900px] leading-tight font-bold break-words whitespace-pre-line text-ink ${head.size} ${
          head.align === "left" ? "text-left" : "text-center"
        }`}
      >
        <MathText text={headline} />
      </h1>
      {node.title && node.text && (
        <p
          className={`m-0 w-full max-w-[760px] break-words whitespace-pre-line text-ink-soft ${sub.size} ${
            sub.align === "left" ? "text-left" : "text-center"
          }`}
        >
          <MathText text={node.text} />
        </p>
      )}
    </>
  );
}
