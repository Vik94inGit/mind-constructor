# Hold or right-click a node: the node's own menu (create, open, change, delete, select)

Date: 2026-11-29 · PR: <link once it exists>

## What the user wants to do

"When I right-click or tap canvas offer me templates and so on, but tap or right-click node, CRUDS
for node and select" (Viktor).

What happens today:

- **Empty canvas**, hold ½ s or right-click: the canvas menu (paste, paste text, extract text, new
  node, templates, draw a picture, text → nodes, text → map, Quiz me). This already matches the ask.
- **Node, right-click**: a long menu that mixes the node's own actions with paste, extract text,
  zones, feeling, lock, links, puzzle pieces. Someone else's node (outside a discussion) gets no
  menu at all, its panel just opens. There is no *Select*.
- **Node, hold (touch)**: no menu. The hold quietly adds the node to a group selection (a puzzle
  card opens its menu instead), so on a phone the node's actions are only in its panel.

## The gesture

- **Touch:** hold a finger still on a node for ½ s and lift (the same hold as today). The node's
  menu opens at the finger. A tap still opens the node's panel, as today
  ([tap-opens-node](tap-opens-node.md)).
- **Mouse:** right-click a node (as today); a left click still opens its panel.
- **The menu** is the same on both, short, in this order (only what the viewer may do shows):

  | Row | Does | Who |
  |---|---|---|
  | ➕ New thought from here | starts a child branch (Create) | owner |
  | 👁 Open | opens the panel on Info (Read) | anyone |
  | ✏️ Change | opens the panel on Modify (Update), as the "Change opens Modify" fix names it | owner |
  | 🔁 Change type › | the type list | owner |
  | ☑ Select | turns Select mode on with this node already picked; tap more nodes to pick them, *Done* leaves ([select-mode](select-mode.md)) | anyone |
  | ✂ Cut | as today ([cut-nodes](cut-nodes.md)) | owner |
  | 🗑 Delete | as today, it can be restored from the Deleted list | owner |
  | ⋯ More › | the rest, unchanged: choose, split into nodes, remove links, lock, puzzle, zones, how I feel, paste here, paste text, extract text | as today |
  | ⚔ Attack | in a discussion, as today | as today |

- **What the user sees:** the node gets picked out as the finger holds (the small buzz it has
  today), then the menu. Nothing else changes until a row is picked.
- **How to leave:** tap or click outside the menu, or Esc. Esc in *More* or *Change type* goes back
  one level first.

## Sketch

```
hold / right-click a node                  hold / right-click empty canvas (unchanged)
+------------------------+                 +------------------------+
| ➕ New thought from here|                 | Paste here             |
| 👁 Open                 |                 | Paste text             |
| ✏️ Change               |                 | Extract text           |
| 🔁 Change type        › |                 | New node             › |
| ☑ Select               |                 | Analyze a problem      |
| ✂ Cut                  |                 | Make a decision  …     |
| 🗑 Delete               |                 | Draw a picture…        |
| ⋯ More                › |                 | Text → nodes here      |
+------------------------+                 +------------------------+
```

## Could be confused with

| Inventory gesture | How they're told apart |
|---|---|
| Node, tap: opens its panel | A tap is lifted well before ½ s. |
| Node, Move mode, hold still and lift: adds it to a group selection | **Changes:** the hold opens the menu instead, and its *Select* row does the picking. In Move mode a finger that moves still drags. Shift+click still adds to a group on a computer. |
| Node, not Move mode, swipe: pans | Moving more than 8 px cancels the hold. |
| Empty canvas, hold: canvas menu | Only a hold on empty canvas opens it; a hold on a node opens the node's menu. |
| Zone, hold: zone menu | A hold on a node inside a zone opens the node's menu; the zone's own menu stays on the zone's empty space. |
| Puzzle card, hold: its menu | Same menu now; the lock and puzzle rows move under *More*. |
| Select mode (☑), tap a node | Unchanged: in Select mode a hold does nothing new, a tap picks or drops. |

## Quick test

| Person | Tried first | Stuck on | Changed |
|---|---|---|---|
| Viktor (read the sketch, 29 Nov 2026) | holding a node on a phone, as sketched | nothing | nothing: "Yes it is" |

## Decision

Holding a node on touch (½ s, then lift, any node, anyone's, out of Select mode) or right-clicking
it opens the node's menu (`hooks/useNodeDragAndDrop.ts` `watchHold`, `onHold` in `pages/MapPage.tsx`).
The first level is the node's own actions: *Create branch*, *Open*, *Edit* (renamed *Change*, opening
Modify, by the "Change opens Modify" fix), *Change type ›*, *Select*, *Cut*,
*Delete*, then *More ›*, and *Attack* in a discussion. *Select* starts Select mode with this node alone
picked (`useChooseMode` `startChooseFrom(id, false)`); the old *Choose…* is *Select with branch* under
*More*. Someone else's node, which used to get no menu, gets *Open*, *Select* and its *More*. A hold no
longer adds a node to a group by itself; Shift+click still does on a computer.
