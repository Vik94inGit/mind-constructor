import { useEffect, useState } from "react";
import { MAGNET_LAYOUTS } from "../../utils/magnetLayouts";
import type { MagnetLayout } from "../../utils/magnetLayouts";
import { LevelProgress } from "./LevelProgress";
import type { TemplateProgress } from "../../utils/templateLevels";
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import { imageFilesFrom } from "../../utils/images";
import { MAX_NODE_TEXT, pasteKeepingOverflow } from "../../utils/nodeText";
import { TextOverflowOffer } from "../../components/TextOverflowOffer";
import { isMobileViewport } from "../../utils/canvasLayout";
import type { NodeTemplateKind } from "../../utils/templates";
import { CARD_FILL_COLORS } from "../../utils/cardFill";
import type { Feeling } from "../../utils/feeling";
import { FeelingPicker } from "../../components/FeelingPicker";
import { CARD_FONT_DEFAULT } from "../StickerCard";
import { CARD_FONT_MAX, CARD_FONT_MIN, CARD_SHAPES } from "../../types";
import type { CardShape } from "../../types";
import { useI18n } from "../../i18n/I18nContext";
import type { NodeDoc } from "../../types";
import { feature } from "../../utils/usage";
import { MathText } from "../MathText";
import { hasMath } from "../../utils/mathText";
import { CopyMenu } from "./CopyMenu";
import { QuickTools } from "./QuickTools";
import type { QuickTool } from "./QuickTools";
import type { CopyScope } from "../../utils/copyScopes";

export type CardLookPatch = Pick<Partial<NodeDoc>, "cardW" | "cardH" | "cardFont" | "cardShape">;
/** A card's own look, for its owner to change (Node.cardFont/cardShape/cardW/cardH). */
export type CardLook = { font: number | null; shape: CardShape | null; sized: boolean; onChange: (patch: CardLookPatch) => void } | null;

interface Props {
  node: NodeDoc;
  isCreator: boolean;
  busy: boolean;
  /** Set while this node is drawn as a puzzle card — see NodePanel's own prop. */
  cardFill?: { value: string | undefined; onChange: (color: string | null) => void } | null;
  /** The viewer's own feeling about this thought — see NodePanel's own prop. */
  feeling?: { value: Feeling | undefined; onChange: (feeling: Feeling | null) => void } | null;
  /** The card's own look, for its owner — see NodePanel's own prop. */
  cardLook?: CardLook;
  textLocked: boolean;
  /** Why this ghost of a leveled template can't be written in yet (utils/templateLevels.ts); absent once it can. */
  levelLock?: string;
  /** Where the leveled template grown from this node stands, if one was. */
  levelProgress?: TemplateProgress;
  onToggleLock?: () => void;
  /** Calls this parent's far nodes back in — see NodePanel's own prop. */
  onMagnet?: () => Promise<number>;
  /** Lays this parent's nodes out round it — see NodePanel's own prop. */
  onArrange?: (layout: MagnetLayout) => Promise<number>;
  /** Change parent: pick another node to hang this one from. */
  onChangeParent?: () => void;
  /** Auto-pack (utils/autoPack.ts): set on a parent — tucks its branch in, or opens it again when `autoPacked`. */
  onAutoPack?: () => void;
  autoPacked?: boolean;
  /** Swap with parent: this node takes its parent's place as head of the zone. */
  onSwapWithParent?: () => void;
  /** Turn into a question: this answered ghost's prompt becomes a Question node it hangs from. */
  onPromptToQuestion?: () => void;
  /** Move to a map: on an Inbox note, sends it (with its branch) to another map. */
  onMoveToMap?: () => void;
  textareaRef: RefObject<HTMLTextAreaElement>;
  readonlyTextRef: RefObject<HTMLDivElement>;
  textDraft: string;
  setTextDraft: (text: string) => void;
  expanded: boolean;
  setExpanded: Dispatch<SetStateAction<boolean>>;
  textHeight: number | null;
  copied: boolean;
  templateKind: NodeTemplateKind | null;
  /** Resolves true unless the save failed. */
  onTextSave: () => Promise<boolean>;
  /** Copies this node's text, or (from the Copy menu) its zone's or the tree above it. */
  onCopyText: (scope: CopyScope) => void;
  /** What the Copy menu offers besides the node itself. Unset: Copy copies the node straight away. */
  copyScopes?: { zone: boolean; above: boolean };
  /** "Extract text…" for a zone's parent: the zone's text as one document. Unset on a node that heads no zone. */
  onExtractText?: () => void;
  onDelete: () => void;
  onTemplate: (kind: NodeTemplateKind) => void;
  onClose: () => void;
  /** The node's pictures (ImagesSection), shown after the text and its buttons (Save change). */
  imagesSection?: ReactNode;
  /** A picture's dot: the picture's dots, shown first, above the text (nodePanel/PictureDots.tsx). */
  pictureMap?: ReactNode;
  /** A picture's dot: its other dots, listed after the text, its buttons and pictures. */
  pictureList?: ReactNode;
  /** Pictures dropped anywhere on the post box. Unset when this viewer can't add any. */
  onDropImages?: (files: File[]) => void;
  /** Saves the text, then opens the previous (-1) or next (1) node — the arrow keys at either end of the text. */
  onStepNode?: (dir: -1 | 1) => void;
  /** "Split into nodes" on this node's text (map/TextToNodesModal.tsx's split mode); absent when it can't be split. */
  onSplitText?: (text: string) => void;
  /** Puts text pasted past MAX_NODE_TEXT into new nodes carrying on from this one; absent where it can't be offered. */
  onCarryText?: (rest: string) => Promise<boolean>;
  /** Opens the panel's Modify tab — offered in the arrow's list beside the text. */
  onOpenModify?: () => void;
}

