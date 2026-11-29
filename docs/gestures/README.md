# Design before code: new gestures

A gesture is anything a finger or mouse does on the map that isn't a plain button press: a drag, a
hold, a tap on a special spot, a right-click, a pinch, a key, or a new mode that changes what those
do. Gestures are where this app has churned most. Change-parent went through dragging the arrow, a
circle, its own mode and then losing the circle in about 48 hours; Pac-Man took six PRs. Each round
was fine on its own, but together they mean the design was decided in code.

So a new gesture, or a change to how an existing one behaves, goes through three steps, in order:

1. **One sketch.** Copy [TEMPLATE.md](TEMPLATE.md) to `docs/gestures/<short-name>.md` and fill it in:
   what the user wants to do, the gesture on touch and on mouse, a picture of the before and after
   (a phone photo of paper, a Figma frame, or ASCII in the file is enough), and which of the
   gestures below it could be confused with. Ten minutes, not a spec.
2. **One quick test.** Before writing the feature, show the sketch (or a throwaway click-through) to
   one or two people who haven't seen it, give them the task without saying the gesture, and write
   down in the same file what they tried first and where they got stuck. If nobody else is around,
   try it yourself on a phone, one-handed. Change the sketch until the first thing people try is the
   thing that works.
3. **One PR.** Build it in a single PR that links the sketch file, follows what the test settled, and
   updates the inventory below and the feature in [Frontend/web/README.md](../../Frontend/web/README.md).
   If the gesture is one of the main ones, update the first-map hint (`map/GestureHint.tsx`,
   `gestureHint` in `i18n/uiStrings.ts`, all four languages) too.

If the test or review shows the design was wrong, go back to step 1 and change the sketch rather than
trying a new variant in a follow-up PR. Fixing a bug in a gesture that otherwise works as designed
doesn't need this.

## Gestures in the map today

Check a new gesture against these. Two gestures that start the same way (a hold, a drag from a
node) must be told apart by something the user can see before they let go.

| Where | Touch | Mouse | Does |
|---|---|---|---|
| Node (any: an attack, a card, one with pictures) | Tap | Click, or double-click on the text to edit | Opens its panel on Info, centered, its ring of ghosts up ([sketch](tap-opens-node.md)) |
| Another node, a panel open | Tap | Click | Opens its panel beside the open ones (phone 2, tablet 6, computer 8; the oldest closes past that), tiled without overlapping; each ✕ closes one ([sketch](several-panels.md)) |
| Ring of ghosts | Tap a ghost | Click a ghost | Picks it out: *Make this a …* (change the node's type), *New …*, or a starter phrase; tap again adds a thought of that type ([sketch](ghost-change-type.md)) |
| Ring of ghosts | Drag a type out | Drag a type out | Sketches a new branch where it's let go |
| Ring of ghosts, ⋯ ghost | Tap | Click | Shows every type on the ring instead of only the map kind's own; again goes back ([sketch](ring-types-by-kind.md)) |
| Toolbar ☑, then a node | Tap | Click | Select mode: picks or drops just that node, any kind, anyone's; no panel, no drag. Empty canvas, zones, Enter and Esc do nothing; only *Done* or ☑ leaves ([sketch](select-mode.md)) |
| Picked node, ☑ and ✥ both on | Drag | Drag | Moves every picked node of yours together; a tap still picks or drops one; unpicked nodes never drag ([sketch](select-move.md)) |
| Node, Move mode (✥) | Drag | Drag | Moves it; glues to a card it lands beside; joins a zone it's dropped on; never lays its zone over another zone, landing at the nearest spot that keeps them apart ([sketch](zones-apart.md)) (a card in the cards view only moves clear of other cards) |
| Node (any, any mode but Select) | Hold still ½ s, lift | Right-click | Node menu: create branch, open, edit, change type, select, cut, delete, *More ›* for the rest ([sketch](node-menu-crud.md)) |
| Node | — | Shift+click | Adds it to a group selection |
| Group member | Drag | Drag | Moves the group, the others following its path |
| Node, not Move mode | Swipe | Drag | Pans the map |
| Empty canvas | Drag | Drag | Pans (touch) / marquee-selects (mouse) |
| Empty canvas | Hold (½ s) | Right-click | Canvas menu: paste here, paste text, extract text, new node, templates, draw a picture, text → nodes, Quiz me ([sketch](canvas-tap-menu.md)) |
| Node menu *Cut*, selection *Cut* | Tap | Click, or Ctrl/Cmd+X | Copies the node with its branch (or the picked nodes) and removes your own; paste puts them down anywhere, a plain paste on the same map back in place ([sketch](cut-nodes.md)) |
| Empty canvas or a zone | Double-tap | Double-click | A blank new node right there (inside your own zone it joins the zone) ([sketch](double-tap-new-node.md)) |
| Card side handle | Drag onto a card | Drag onto a card | Links the two cards |
| Zone | Hold | Right-click | Zone menu: copy text, shape, delete, look |
| Change-parent mode | Tap a node | Click a node | Hangs the child from it (own parent: swap) |
| Number mode (Modify tab, *Start numbering here*) | Tap a node | Click a node | Gives it the next step number; Undo takes the last back, Finish / Esc / Enter ends ([sketch](number-in-order.md)) |
| Strong attack, discussion | Tap the attack | Hover it or its target | Pac-Man run to the node it hit |
| Parent's − / +N pill | Tap (− once the node is selected) | Click (− also on hover) | Packs its children in / opens them again; beside an icon, above a card ([sketch](pack-children.md)) |
| Packed parent (+N) | Double-tap | Double-click (instead of editing) | Opens its children again, as +N does ([sketch](double-tap-unpack.md)) |
| Picture caption | Tap | Click | Opens the picture's bar: − / + resize the whole picture, Move picks every dot for a group drag ([sketch](picture-resize.md)) |
| Picture card or picture icon (selected, or hovered), or a picture in the panel | Tap its 🔍 | Click its 🔍 | Opens the picture full screen: pinch / wheel zooms, drag moves, double-tap toggles 2.5×, ✕ or a tap off it closes ([sketch](picture-zoom.md)) |
| Minimap + | Tap | Click | Adds an area to the map and shows it (owner, up to five) ([sketch](map-areas.md)) |
| Minimap strip: All / 1–5 | Tap | Click | A thumbnail shows that area; *All* opens every area side by side to pick one ([sketch](map-areas.md)) |
| Canvas | Pinch | Ctrl+wheel, − / + | Zoom |
| Panel | Its arrows | Arrow keys | Step node to node, zone by zone: a parent and all its children, then the zones down each branch; the camera frames the whole zone ([sketch](zone-by-zone.md)) |
| Panel, zone chosen | Its arrows | Arrow keys | Step through the zone newest thought first, back into the past ([sketch](zone-creation-order.md)) |
| Canvas, first open | Tap | Click or wheel | Skip the entrance |
| Quiz me card | Tap, then Not yet / Shaky / Know it | Click or Space, then 1 / 2 / 3; ← back, Esc leaves; Ctrl/Cmd+Enter turns from the guess field | Turns the card to its answer (beside the reader's own written guess, if any), marks it and brings the next ([sketch](quiz-me.md)) |

Sources: [Frontend/web/README.md](../../Frontend/web/README.md), `hooks/useNodeDragAndDrop.ts`,
`hooks/useMarqueeSelect.ts`, `hooks/useCanvasDoubleTap.ts`, `hooks/useCanvasMode.ts`, `hooks/useTapChomp.ts`,
`hooks/useMapKeyboard.ts`, `hooks/usePictureEdit.ts`, `map/ZoneMenu.tsx`.
