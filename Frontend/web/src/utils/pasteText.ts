// "Paste text" from a node's or the canvas's menu (docs/gestures/paste-text.md):
// what came off the system clipboard, and whether it lands straight away as
// one note or opens "Text → nodes" first so the user can split it.

/** Longer than this, or more than one paragraph, and the text opens Text → nodes instead. */
export const SHORT_PASTE_MAX = 300;

/** The clipboard's text, tidied: no surrounding blank space, Windows line ends made plain. */
export function cleanPastedText(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\r\n?/g, "\n").trim();
}

/** One paragraph, up to SHORT_PASTE_MAX characters: made into a note without asking. */
export function isShortPaste(text: string): boolean {
  return text.length <= SHORT_PASTE_MAX && !/\n\s*\n/.test(text);
}