// NodePanel's Info tab: the node's title and full text (editable in place for
// its owner), the puzzle card's fill, lock, copy/delete, and — on a node with
// no branch yet — growing a template from it.
export function InfoTab({ node, isCreator, busy, cardFill, feeling, cardLook, textLocked, levelLock, levelProgress, onToggleLock, onMagnet, onArrange, onChangeParent, onSwapWithParent, onPromptToQuestion, onMoveToMap, onAutoPack, autoPacked = false, textareaRef, readonlyTextRef, textDraft, setTextDraft, expanded, setExpanded, textHeight, copied, templateKind, onTextSave, onCopyText, copyScopes, onExtractText, onDelete, onTemplate, onClose, imagesSection, pictureMap, pictureList, onDropImages, onStepNode, onSplitText, onCarryText, onOpenModify }: Props) {
  const { t } = useI18n();
  const [dragOver, setDragOver] = useState(false);
  // Pasted text that didn't fit (utils/nodeText.ts), offered for a new node.
  const [overflow, setOverflow] = useState<string | null>(null);
  const [carrying, setCarrying] = useState(false);
  useEffect(() => setOverflow(null), [node.nodeId]);
  // A text with formulas reads rendered (utils/mathText.ts), and only turns
  // back into its raw text for editing once tapped; leaving the field (which
  // saves) shows it rendered again.
  const [editing, setEditing] = useState(false);
  useEffect(() => setEditing(false), [node.nodeId]);
  const startEditing = () => setEditing(true);
  useEffect(() => {
    if (!editing) return;
    const ta = textareaRef.current;
    if (!ta || document.activeElement === ta) return;
    ta.focus();
    const end = ta.value.length;
    ta.setSelectionRange(end, end);
  }, [editing, textareaRef]);
  // What saving would change (NodePanel's saveField skips empty or unchanged text).
  const textChanged = textDraft.trim() !== "" && textDraft.trim() !== node.text;
  // The text box is open to its owner, unless they locked it or its round of a template hasn't come yet.
  const writable = isCreator && !textLocked && !levelLock;
  const showRendered = writable && !editing && hasMath(textDraft);
  // The arrow beside the text box lists the same tools as the buttons below,
  // each saving the text first (like Split), so a thought just typed is kept.
  const saveThen = (action: () => void) => () => void onTextSave().then((ok) => ok && action());
  const quickTools: QuickTool[] = ([
    onOpenModify && { id: "modify", icon: "⚙", label: t.map.panelTabs.modify, run: saveThen(onOpenModify) },
    onChangeParent && { id: "change-parent", icon: "↪", label: t.ui.canvas.changeParent, title: t.ui.canvas.changeParentHint, run: saveThen(onChangeParent) },
    onSwapWithParent && {
      id: "swap-parent",
      icon: "⇅",
      label: t.ui.canvas.swapWithParent,
      title: t.ui.canvas.swapWithParentHint,
      run: saveThen(() => {
        feature("swap_parent");
        onSwapWithParent();
      }),
    },
    onAutoPack && {
      id: "auto-pack",
      icon: autoPacked ? "⊕" : "⊖",
      label: autoPacked ? t.ui.autoPack.unpack : t.ui.autoPack.pack,
      title: t.ui.autoPack.hint,
      run: saveThen(onAutoPack),
    },
    onMagnet && { id: "magnet", icon: "🧲", label: t.ui.display.magnet, title: t.ui.display.magnetHint, run: saveThen(() => void onMagnet().catch(() => {})) },
    onSplitText && {
      id: "split",
      icon: "✂",
      // The label carries its own ✂ already.
      label: t.ui.textNodes.splitEntry.replace(/^✂\s*/, ""),
      title: t.ui.textNodes.splitEntryTitle,
      run: saveThen(() => onSplitText((writable && textDraft.trim()) || node.text)),
    },
    onExtractText && { id: "extract", icon: "📄", label: t.ui.node.extractText, title: t.ui.node.extractTextTitle, run: saveThen(onExtractText) },
    onPromptToQuestion && { id: "to-question", icon: "❓", label: t.ui.canvas.promptToQuestion, title: t.ui.canvas.promptToQuestionHint, run: saveThen(onPromptToQuestion) },
    onMoveToMap && { id: "move-to-map", icon: "➜", label: t.ui.inbox.moveToMap, run: saveThen(onMoveToMap) },
    isCreator && onToggleLock && {
      id: "lock",
      icon: textLocked ? "🔓" : "🔒",
      label: textLocked ? t.ui.display.unlockBlock : t.ui.display.lockBlock,
      // Unlocking can't wait on a save: a locked text has nothing to save.
      run: textLocked ? onToggleLock : saveThen(onToggleLock),
    },
  ] as (QuickTool | false | undefined)[]).filter((x): x is QuickTool => !!x);
  return (
    <div className="mt-2">
      {pictureMap}
      {/* The node's title, when it has one — read-only here for
          everyone; the owner edits it under Modify. */}
      {node.title && <div className="mb-2 text-[0.95rem] font-semibold text-ink"><MathText text={node.title} /></div>}
      {levelProgress && <LevelProgress progress={levelProgress} />}
      {levelLock && (
        <div data-testid="level-lock" role="note" className="mb-2 rounded-lg border border-line bg-surface-2 px-[0.7rem] py-[0.45rem] text-[0.8rem] text-ink-soft">
          {levelLock}
        </div>
      )}
      {/* The text box, with the tools arrow beside it; a picture dropped on
          it joins the node's pictures, which are shown under the buttons below. */}
      <div className="flex items-start gap-[0.4rem]">
      <div
        className={`min-w-0 flex-1 overflow-hidden rounded-lg border focus-within:outline focus-within:-outline-offset-1 focus-within:outline-2 focus-within:outline-accent ${
          dragOver ? "border-accent bg-accent-soft" : `border-line ${writable ? "bg-surface" : "bg-surface-2"}`
        }`}
        onDragOver={(e) => {
          if (!onDropImages || !Array.from(e.dataTransfer.types).includes("Files")) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          setDragOver(false);
          if (!onDropImages) return;
          const files = imageFilesFrom(e.dataTransfer);
          if (files.length === 0) return;
          e.preventDefault();
          onDropImages(files);
        }}
      >
        {showRendered ? (
          <div
            ref={readonlyTextRef}
            data-testid="formula-rendered"
            tabIndex={0}
            role="button"
            aria-label={t.ui.node.textLabel}
            title={t.ui.common.edit}
            onClick={startEditing}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                startEditing();
              }
            }}
            className={`min-h-[2.75rem] w-full cursor-text overflow-y-auto bg-transparent px-[0.7rem] py-[0.55rem] text-[0.88rem] leading-relaxed whitespace-pre-wrap break-words text-ink ${expanded || textHeight != null ? "max-h-none" : "max-h-[40vh]"}`}
            style={!expanded && textHeight != null ? { height: textHeight } : undefined}
          >
            <MathText text={textDraft} />
          </div>
        ) : writable ? (
          <textarea
            id="node-text"
            ref={textareaRef}
            aria-label={t.ui.node.textLabel}
            rows={1}
            maxLength={MAX_NODE_TEXT}
            value={textDraft}
            // A ghost's prompt (see NodeDoc.prompt) is the question to answer here.
            placeholder={node.prompt || undefined}
            onChange={(e) => setTextDraft(e.target.value)}
            onPaste={onCarryText ? (e) => pasteKeepingOverflow(e, setTextDraft, setOverflow) : undefined}
            // readOnly, not disabled, while a save is out: a disabled field
            // drops focus (closing a phone's keyboard) and Safari repaints it
            // pale, a flash on every save.
            readOnly={busy}
            onKeyDown={(e) => {
              // Up/Left at the very start of the text, or Down/Right at the
              // very end, saves and moves on to the previous/next node (see
              // utils/nodeOrder.ts) — Alt+arrow does it from anywhere.
              if (onStepNode && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
                const ta = e.currentTarget;
                const atStart = ta.selectionStart === 0 && ta.selectionEnd === 0;
                const atEnd = ta.selectionStart === ta.value.length && ta.selectionEnd === ta.value.length;
                const back = (e.key === "ArrowUp" || e.key === "ArrowLeft") && (atStart || e.altKey);
                const forward = (e.key === "ArrowDown" || e.key === "ArrowRight") && (atEnd || e.altKey);
                if (back || forward) {
                  e.preventDefault();
                  void onTextSave().then((ok) => ok && onStepNode(back ? -1 : 1));
                  return;
                }
              }
              // Mobile has no Shift key to reach alongside a virtual
              // keyboard's Enter/return, so plain Enter has to behave
              // like a normal textarea there too (insert a newline,
              // "another row," same as Shift+Enter below) — saving is
              // onBlur's job only (tapping the visible strip of canvas
              // outside the panel already does this). Desktop keeps its
              // existing plain-Enter-saves shortcut, Shift+Enter still
              // its own newline escape hatch.
              if (e.key === "Enter" && !e.shiftKey && !isMobileViewport()) {
                e.preventDefault();
                // Saves, then closes the panel — editing is done.
                void onTextSave().then((ok) => ok && onClose());
              }
              // Shift+Enter (desktop), or plain Enter on mobile: no
              // preventDefault — the textarea's own default behavior
              // (insert a newline) is exactly what's wanted here.
            }}
            onFocus={startEditing}
            onBlur={() => {
              setEditing(false);
              void onTextSave();
            }}
            className={`block min-h-[2.75rem] w-full resize-y border-0 bg-transparent px-[0.7rem] py-[0.55rem] text-[0.88rem] leading-relaxed font-[inherit] text-ink focus:outline-none ${expanded || textHeight != null ? "max-h-none" : "max-h-[40vh]"}`}
            // Remounted after the rendered view: keep the size the panel resize gave it.
            style={!expanded && textHeight != null ? { height: textHeight } : undefined}
          />
        ) : (
          // Focusable so the keyboard can scroll a long text.
          <div
            ref={readonlyTextRef}
            tabIndex={0}
            role="region"
            aria-label={t.ui.node.textLabel}
            className={`min-h-[2.75rem] w-full overflow-y-auto bg-transparent px-[0.7rem] py-[0.55rem] text-[0.88rem] leading-relaxed whitespace-pre-wrap text-ink ${expanded || textHeight != null ? "max-h-none" : "max-h-[40vh]"}`}
            style={!expanded && textHeight != null ? { height: textHeight } : undefined}
          >
            {node.text ? <MathText text={node.text} /> : node.prompt ? <span className="text-ink-soft italic">{node.prompt}</span> : null}
          </div>
        )}
      </div>
      <QuickTools tools={quickTools} />
      </div>
      {overflow && onCarryText && (
        <TextOverflowOffer
          className="mt-2"
          rest={overflow}
          busy={carrying}
          onCarry={() => {
            setCarrying(true);
            // The text is saved first (the field's blur does it too), so the
            // new node carries on from what this one now says.
            void onTextSave()
              .then((ok) => ok && onCarryText(overflow))
              .then((ok) => ok && setOverflow(null))
              .finally(() => setCarrying(false));
          }}
          onLeave={() => setOverflow(null)}
        />
      )}
      <div className="mt-2 flex flex-wrap items-center gap-[0.5rem]">
        <button
          className="inline-flex cursor-pointer items-center justify-center gap-[0.4rem] rounded-lg border border-line bg-surface px-[0.65rem] py-[0.35rem] text-[0.78rem] font-semibold text-ink transition-[background-color,border-color,opacity] duration-[120ms] enabled:hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => setExpanded((v) => !v)}
          title={expanded ? t.ui.node.collapseTitle : t.ui.node.expandTitle}
        >
          {expanded ? t.ui.node.collapse : t.ui.node.expand}
        </button>
        {writable && (
          // Edit, then confirm: before any change it puts the cursor in the
          // text; once the text differs from what's saved it becomes "Save
          // change", which saves and closes the panel like Enter does — the
          // one way to confirm an edit on a phone, where Enter is a newline.
          <button
            type="button"
            data-text-edit
            className={`inline-flex cursor-pointer items-center justify-center gap-[0.4rem] rounded-lg border px-[0.65rem] py-[0.35rem] text-[0.78rem] font-semibold transition-[background-color,border-color,opacity] duration-[120ms] disabled:cursor-not-allowed disabled:opacity-50 ${
              textChanged ? "border-accent bg-accent text-white enabled:hover:opacity-90" : "border-line bg-surface text-ink enabled:hover:bg-surface-2"
            }`}
            // Keeps the text box from blurring first: its blur would save and
            // lock the buttons mid-tap, losing the click.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (textChanged) void onTextSave().then((ok) => ok && onClose());
              else if (textareaRef.current) textareaRef.current.focus();
              // Text with formulas shows rendered: open its raw text to edit.
              else startEditing();
            }}
            disabled={busy && textChanged}
            title={textChanged ? t.ui.node.saveTextTitle : undefined}
          >
            {textChanged ? t.ui.node.saveText : t.ui.common.edit}
          </button>
        )}
        <CopyMenu copied={copied} scopes={copyScopes} onCopy={onCopyText} />
        {onExtractText && (
          <button
            type="button"
            data-extract-text
            className="inline-flex cursor-pointer items-center justify-center gap-[0.4rem] rounded-lg border border-line bg-surface px-[0.65rem] py-[0.35rem] text-[0.78rem] font-semibold text-ink transition-[background-color,border-color,opacity] duration-[120ms] enabled:hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
            title={t.ui.node.extractTextTitle}
            onClick={onExtractText}
          >
            {t.ui.node.extractText}
          </button>
        )}
        {onSplitText && (
          <button
            type="button"
            data-split-node
            className="inline-flex cursor-pointer items-center justify-center gap-[0.4rem] rounded-lg border border-line bg-surface px-[0.65rem] py-[0.35rem] text-[0.78rem] font-semibold text-ink transition-[background-color,border-color,opacity] duration-[120ms] enabled:hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
            title={t.ui.textNodes.splitEntryTitle}
            // Keeps the text box from blurring (its blur saves and disables
            // the buttons mid-tap, losing the click); the click saves instead,
            // so the split cuts up what's on screen.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() =>
              void onTextSave().then((ok) => ok && onSplitText((writable && textDraft.trim()) || node.text))
            }
          >
            {t.ui.textNodes.splitEntry}
          </button>
        )}
        {isCreator && (
          <button
            className="inline-flex cursor-pointer items-center justify-center gap-[0.4rem] rounded-lg border border-danger-bg bg-danger-bg px-[0.65rem] py-[0.35rem] text-[0.78rem] font-semibold text-danger transition-[background-color,border-color,opacity] duration-[120ms] enabled:hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={onDelete}
            disabled={busy}
          >
            {t.ui.common.delete}
          </button>
        )}
      </div>
      {/* The pictures come after the text and its Save change, so the words
          are read and confirmed first. Pictures dropped here land too. */}
      {imagesSection && (
        <div
          data-testid="info-pictures"
          className={`mt-2 overflow-hidden rounded-lg border ${dragOver ? "border-accent bg-accent-soft" : "border-line"}`}
          onDragOver={(e) => {
            if (!onDropImages || !Array.from(e.dataTransfer.types).includes("Files")) return;
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            setDragOver(false);
            if (!onDropImages) return;
            const files = imageFilesFrom(e.dataTransfer);
            if (files.length === 0) return;
            e.preventDefault();
            onDropImages(files);
          }}
        >
          {imagesSection}
        </div>
      )}
      {pictureList}
    <div className="mt-3">
      {(onChangeParent || onSwapWithParent || onPromptToQuestion || onMoveToMap || onAutoPack) && (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {onAutoPack && (
            <button
              type="button"
              data-auto-pack
              aria-pressed={autoPacked}
              className={`cursor-pointer rounded-md border px-2 py-[0.2rem] text-[0.75rem] font-semibold hover:bg-surface-2 ${
                autoPacked ? "border-accent text-accent-ink" : "border-line text-ink"
              }`}
              title={t.ui.autoPack.hint}
              onClick={onAutoPack}
            >
              {autoPacked ? `⊕ ${t.ui.autoPack.unpack}` : `⊖ ${t.ui.autoPack.pack}`}
            </button>
          )}
          {onChangeParent && (
            <button
              type="button"
              data-change-parent
              className="cursor-pointer rounded-md border border-line px-2 py-[0.2rem] text-[0.75rem] font-semibold text-ink hover:bg-surface-2"
              title={t.ui.canvas.changeParentHint}
              onClick={onChangeParent}
            >
              ↪ {t.ui.canvas.changeParent}
            </button>
          )}
          {onSwapWithParent && (
            <button
              type="button"
              data-swap-parent
              className="cursor-pointer rounded-md border border-line px-2 py-[0.2rem] text-[0.75rem] font-semibold text-ink hover:bg-surface-2"
              title={t.ui.canvas.swapWithParentHint}
              onClick={() => {
                feature("swap_parent");
                onSwapWithParent();
              }}
            >
              ⇅ {t.ui.canvas.swapWithParent}
            </button>
          )}
          {onPromptToQuestion && (
            <button
              type="button"
              data-prompt-to-question
              className="cursor-pointer rounded-md border border-line px-2 py-[0.2rem] text-[0.75rem] font-semibold text-ink hover:bg-surface-2"
              title={t.ui.canvas.promptToQuestionHint}
              onClick={onPromptToQuestion}
            >
              ❓ {t.ui.canvas.promptToQuestion}
            </button>
          )}
          {onMoveToMap && (
            <button
              type="button"
              data-move-to-map
              className="cursor-pointer rounded-md border border-line px-2 py-[0.2rem] text-[0.75rem] font-semibold text-ink hover:bg-surface-2"
              onClick={onMoveToMap}
            >
              ➜ {t.ui.inbox.moveToMap}
            </button>
          )}
        </div>
      )}
      {(onMagnet || onArrange) && <MagnetButton onMagnet={onMagnet} onArrange={onArrange} />}
      {isCreator && onToggleLock && (
        // Lock/unlock: a locked block can't be moved, clicked into
        // another piece or have its text edited.
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={`cursor-pointer rounded-md border px-2 py-[0.2rem] text-[0.75rem] font-semibold hover:bg-surface-2 ${
              textLocked ? "border-accent bg-surface-2 text-accent" : "border-line text-ink"
            }`}
            aria-pressed={textLocked}
            onClick={onToggleLock}
          >
            {textLocked ? `🔓 ${t.ui.display.unlockBlock}` : `🔒 ${t.ui.display.lockBlock}`}
          </button>
          {textLocked && <span className="text-[0.75rem] text-ink-soft">{t.ui.display.blockLocked}</span>}
        </div>
      )}
      {feeling && (
        // The viewer's own feeling — never shown to anyone else.
        <div className="mb-3 flex flex-wrap items-center gap-[0.4rem]" data-testid="feeling-row">
          <span className="mr-1 text-[0.75rem] font-semibold text-ink-soft" title={t.ui.feelings.privateHint}>
            {t.ui.feelings.question}
          </span>
          <FeelingPicker size="sm" value={feeling.value} onChange={feeling.onChange} label={t.ui.feelings.question} noneLabel={t.ui.feelings.none} />
        </div>
      )}
      {cardFill && (
        // The puzzle card's own fill — the viewer's choice, not shared.
        <div className="mb-3 flex flex-wrap items-center gap-[0.4rem]">
          <span className="mr-1 text-[0.75rem] font-semibold text-ink-soft">{t.ui.display.cardColor}</span>
          {CARD_FILL_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`h-[22px] w-[22px] cursor-pointer rounded-full border-2 border-line${
                cardFill.value === c ? " outline outline-2 outline-offset-2 outline-accent" : ""
              }`}
              style={{ background: c }}
              aria-label={c}
              aria-pressed={cardFill.value === c}
              onClick={() => cardFill.onChange(c)}
            />
          ))}
          <button
            type="button"
            className={`cursor-pointer rounded-md border border-line px-2 py-[0.1rem] text-[0.72rem] hover:bg-surface-2 ${
              cardFill.value ? "text-ink" : "font-semibold text-accent"
            }`}
            onClick={() => cardFill.onChange(null)}
          >
            {t.ui.display.cardColorReset}
          </button>
        </div>
      )}
      {cardLook && (
        // The card's own text size, outline and size — its owner's, shared
        // with every member like its spot on the board.
        <div className="mb-3 flex flex-wrap items-center gap-[0.4rem]" data-testid="card-look">
          <span className="mr-1 text-[0.75rem] font-semibold text-ink-soft">{t.ui.display.cardText}</span>
          {(["−", "+"] as const).map((sign) => {
            const font = cardLook.font ?? CARD_FONT_DEFAULT;
            const next = Math.min(CARD_FONT_MAX, Math.max(CARD_FONT_MIN, font + (sign === "+" ? 2 : -2)));
            return (
              <button
                key={sign}
                type="button"
                aria-label={`${t.ui.display.cardText} ${sign}`}
                className="h-[24px] min-w-[28px] cursor-pointer rounded-md border border-line px-2 text-[0.8rem] font-semibold text-ink hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={next === font}
                onClick={() => cardLook.onChange({ cardFont: next })}
              >
                {sign === "+" ? "A+" : "A−"}
              </button>
            );
          })}
          <span className="ml-2 mr-1 text-[0.75rem] font-semibold text-ink-soft">{t.ui.display.cardShape}</span>
          {CARD_SHAPES.map((shape) => {
            const active = (cardLook.shape ?? "rounded") === shape;
            const label =
              shape === "rounded" ? t.ui.display.cardShapeRounded : shape === "square" ? t.ui.display.cardShapeSquare : t.ui.display.cardShapeRound;
            return (
              <button
                key={shape}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={active}
                className={`flex h-[24px] w-[30px] cursor-pointer items-center justify-center rounded-md border hover:bg-surface-2 ${active ? "border-accent" : "border-line"}`}
                onClick={() => cardLook.onChange({ cardShape: shape === "rounded" ? null : shape })}
              >
                <span
                  aria-hidden
                  className="block h-[12px] w-[18px] border-[1.5px] border-ink-soft"
                  style={{ borderRadius: shape === "rounded" ? 4 : shape === "square" ? 0 : 9999 }}
                />
              </button>
            );
          })}
          {cardLook.sized && (
            <button
              type="button"
              className="ml-1 cursor-pointer rounded-md border border-line px-2 py-[0.1rem] text-[0.72rem] text-ink hover:bg-surface-2"
              onClick={() => cardLook.onChange({ cardW: null, cardH: null })}
            >
              {t.ui.display.cardFitText}
            </button>
          )}
        </div>
      )}
      {/* Just the text — extendable (a generous min-height so even a
          short claim doesn't look cramped) and scrollable (capped at
          max-h so a long one scrolls in place instead of pushing the
          rest of the sheet, and this whole panel, off-screen, unless
          expanded — see the Expand/Collapse button below, and its own
          doc comment on the `expanded` state above for why that's a
          real button now rather than just this box's native CSS
          resize handle). Owner gets the same editable textarea
          NodePanel has always used here (Enter/blur-to-save, mobile's
          own Enter-inserts-a-newline handling below, unchanged);
          anyone else gets a plain read-only, same-sized block —
          reading a node's full text shouldn't require owning it. */}
    </div>
    {templateKind && (
      <div className="mt-4 rounded-lg border border-line bg-surface-2 p-3">
        <div className="text-[0.78rem] font-semibold text-ink-soft">
          {templateKind === "retry" ? t.ui.templates.retry.title : t.ui.templates.section}
        </div>
        <p className="mt-1 text-[0.78rem] text-ink-soft">{t.ui.templates[templateKind].hint}</p>
        <button
          type="button"
          className="mt-2 inline-flex cursor-pointer items-center rounded-lg border border-accent bg-accent-soft px-3 py-[0.4rem] text-[0.85rem] font-semibold text-accent-ink disabled:cursor-not-allowed disabled:opacity-50"
          disabled={busy}
          // Same as Split: the text box's blur would save and disable this
          // button mid-tap, so a thought just typed ate the first tap. The
          // tap saves the text itself, then grows the template.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void onTextSave().then((ok) => ok && onTemplate(templateKind))}
        >
          {t.ui.templates[templateKind].button}
        </button>
      </div>
    )}
    </div>
  );
}

