import { cleanPastedText, isShortPaste } from "../utils/pasteText";
import { feature } from "../utils/usage";
import type { TextNodesPlan } from "./useNodeCreation";

type Pt = { x: number; y: number };

interface Params {
  /** A free spot for one new node near `at`; null when the map has no room. */
  findSpot: (at: Pt) => Pt | null;
  /** useNodeCreation's createFromText: makes the note (and shows the node). */
  createFromText: (plan: TextNodesPlan) => Promise<void>;
  /** Opens Text → nodes at `at` with the text already filled in. */
  openTextNodes: (at: Pt, text: string, parentId: string | null) => void;
  showNotice: (message: string) => void;
  setActionError: (message: string | null) => void;
  strings: { pastedNote: string; noText: string; noRoom: string; readFailed: string };
}

// "Paste text" in a node's or the canvas's menu (right-click, or a hold on
// touch): whatever text was copied last, from anywhere, onto the map at the
// menu's spot. A short paragraph becomes one note straight away; a long or
// several-paragraph text opens Text → nodes with it filled in, to keep as one
// note or split (docs/gestures/paste-text.md). From a node's menu the note
// hangs from that node.
export function usePasteText({ findSpot, createFromText, openTextNodes, showNotice, setActionError, strings }: Params) {
  async function pasteText(at: Pt, parentId: string | null = null) {
    feature("copy_paste");
    let raw: string;
    try {
      // iPhone shows its own small "Paste" bubble here first, to allow it.
      raw = await navigator.clipboard.readText();
    } catch {
      setActionError(strings.readFailed);
      return;
    }
    const text = cleanPastedText(raw);
    if (!text) {
      showNotice(strings.noText);
      return;
    }
    if (!isShortPaste(text)) {
      openTextNodes(at, text, parentId);
      return;
    }
    const spot = findSpot(at);
    if (!spot) {
      setActionError(strings.noRoom);
      return;
    }
    try {
      await createFromText({
        text,
        rootType: "unknown",
        withRoot: true,
        rootParentId: parentId,
        pieces: [],
        packed: new Set(),
        spots: [spot],
      });
      showNotice(strings.pastedNote);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : strings.readFailed);
    }
  }

  /** False where the browser can't read the clipboard at all, so the row is left out. */
  const canPasteText = typeof navigator !== "undefined" && !!navigator.clipboard?.readText;

  return { pasteText, canPasteText };
}
