import { MathText } from "./MathText";
import { useI18n } from "../i18n/I18nContext";
import { NODE_TYPE_COLORS } from "../utils/nodeType";
import { NodeTypeSymbol } from "./NodeTypeSymbol";
import { mergeSlideOrder, moveSlide, toggleHidden } from "../utils/presentation";
import type { SlideGroup } from "../utils/presentation";

interface Props {
  /** Every slide in the order it plays (the saved one, if any), hidden ones included. */
  slides: SlideGroup[];
  /** The node of the slide the presentation is on, marked in the list. */
  currentId?: string;
  /** Map.slideOrder as saved; empty / absent: the automatic order. */
  savedOrder?: string[];
  /** The whole map's new order ([] for automatic). */
  onChange: (order: string[]) => void;
  /** Goes to that node's slide (a hidden one has none to go to). */
  onPick: (nodeId: string) => void;
  /** Map.slideHidden as saved: the slides left out. */
  hidden?: string[];
  /** Saves which slides are left out ([] for none). Without it there are no eyes. */
  onHiddenChange?: (hidden: string[]) => void;
}

const arrowCls =
  "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line bg-surface text-[1rem] text-ink transition-colors duration-[120ms] enabled:hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-30";

// The presentation's Compose list (map owner only, from the ⋯ menu): every
// slide in the order it plays, each with an eye that hides it from the
// slideshow (Map.slideHidden: the node stays on the map) and an up and a
// down arrow. Buttons rather than a drag, so it
// works the same with a mouse, a finger or the keyboard. A move is shown at
// once and saved for the whole map (useMapControls setSlideOrder); a
// presentation of one zone or of some types rearranges only what it shows
// and keeps the rest of the saved order (mergeSlideOrder).
export function SlideOrderList({ slides, currentId, savedOrder, onChange, onPick, hidden = [], onHiddenChange }: Props) {
  const { t } = useI18n();
  const off = new Set(hidden);
  // Only the ones still in this list count: a hidden node since deleted is not "hidden" here.
  const hiddenHere = slides.filter((s) => off.has(s.node.nodeId)).length;
  const ids = slides.map((s) => s.node.nodeId);
  const move = (from: number, to: number) => onChange(mergeSlideOrder(savedOrder, moveSlide(ids, from, to)));
  const custom = (savedOrder?.length ?? 0) > 0;

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-3 text-left" data-slide-order>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-[0.85rem] text-ink-soft">{t.ui.presentation.orderHint}</p>
        {onHiddenChange && hiddenHere > 0 && (
          <span className="flex items-center gap-2 text-[0.8rem] text-ink-soft">
            {t.ui.presentation.hiddenCount(hiddenHere)}
            <button
              type="button"
              className="cursor-pointer rounded-md border border-line bg-surface px-[0.6rem] py-[0.3rem] text-[0.8rem] font-semibold text-accent-ink transition-colors duration-[120ms] hover:bg-surface-2"
              onClick={() => onHiddenChange([])}
            >
              {t.ui.presentation.showAll}
            </button>
          </span>
        )}
        {custom && (
          <button
            type="button"
            className="cursor-pointer rounded-md border border-line bg-surface px-[0.6rem] py-[0.3rem] text-[0.8rem] font-semibold text-accent-ink transition-colors duration-[120ms] hover:bg-surface-2"
            onClick={() => onChange([])}
          >
            {t.ui.presentation.automaticOrder}
          </button>
        )}
      </div>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {slides.map((s, i) => {
          const label = s.node.title || s.node.text || "";
          const isHidden = off.has(s.node.nodeId);
          return (
            <li
              key={s.node.nodeId}
              data-hidden={isHidden || undefined}
              className={`flex items-center gap-2 rounded-lg border px-2 py-[0.4rem] ${
                s.node.nodeId === currentId ? "border-accent bg-accent-soft" : "border-line bg-surface"
              }`}
            >
              <span className="w-6 shrink-0 text-right text-[0.8rem] text-ink-soft tabular-nums">{i + 1}</span>
              <button
                type="button"
                disabled={isHidden}
                className={`flex min-w-0 flex-1 items-center gap-2 rounded-md border-0 bg-transparent px-1 py-1 text-left text-[0.9rem] text-ink ${
                  isHidden ? "cursor-default line-through opacity-45" : "cursor-pointer hover:bg-surface-2"
                }`}
                onClick={() => onPick(s.node.nodeId)}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2"
                  style={{ borderColor: NODE_TYPE_COLORS[s.node.type] }}
                >
                  <NodeTypeSymbol type={s.node.type} size={14} />
                </span>
                <span className="min-w-0 truncate">
                  <MathText text={label} compact />
                </span>
              </button>
              {onHiddenChange && (
                <button
                  type="button"
                  className={arrowCls}
                  aria-pressed={isHidden}
                  aria-label={isHidden ? t.ui.presentation.showSlide(label) : t.ui.presentation.hideSlide(label)}
                  title={isHidden ? t.ui.presentation.showSlide(label) : t.ui.presentation.hideSlide(label)}
                  onClick={() => onHiddenChange(toggleHidden(hidden, s.node.nodeId, !isHidden))}
                >
                  <EyeIcon off={isHidden} />
                </button>
              )}
              <button
                type="button"
                className={arrowCls}
                disabled={i === 0}
                aria-label={t.ui.presentation.moveUp(label)}
                title={t.ui.presentation.moveUp(label)}
                onClick={() => move(i, i - 1)}
              >
                ↑
              </button>
              <button
                type="button"
                className={arrowCls}
                disabled={i === slides.length - 1}
                aria-label={t.ui.presentation.moveDown(label)}
                title={t.ui.presentation.moveDown(label)}
                onClick={() => move(i, i + 1)}
              >
                ↓
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// An open eye (the slide plays) or a struck-through one (it's hidden).
function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" opacity={off ? 0.45 : 1} />
      <circle cx="12" cy="12" r="3" opacity={off ? 0.45 : 1} />
      {off && <path d="M4 4l16 16" />}
    </svg>
  );
}