// The parent's magnet: one press pulls its own nodes that sit outside its zone
// back in, and says so when they were all close already. With More tools it
// also offers a few layouts to lay them out round the parent
// (utils/magnetLayouts.ts); undo puts them back.
function MagnetButton({ onMagnet, onArrange }: { onMagnet?: () => Promise<number>; onArrange?: (layout: MagnetLayout) => Promise<number> }) {
  const { t } = useI18n();
  const [state, setState] = useState<"idle" | "busy" | "none">("idle");
  async function run(action: () => Promise<number>) {
    setState("busy");
    try {
      setState((await action()) === 0 ? "none" : "idle");
    } catch {
      setState("idle");
    }
  }
  const chip =
    "cursor-pointer rounded-md border border-line px-2 py-[0.2rem] text-[0.75rem] font-semibold text-ink hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      {onMagnet && (
        <button type="button" className={chip} title={t.ui.display.magnetHint} disabled={state === "busy"} onClick={() => void run(onMagnet)}>
          🧲 {t.ui.display.magnet}
        </button>
      )}
      {onArrange && (
        <span role="group" aria-label={t.ui.display.magnetLayouts} className="flex flex-wrap items-center gap-1">
          <span className="text-[0.75rem] text-ink-soft">{t.ui.display.magnetLayouts}</span>
          {MAGNET_LAYOUTS.map((layout) => (
            <button
              key={layout}
              type="button"
              className={chip}
              title={t.ui.display.magnetLayoutHint[layout]}
              disabled={state === "busy"}
              onClick={() => void run(() => onArrange(layout))}
            >
              {MAGNET_LAYOUT_ICON[layout]} {t.ui.display.magnetLayout[layout]}
            </button>
          ))}
        </span>
      )}
      {state === "none" && <span className="text-[0.75rem] text-ink-soft">{t.ui.display.magnetNone}</span>}
    </div>
  );
}

const MAGNET_LAYOUT_ICON: Record<MagnetLayout, string> = { ring: "◯", tree: "🌳", sides: "⇆" };
