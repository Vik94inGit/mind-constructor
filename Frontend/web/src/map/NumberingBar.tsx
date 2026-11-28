import { useI18n } from "../i18n/I18nContext";

// Number mode's bar (hooks/useNumbering.ts, docs/gestures/number-in-order.md):
// the same short bottom-sheet slot ReparentBar uses, so the map above stays
// free for tapping. It says how many are numbered and what the next tap gives.
const PANEL_CLASS =
  "fixed inset-x-0 bottom-0 z-[46] w-full rounded-t-2xl border-t border-line bg-surface px-5 py-4 shadow-[var(--shadow-card)]";
const BTN =
  "inline-flex flex-shrink-0 cursor-pointer items-center justify-center rounded-lg border px-[0.7rem] py-[0.35rem] text-[0.8rem] font-semibold disabled:cursor-not-allowed disabled:opacity-50";

interface Props {
  count: number;
  next: number;
  error: string | null;
  onUndo: () => void;
  onFinish: () => void;
}

export function NumberingBar({ count, next, error, onUndo, onFinish }: Props) {
  const { t } = useI18n();
  return (
    <div className={PANEL_CLASS} data-numbering-bar>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="m-0 text-[0.95rem] font-bold text-ink">{t.ui.canvas.numberNext(next)}</p>
          <p className="m-0 mt-[0.15rem] text-[0.78rem] text-ink-soft">
            {t.ui.canvas.numberTitle(count)} · {t.ui.canvas.numberHint}
          </p>
        </div>
        <div className="flex flex-shrink-0 gap-2">
          <button type="button" className={`${BTN} border-line bg-transparent text-ink hover:bg-surface-2`} disabled={count === 0} onClick={onUndo}>
            {t.ui.canvas.numberUndo}
          </button>
          <button type="button" className={`${BTN} border-accent bg-accent-soft text-accent-ink`} onClick={onFinish}>
            {t.ui.canvas.numberFinish}
          </button>
        </div>
      </div>
      {error && (
        <div className="mt-3 rounded-lg bg-danger-bg px-[0.9rem] py-[0.6rem] text-[0.85rem] text-danger">{error}</div>
      )}
    </div>
  );
}
