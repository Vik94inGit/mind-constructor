import { useState } from "react";
import { useI18n } from "../i18n/I18nContext";
import { NODE_TYPE_COLORS } from "../utils/nodeType";
import { NodeTypeSymbol } from "./NodeTypeSymbol";
import { NODE_TYPES } from "../types";
import type { NodeDoc, NodeType } from "../types";

interface Props {
  /** The node on the slide the presentation is on: the new node can hang from it. */
  under?: NodeDoc;
  /** Makes the node (parent null: a node of its own); resolves to it, or null when it couldn't be made. */
  onAdd: (parent: NodeDoc | null, text: string, type: NodeType) => Promise<NodeDoc | null>;
  /** The node was made: `asChild` when it hangs from the slide's node. */
  onAdded: (node: NodeDoc, asChild: boolean) => void;
  onCancel: () => void;
}

const btnCls =
  "cursor-pointer rounded-lg border px-[0.9rem] py-[0.45rem] text-[0.85rem] font-semibold transition-colors duration-[120ms] disabled:cursor-not-allowed disabled:opacity-40";

// "Add a node" from the presentation's ⋯ menu: a small sheet over the slide
// to write a thought, pick its type and say where it goes (under the slide's
// node, or a slide of its own). The node goes on the map straight away and
// shows in the slides; the presentation stays open.
export function PresentationAddNode({ under, onAdd, onAdded, onCancel }: Props) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [type, setType] = useState<NodeType>("Idea");
  const [asChild, setAsChild] = useState(!!under);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const underLabel = under ? under.title || under.text || "" : "";

  async function submit() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setFailed(false);
    const node = await onAdd(asChild && under ? under : null, text, type);
    setBusy(false);
    if (node) onAdded(node, asChild && !!under);
    else setFailed(true);
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/30 sm:items-center" onClick={onCancel}>
      <form
        role="dialog"
        aria-label={t.ui.presentation.addNode}
        data-presentation-add
        className="flex max-h-[90vh] w-full max-w-[560px] flex-col gap-3 overflow-y-auto rounded-t-2xl bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-left shadow-card sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h2 className="m-0 text-[1rem] font-bold text-ink">{t.ui.presentation.addNode}</h2>
        <textarea
          autoFocus
          rows={3}
          value={text}
          placeholder={t.ui.presentation.addPlaceholder}
          className="w-full resize-y rounded-lg border border-line bg-surface px-3 py-2 text-[1rem] text-ink outline-none focus:border-accent"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        <div className="flex flex-col gap-1">
          <span className="text-[0.75rem] font-semibold text-ink-soft">{t.ui.presentation.addType}</span>
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t.ui.presentation.addType}>
            {NODE_TYPES.map((ty) => (
              <button
                key={ty}
                type="button"
                role="radio"
                aria-checked={ty === type}
                className={`flex cursor-pointer items-center gap-1 rounded-full border-2 px-2 py-[0.2rem] text-[0.75rem] font-semibold transition-colors duration-[120ms] ${
                  ty === type ? "bg-surface-2 text-ink" : "border-transparent bg-transparent text-ink-soft hover:bg-surface-2"
                }`}
                style={ty === type ? { borderColor: NODE_TYPE_COLORS[ty] } : undefined}
                onClick={() => setType(ty)}
              >
                <NodeTypeSymbol type={ty} size={14} />
                {t.ui.types[ty]}
              </button>
            ))}
          </div>
        </div>
        {under && (
          <div className="flex flex-col gap-1 text-[0.85rem] text-ink">
            <label className="flex cursor-pointer items-center gap-2">
              <input type="radio" name="presentation-add-place" checked={asChild} onChange={() => setAsChild(true)} />
              <span className="min-w-0 truncate">{t.ui.presentation.addUnder(underLabel)}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="radio" name="presentation-add-place" checked={!asChild} onChange={() => setAsChild(false)} />
              {t.ui.presentation.addOwnSlide}
            </label>
          </div>
        )}
        {failed && <p className="m-0 text-[0.85rem] text-danger">{t.ui.errors.createNode}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={`${btnCls} border-line bg-surface text-ink hover:bg-surface-2`} onClick={onCancel}>
            {t.ui.common.cancel}
          </button>
          <button type="submit" disabled={!text.trim() || busy} className={`${btnCls} border-accent bg-accent-soft text-accent-ink enabled:hover:bg-surface-2`}>
            {t.ui.presentation.add}
          </button>
        </div>
      </form>
    </div>
  );
}
