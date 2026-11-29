import { useRef, useState } from "react";
import { useI18n } from "../../i18n/I18nContext";
import { useDismiss } from "../../hooks/useDismiss";

export interface QuickTool {
  /** Stable key, also its data-quick-tool attribute. */
  id: string;
  icon: string;
  label: string;
  title?: string;
  run: () => void;
}

interface Props {
  tools: QuickTool[];
}

// The arrow beside the Info tab's text box: one press lists this node's tools
// (change parent, pack, magnet, lock, split, the Modify tab…) right next to
// the text, so reaching one doesn't mean scrolling past the buttons and
// pictures below. Every item is the same action as its button further down.
export function QuickTools({ tools }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useDismiss(wrapRef, () => setOpen(false), { enabled: open });
  if (tools.length === 0) return null;
  const item =
    "flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-[0.82rem] text-ink hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none";
  return (
    <div ref={wrapRef} className="relative flex-shrink-0">
      <button
        type="button"
        data-quick-tools
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.ui.node.quickToolsTitle}
        title={t.ui.node.quickToolsTitle}
        className={`flex h-[2.75rem] w-[2.25rem] cursor-pointer items-center justify-center rounded-lg border text-[1rem] text-ink transition-[background-color,border-color] duration-[120ms] hover:bg-surface-2 ${
          open ? "border-accent bg-surface-2" : "border-line bg-surface"
        }`}
        // Keeps the text box focused (and a phone's keyboard up) while the
        // list opens; an item saves the text before it runs.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden className={`inline-block transition-transform duration-[120ms] ${open ? "rotate-180" : ""}`}>
          ▾
        </span>
      </button>
      {open && (
        <div
          role="menu"
          aria-label={t.ui.node.quickTools}
          data-quick-tools-menu
          className="absolute top-full right-0 z-30 mt-1 max-h-[50vh] min-w-[13rem] overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-lg"
        >
          {tools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              role="menuitem"
              data-quick-tool={tool.id}
              className={item}
              title={tool.title}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setOpen(false);
                tool.run();
              }}
            >
              <span aria-hidden className="w-[1.2rem] text-center">
                {tool.icon}
              </span>
              {tool.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
