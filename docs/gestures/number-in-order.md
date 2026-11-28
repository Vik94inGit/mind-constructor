# Number nodes in order

Date: 2026-11-28 · PR: _link once it exists_

## What the user wants to do

"Add ordered or numerated nodes mode in node panel, start and finish numerating" (Viktor). I want to
number a run of thoughts 1, 2, 3… by tapping them in the order they go, without opening each one's
panel and typing its step number.

What exists today and why it isn't enough:

- **Step:** on a node's Modify tab (`Node.order`) numbers one node at a time: open it, type, close.
- **Number** in the Actions of select mode (☑) numbers picked nodes in the order they were picked,
  but it needs select mode first, and the numbers only appear once *Number* is pressed, so you can't
  see the order as you build it.
- **Order** in Present mode (`Map.slideOrder`) orders slides, not the nodes on the map.

## The gesture

- **Start:** on your own node's panel, Modify tab, beside *Step:*, a **Start numbering here** button.
  The node gets its step number at once (its own number if it has one, otherwise 1), the panel and
  the ring of ghosts go away, and a bar at the bottom says *Tap the node that comes next: it becomes 2*.
- **Touch:** tap the next node: it gets 2 on its badge right away, and the bar now says 3. Keep
  tapping. Swipe pans and pinch zooms as always; nodes don't drag while numbering.
- **Mouse / keyboard:** click does what a tap does. **Esc** or **Enter** = Finish.
- **What the user sees:** the step badge (the number already drawn on numbered nodes) appears on
  each node as it's tapped; the cursor is the crosshair the other picking modes use; the bar counts
  how many are numbered so far.
- **Refused taps:** a node already numbered in this run, or someone else's node, keeps its number;
  the bar says why.
- **How to leave or undo it:** **Undo** on the bar takes the last number back (the node gets back
  whatever number it had before). **Finish** (or Esc/Enter) ends the run and keeps the numbers.
  A tap on empty canvas does nothing, so a slip doesn't end the run.

## Sketch

```
before (panel open on "Boil water")           after (Start, then two taps)
+---------------------------------------+      +---------------------------------------+
|  (Boil water)   (Add tea)  (Pour)     |      |  (1 Boil water) (2 Add tea) (3 Pour)  |
|                                       |      |                                       |
| +-----------------------------------+ |      | +-----------------------------------+ |
| | Info  Modify*                     | |      | | Numbering: 3 numbered             | |
| | Step: [   ] [Start numbering here]| |      | | Tap the node that comes next:     | |
| +-----------------------------------+ |      | | it becomes 4      [Undo] [Finish] | |
+---------------------------------------+      +---------------------------------------+
```

## Could be confused with

- **Change-parent mode** (a node tapped becomes the parent): also started from the panel and also
  "tap a node". Told apart by the bar, which names what the tap does and shows the next number.
- **Select mode (☑) + Number**: picks first, numbers after. This mode numbers as you go, and is
  started from a node rather than the toolbar.

## Quick test

Not yet tested with someone else. Viktor: open a node's Modify tab, give the task "number these
three steps in order" without saying where the button is, and note what was tried first.

| Person | Tried first | Stuck on | Changed |
|---|---|---|---|
| | | | |

## Decision

A `number` canvas mode (`hooks/useCanvasMode.ts`) started from the Modify tab, driven by
`hooks/useNumbering.ts`, with its bar in `map/NumberingBar.tsx`. Each tap saves `Node.order` at once,
the same field Step:, select-mode Number, text export and the presentation's sibling order already
read, so a numbered run also plays in that order when presented.
