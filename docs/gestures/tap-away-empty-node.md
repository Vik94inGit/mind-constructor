# Tap away from an empty node removes it

Date: 2026-11-29 · PR: <link once it exists>

## What the user wants to do

"When user created empty node unintentionally, click/tap on canvas to delete it" (Viktor). A
double-tap on the canvas makes a blank node straight away; a stray double-tap should not leave a
blank "?" behind on the map.

## The gesture

- **Touch:** a blank node is open (its panel and ring of ghosts up). Tap empty canvas: the panel
  closes, as today, and the node goes too, because nothing was written in it.
- **Mouse / keyboard:** the same with a click on empty canvas, or Esc.
- **What the user sees:** the blank node fades out where it was. A small note at the bottom says
  *Empty thought removed* with **Undo** for a few seconds.
- **How to leave or undo it:** **Undo** on the note, or the map's Deleted list (it goes through
  `useDeletedNodes`, like any delete). To keep a blank node on purpose, write one word in it, give it
  a type from the ring, or hang something from it.
- **Which nodes count as empty:** your own node, made during this visit, still type *unknown*, no
  text, no pictures, no emoji, no children or links, not a ghost with a question and not a picture
  dot. A node someone else made, or one you made earlier, is never removed this way.

## Sketch

```
before (blank node open)            after (tapped the empty canvas)
+------------------------+          +------------------------+
|   ○  +-------+  ○      |          |                        |
|      |   ?   |         |          |                        |
|   ○  +-------+  ○      |   tap    |                        |
|        [tap here] ●    |  ─────►  |                        |
| [ panel: Info, empty ] |          | Empty thought removed  Undo |
+------------------------+          +------------------------+
```

## Could be confused with

| Inventory gesture | How they're told apart |
|---|---|
| Empty canvas, tap: closes the panel | Same tap; it only also removes the node when the node is blank. A node with anything in it closes as today. |
| Empty canvas, double-tap: blank new node | The first tap of a double-tap removes the open blank one, the second makes a new one where the finger is. So a second try at the right spot leaves one blank node, not two. |
| Tap another node | Moving to another node keeps the blank one (Viktor may be about to link it). Only a tap on empty canvas or Esc removes it. Open question below. |

## Quick test

Task to give: "You double-tapped by mistake and a blank thought appeared. Get rid of it."

| Person | Tried first | Stuck on | Changed |
|---|---|---|---|
| Viktor | | | |

Open question for the test: should tapping another node also remove the blank one?

## Decision

To fill after the test.
