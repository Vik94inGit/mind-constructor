import { useEffect, useState } from "react";
import { Modal } from "./Modal";
import { useI18n } from "../i18n/I18nContext";
import { buildTreeExport, exportDepths, exportWords, limitDepth } from "../utils/textExport";
import type { NodeDoc } from "../types";
import { feature } from "../utils/usage";
import { ErrorBanner } from "./ErrorBanner";

interface Props {
  mapName: string;
  nodes: NodeDoc[];
  positions: Map<string, { x: number; y: number }>;
  onClose: () => void;
  /** A zone's problem-and-solutions subzone (utils/answerSubzone.ts): offered as a filter beside the whole zone. */
  subzone?: { label: string; nodes: NodeDoc[] };
}

// A plain-text/markdown dump of the map's own branch tree (see
// buildTreeExport's own doc comment for exactly what this does and doesn't
// include), read-only and just sitting there to copy or download — no live
// editing, no persistence, purely a one-off export computed fresh from
// whatever MapPage already has loaded.
export function ExportTextModal({ mapName, nodes, positions, onClose, subzone }: Props) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  // Extract text for a zone with a subzone: the whole zone, or just the
  // problem and its solutions (the solution and its problems).
  const [onlySubzone, setOnlySubzone] = useState(false);
  // How many levels of the tree below the top to take; null takes them all.
  const [levels, setLevels] = useState<number | null>(null);
  const picked = subzone && onlySubzone ? subzone.nodes : nodes;
  const deepest = Math.max(0, ...exportDepths(picked).values());
  const text = buildTreeExport(limitDepth(picked, levels != null && levels < deepest ? levels : null), positions, exportWords(t));
  const pill = (on: boolean) =>
    `cursor-pointer rounded-full border px-3 py-[0.3rem] text-[0.82rem] font-semibold transition-[background-color,border-color] duration-[120ms] ${
      on ? "border-accent bg-accent text-white" : "border-line bg-surface text-ink hover:bg-surface-2"
    }`;
  useEffect(() => feature("export"), []);

  // Same pattern NodePanel's own Copy button already uses — a transient
  // confirmation on success, a real error message (not a silent no-op) if
  // the browser blocks clipboard access outright.
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopyError(null);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopyError(t.ui.errors.clipboard);
    }
  }

  // A plain client-side Blob download — no server round-trip, since
  // everything this needs (nodes/positions) is already sitting in MapPage's
  // own state.
  function handleDownload() {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${mapName.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "map"}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <Modal title={t.ui.exportText.title(mapName)} onClose={onClose}>
      <ErrorBanner message={copyError} />
      {subzone && (
        <div role="group" className="mb-[0.6rem] flex flex-wrap gap-[0.4rem]" data-testid="extract-filter">
          {[
            { only: false, label: t.ui.exportText.wholeZone },
            { only: true, label: subzone.label },
          ].map(({ only, label }) => (
            <button
              key={String(only)}
              type="button"
              aria-pressed={onlySubzone === only}
              onClick={() => setOnlySubzone(only)}
              className={pill(onlySubzone === only)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {deepest >= 2 && (
        <div role="group" aria-label={t.ui.exportText.levels} className="mb-[0.6rem] flex flex-wrap items-center gap-[0.4rem]" data-testid="extract-depth">
          <span className="text-[0.82rem] text-ink-soft">{t.ui.exportText.levels}</span>
          {[...Array.from({ length: deepest - 1 }, (_, i) => i + 1), null].map((n) => {
            const on = n === null ? levels == null || levels >= deepest : levels === n;
            return (
              <button key={n ?? "all"} type="button" aria-pressed={on} onClick={() => setLevels(n)} className={pill(on)}>
                {n ?? t.ui.exportText.allLevels}
              </button>
            );
          })}
        </div>
      )}
      <textarea
        readOnly
        value={text}
        rows={14}
        onFocus={(e) => e.currentTarget.select()}
        className="max-h-[50vh] w-full resize-y rounded-lg border border-line bg-surface-2 px-[0.7rem] py-[0.55rem] font-mono text-[0.78rem] leading-relaxed text-ink focus:outline focus:-outline-offset-1 focus:outline-2 focus:outline-accent"
      />
      <div className="mt-[1.2rem] flex flex-wrap justify-end gap-[0.6rem]">
        <button
          type="button"
          className="inline-flex cursor-pointer items-center justify-center gap-[0.4rem] rounded-lg border border-line bg-surface px-4 py-[0.55rem] text-[0.88rem] font-semibold text-ink transition-[background-color,border-color,opacity] duration-[120ms] enabled:hover:bg-surface-2"
          onClick={handleDownload}
        >
          {t.ui.exportText.download}
        </button>
        <button
          type="button"
          className="inline-flex cursor-pointer items-center justify-center gap-[0.4rem] rounded-lg border border-line bg-surface px-4 py-[0.55rem] text-[0.88rem] font-semibold text-ink transition-[background-color,border-color,opacity] duration-[120ms] enabled:hover:bg-surface-2"
          onClick={handleCopy}
        >
          {copied ? t.ui.common.copied : t.ui.common.copy}
        </button>
        <button
          type="button"
          className="inline-flex cursor-pointer items-center justify-center gap-[0.4rem] rounded-lg border border-accent bg-accent px-4 py-[0.55rem] text-[0.88rem] font-semibold text-white transition-[background-color,border-color,opacity] duration-[120ms] enabled:hover:opacity-90"
          onClick={onClose}
        >
          {t.ui.common.close}
        </button>
      </div>
    </Modal>
  );
}
