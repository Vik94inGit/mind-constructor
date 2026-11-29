# Mind Constructor — Web

React + TypeScript + Vite frontend for the Mind Constructor API (see
[`../../Backend/docs/api-guide.html`](../../Backend/docs/api-guide.html) for the REST reference and
[`../../Backend/CLAUDE.md`](../../Backend/CLAUDE.md) for the domain model).

## Setup

```bash
npm install
cp .env.example .env   # set VITE_API_URL if the backend isn't on localhost:3000
npm run dev
```

The backend must be running (`npm run dev` in `Backend/`) and reachable at `VITE_API_URL`.

## What's here

- **Auth** (`/login`, `/register`) — email/password or "Sign in with Google" (one endpoint for
  both registering and logging in); the session is an httpOnly cookie kept in Redis on the backend. "Try it without an account"
  spins up a throwaway demo account with its own seeded map (*Should I change jobs?*, a personal
  decision in Personal mode) — nothing to configure to try it.
- **Think it through** (`/think`) — a guided, writing-first way to start a map, opened from the
  dashboard's "What's on your mind?" box. Four steps: pick what kind of thinking it is and write the
  central thought; answer one guiding question at a time (Enter adds a thought, Enter on an empty
  line moves to the next question) while a live preview of the map grows beside it; check each
  thought's kind and what it hangs from; then name it, choose Personal or Discussion, and the
  thoughts are built into a real map laid out in the same shape as the preview (both drawn from
  `utils/shapeLayout.ts`): the thoughts on the center sit round a circle, a square or an
  equilateral triangle, each deeper one a step out from the one it hangs from, and the zone rules
  only nudge what would cover another node or cross a castle wall. The draft is kept in the browser until then. See
  `src/pages/ThinkPage.tsx` and `src/utils/thoughtFlow.ts`.
- **Extra areas on a full map** — a map's canvas has room for a few hundred nodes; once no new one
  fits without landing on top of another, nothing is dropped on top: adding (a ghost, double-tap, the
  + menu, a template, a picture) stops and a notice says *This area is full*, with **Extend map** for
  the owner. That adds an area, a whole new canvas of the same map, and shows it (up to five areas: the
  main one and four more; past that the notice suggests packing or deleting). The owner can extend the map any
  time too, not only when it's full: the minimap's **+** or *Extend map* in the eye menu adds
  an area, and once a map has more than one, a strip of mini-views sits on top of the minimap:
  **All** (every area side by side with its count of thoughts, and *Remove the empty last area*) and
  one thumbnail per area; a tap shows that area. One area is on screen at a time, with its own zones
  and links; search finds thoughts on every area and goes to the right one. The area shown is
  remembered per map in this browser. A branch stopped by a full area goes on in the new one after
  **Extend map**: the new thought hangs from its parent across areas, drawn on its own there with a
  *From area N* chip, and its parent shows *Continues in area N*; a tap on either goes to the other.
  The Inbox works the same way: a quick note never lands on another one, and a full Inbox grows an
  area; moving a note to a map checks that map for room first and uses (or, for its owner, adds) an
  area with space, or says the map is full. See `utils/mapAreas.ts`, `hooks/useMapAreas.ts`,
  `map/AreaStrip.tsx`, `map/AreaLinks.tsx`, `utils/inbox.ts` and the sketch [docs/gestures/map-areas.md](../../docs/gestures/map-areas.md).
- **Feelings and the before/after check-in** — a thought can carry how it feels to you (16 feelings,
  heavy to light: 😟 worried, 😰 anxious, 😨 scared, 😢 sad, 😠 angry, 😤 frustrated, 😕 confused,
  😩 tired, 🤔 curious, 🙂 hopeful, 🤩 excited, 😄 happy, 😎 proud, 🥰 grateful, 😌 calm, 😮‍💨 relieved): one tap in the node
  panel's Info tab, the right-click menu's **Feeling ›**, or right after writing it in *Think it
  through* ("How does this one feel?", skippable). It shows as a small tinted emoji badge on the
  card's right edge that bounces in when set (not under reduced motion); nothing moves. *Think it through* also asks "How do you feel about this right
  now?" (a feeling and a 1–5 strength) on its first step; once the map is finished, or the next time
  you open it (from ten minutes after building it), the canvas asks "And now?" and shows the shift,
  e.g. 😟 4 → 😌 2. The dashboard's map tile shows the same shift (or 😟 4 → ? while it waits), and
  the map's menu has **How do you feel now?**. All of it is yours alone, even on a shared map: it
  lives in your own view of the map (`/api/state/maps/:mapId`, `feelings` and `checkIn`). See
  `src/utils/feeling.ts`, `src/components/FeelingPicker.tsx`, `src/components/CheckInForm.tsx`,
  `src/map/CheckInPrompt.tsx` and `src/dashboard/CheckInModal.tsx`.
- **Dashboard** (`/`) — on a phone or tablet it opens on the **main menu**, drawn like a thought on the map: a node
  (*What's on your mind?*, which opens Think it through) with a ring of ghosts round it, one per
  thing to do: **Last stop** (the map you were last on), **Quick note**, **Inbox** (only
  while the Inbox has some notes), **New map**, **New folder** and **Text → map**. A ghost that opens a box
  (quick note, Inbox, the centre's question) shows it under the ring; tapping it again
  closes it (`src/dashboard/MenuNode.tsx`, `src/dashboard/menuRing.ts`). A computer (wide screen and a mouse, `hooks/useDesktopLayout.ts`) keeps the earlier
  layout: the buttons top right, and last stop, quick note, Inbox and the question stacked on the left. After it: the filters,
  search, folders and maps you own or were invited to; create/rename/delete, invite members, see
  who's on a map and who owns it, copy a whole map's nodes to paste into another one. A quick note
  goes to the **Inbox** map; the *Inbox* ghost counts the notes in it, and
  **Sort** lists them, each with **Move to a map**: pick a map and the note (with anything hanging
  from it and the links inside that branch) is made there on a free spot and taken off the Inbox.
  The same **Move to a map** sits in a note's Info tab when the Inbox map is open
  (`src/dashboard/InboxTray.tsx`, `src/dashboard/MoveNoteModal.tsx`, `src/utils/inbox.ts`).
  Once you've made your **first map from a template**, the dashboard opens with that map on top,
  drawn small (ghost questions faded), and your **latest thoughts** right under it, newest first:
  that map's and the Inbox's quick notes, each opening the map at that thought. It stays until you
  make a second template map (`src/dashboard/FirstMapCard.tsx`, `src/dashboard/firstMap.ts`).
- **Map canvas** (`/maps/:mapId`) — the core of the app. Drag your own nodes, branch off a node
  with the quick-add ghosts or the toolbar (each ghost always shows its type's name under it; around a
  node drawn as a picture card or a card the ring steps out so no ghost or name lies on it,
  `src/utils/ghostRing.ts`; and the
  ring offers the types that fit what the map is for: five up front on a map that isn't for studying,
  Problem, Option, Success, Fail and Idea on a problem or decision map or one made empty, with the rest
  behind ⋯, a study map six study choices: Title, Question, ✅ answer,
  Definition, Example and Summary; a map that isn't for studying, one made empty included, never shows a
  study type on the ring, not even behind its ⋯ ghost, which opens the rest, `src/utils/ringTypes.ts`), link nodes explicitly, draw separator lines, attack
  other members' nodes with the three combat weapons, shield your own, pack nodes into a
  container, group nodes into a chosen circle, choose a node (and optionally its whole branch) to
  link/copy/number/delete together, and switch how nodes read (icons only, icons + text, or
  cards — each node a sticker card with its whole text — or a mixed mode: zone parents as
  cards, everything else a bare icon) for the whole map or just the chosen nodes. Branch arrows
  and links rest as thin, quiet gray lines so the nodes and their text hold the eye; a line takes
  its zone's or feeling's colour once one of its ends is chosen (`CanvasBackdrop.tsx`). Cards sit on the
  board in its own units (their own spot, `Node.cardX/cardY`), so they grow and shrink with the zoom;
  their owner resizes one from its corner grip and picks its text size and shape (rounded, square,
  round) in the panel's Info tab (`Node.cardW/cardH/cardFont/cardShape`, `map/StickerCard.tsx`). A
  card let go on top of others is moved just clear of them, and one dragged close to another (with
  Move on) glues flush against its side — two of your cards glued together get linked and then drag
  as one (`utils/cardGlue.ts`); drag from a card's side handle onto another of your cards to link
  them. A card on the board is only ever moved clear of the others: dropped on another card it never
  joins that card's zone or changes its parent. The cards view is a board of its own: it draws no
  branch arrows, links, zones, parent rings, separator lines, realm border or zone list, so the cards
  read as notes spread on a desk. Each card shows its type as a small icon on its top-left corner (or
  its emoji, when emoji come first). Opening the cards view on a map whose saved card spots lie on
  each other lays every card close again, once. Cards that have no spot of their own yet are laid
  close together in reading order (each top idea, then its branch), in a square block (on a
  desktop as on a phone, never one long column or a wide strip), under the cards already placed; your own cards' spots are saved, someone else's are laid
  out just for you (`utils/cardPack.ts`, `hooks/useCardPacking.ts`). Drag any two side by side to
  compare them; *Lay the cards close* in the eye menu packs them all again. The cards view keeps to what fits the screen at a size that can still be read (`utils/cardFit.ts`, `hooks/useCardFit.ts`): when it opens, or the number of cards changes, cards that wouldn't fit come one zone at a time, in the order the outline reads: first the top ideas, then each parent with the cards hanging from it, every card numbered like an outline (1, 1.1, 1.2, 2…). The banner steps back and forth through the zones, and a card's +N goes to its zone; closing the banner shows every card at once with each branch packed (auto-pack, so only for you), where a +N opens just that branch, packing the others again if both wouldn't fit. When even the top cards alone don't fit, the banner says how many don't and offers to move those (your own, each with its branch) to another map or a new one (`map/MoveCardsModal.tsx`). No quick-add ghosts ring a card; instead your selected card has a + button on its bottom edge
  that starts a branch just under it, clear of the cards around (`cardGlue.ts` `spotBelow`). Each card's fill color can be changed in
  its panel's Info tab (per browser). Each zone can also take its own view (cards, mixed, icons + text, the default look, or
  dots) from the ⋯ button beside its name, so one canvas can show different
  sides of the same map at once (per browser). The ⋯ buttons sit on a compact list, just left of the minimap, of the zones currently in view.
  Your own nodes can be locked from the node panel's Info tab, the right-click menu, or the
  padlock on a card's corner (per browser): a locked
  block can't be dragged, glued to another card or have its text edited until unlocked. Zoomed
  in, nodes keep one size on screen and only spread apart; zoomed out, they shrink with the map
  (`nodeZoomScale` in `utils/canvasLayout.ts`), so nodes that sit apart at 100% never pile onto
  each other. Zoomed out to 50%, nodes show as plain dots, the canvas drops its other icons (zone-parent rings,
  weapon marks, quick-add ghosts) and the view glides to the middle of the map; zones near the
  middle of the view stay at full strength while the rest are muted; selecting a node centers it on
  screen.
- **Views and auto-pack** — the eye menu in the bottom-right corner switches between three ways to
  look at a map: *Whole map*, *Overview* and *Cards* (`utils/viewPrompt.ts`), which took the place
  of the old "simpler ↔ more detail" equalizer. The overview
  auto-packs every parent whose children are all leaves, so the map keeps its shape and only its
  last details go. Any parent can also be packed or opened on its own, right on the map: a selected
  parent (or one under the mouse) shows a "−" pill that packs its children in, and a packed parent
  shows a "+N" pill that opens them again (beside a round icon, above a card; also *Pack its branch*
  in its panel's Info tab). A double-click or double-tap on the packed node itself opens it too. The eye menu has *Pack all* (every parent packs, so only the top of
  each branch is left and each +N opens one level) and *Unpack all*. Auto-pack
  is only a way of looking, per browser and per map, and changes nothing on the map
  (`utils/autoPack.ts`), unlike packing nodes into a container. Once a map of six or more nodes
  has built itself up, a small card asks once which of the three views to use (`map/ViewPrompt.tsx`);
  the answer is kept (per browser, closing the card keeps the view as it is) and every map opens in
  it from then on.
- **Double-tap or double-click on empty canvas** — a blank node (type *unknown*) is saved right
  there and opened: its panel and its ring of ghosts, so the type or a starter phrase is one tap away.
  No text field is focused, so a phone's keyboard stays down until the user taps into the text. Inside a zone whose parent is your own, the
  node joins that zone; anywhere else the zone rules place it as usual. Two clicks or taps within
  350 ms and 24 px count, read off the canvas's own clicks so Safari's taps work too
  (`hooks/useCanvasDoubleTap.ts`). Off while drawing, choosing, packing, changing a parent, naming a
  node, during the entrance and while replaying or presenting. A double-tap on a node is unchanged.
- **Right-click on empty canvas** (on touch: hold a finger still on empty canvas for half a second, `hooks/useCanvasHoldMenu.ts`) — a menu at that point: *Paste here* (copied nodes), *Paste text here*, *Extract text…* (the whole map's text as one document), *New node ▸*
  (a submenu of the node types), *Analyze a problem* / *Make a decision* / *Plan a goal* / *Look back
  (retrospective)* / *Develop an idea* (grows that map kind's starter structure right there, see `utils/templates.ts`),
  *Draw a picture…* (below), *Text → nodes here* and *Text → map*. See `src/map/CanvasContextMenu.tsx`.
- **A node's own menu** (right-click it, or on touch hold a finger still on it for half a second
  and lift; `map/NodeContextMenu.tsx`, [sketch](../../docs/gestures/node-menu-crud.md)) is about that
  node only, the canvas menu above is about the map. Its first level is short: *Create branch*,
  *Open* (its panel on Info), *Edit*, *Change type ›*, *Select* (Select mode with this node alone
  picked, tap more to add them), *Cut*, *Delete*, then *More ›*, and *Attack* in a discussion.
  Someone else's node shows only *Open*, *Select* and what *More* holds for them. *More ›* has the
  rest: *Select with branch*, split, remove links, lock, puzzle pieces, *How I feel ›*, *Zones ›*,
  and the same three paste rows as the canvas menu: *Paste N nodes here* (beside
  it), *Paste text here* (hanging from it) and *Extract text…* (its zone). **Paste text** reads the last
  text copied anywhere (iPhone asks with its own small Paste bubble): one short paragraph becomes a
  note straight away, a longer or several-paragraph text opens *Text → nodes* with it filled in, to keep
  as one note or split (`hooks/usePasteText.ts`, `utils/pasteText.ts`).
- **Cut** — your own node's menu has *Cut* beside Delete: it copies the node with its whole branch
  (packed children too), then removes it, without asking. The selection's Actions menu has *Cut*
  under Copy for the picked nodes (other members' nodes are copied but stay), and Ctrl/Cmd+X cuts
  the picked nodes or the open node's branch. The notice's Undo, Ctrl+Z or the Deleted list bring
  them back. Paste puts them down anywhere, on this map or another; a plain Ctrl/Cmd+V on the same map
  right after a cut puts them back where they were, under their old parent. A template's unanswered
  ghosts keep their question (`Node.prompt`) wherever they are pasted
  (`hooks/useClipboardActions.ts` `cutNodes`, [sketch](../../docs/gestures/cut-nodes.md)).
- **Template levels** — a template asks its questions in rounds (`Node.level`, `utils/templates.ts`). Only
  the first round shows when a template grows ("Added 5 questions. 2 more levels open once these are
  answered"); a later round's ghosts are saved but kept off the canvas until every question of the
  rounds before it under the same template root is answered or deleted, and then come up with a
  "🔓 Level 2 is open: 3 new questions" notice (`hiddenLevelIds`/`revealedRound` in
  `utils/templateLevels.ts`, `hooks/useLevelReveal.ts`). A locked ghost that something the user added
  hangs from stays on the canvas, fainter, with a 🔒 before its question, and its panel says which level
  to answer first and how many are left. The node a template grew from wears a small "1/3" pill under
  its icon (✓ once every level is answered), and its Info tab says "Level 1 of 3 · 2 questions left"
  with a fold-out peek at what the next level will ask (`templateProgress`, `map/nodePanel/LevelProgress.tsx`).
  Answering the last level says so ("✓ All 3 levels answered") and, on a map with a *before* feeling,
  asks "And now?" right then. Levels opened and templates finished are counted on the admin page
  (`template_level_opened`, `template_finished`). *Develop an idea* asks: 1) what the idea is, how you feel about it,
  what problem it solves, why it would work and the profit; 2) the possibilities, the problems and
  obstacles, the plan and how you feel now; 3) what was done successfully, what failed, what it brings to
  the table, how you feel about it and whether it is finished as it is, drawn as one ring per round.
  The other templates are leveled too (problem: parts, then ways and a plan, then results; goal: the
  criterion, then steps and obstacle, then review; decision: options, then their pros and risks; retro
  and retry: what happened, then what to change).
- **Map background** — the map's owner picks it in the display menu (the layers button): dot grid, plain,
  lined paper or soft dark (`Map.background`), plus an optional soft colour from the zones' calm palette
  (`Map.backgroundColor`), mixed into the paper so it stays muted (`softTint` in `src/utils/zoneStyle.ts`,
  `src/utils/mapBackground.ts`, `src/map/SoftColorSwatches.tsx`). Zones pick their colour the same way.
  *Your picture…* sets the owner's own photo as the map's wallpaper (`Map.backgroundImage`): shrunk like a
  node's picture, it covers the whole map under a veil of the paper colour (and the tint, if any) so it
  stays soft behind the nodes; ✕ removes it. Before a picked photo goes up, a full-screen frame over it asks
  which part to show (`src/map/PictureCropDialog.tsx`, `src/utils/cropRect.ts`): drag inside the frame to move
  it, drag a corner to resize it (mouse or finger alike), *Whole picture* resets it, *Use this part* cuts it
  out (`cropImage` in `src/utils/images.ts`) and uploads only that; *Choose the part to show…* opens the same
  frame again on the picture already set. A *Darker – Lighter* slider under it lays black or white over the
  picture (`Map.backgroundShade`, -100..100; the map follows the slider and it's saved on release). Over a picture the icons get more contrast
  (`canvas-on-picture` in `src/index.css`): full-strength rims and a halo of the paper round each icon and
  zone name, and in the dark theme the type and zone colours come back bright instead of toned down.
  Quiet nodes (a child no one is looking at, an unwritten ghost, the rest of the map behind a chosen node)
  also fade much less over a picture. Every viewer can set the fade themselves with *Fade quiet nodes* in the
  display menu, from none to full (`src/utils/nodeFade.ts`, saved per user as `preferences.nodeFade`).
- **Draw a picture** — from its own toolbar button (the dotted star, one tap on a phone) or the "+" menu
  (both put it in the middle of the view), or the right-click menu (at the click point); then
  pick one. The first group has a picture for each node type, and its dots arrive as thoughts of
  that type: a bulb (Idea), a stop sign (Problem), a warning triangle (Problematic option), a key
  (Solution), a crossroads (Option), a flag (Success), a rain cloud (Fail), a question mark
  (unknown), a book (Title), a speech bubble (Question), a bookmark (Definition), a flask (Example) and a list (Summary). The second group is for studying: a graduation cap (exam Questions), a pencil (Summary notes on what you learned) and a globe (Definitions of the words to know). The third group, a heart, star, house, tree, fish or smile, is just for fun and made of
  Ideas. Its dots arrive as numbered ghosts, like a connect-the-dots page, each asking its own
  question on the picture's theme (a stop sign: "What is stopping you?", "What keeps coming back?"…;
  a heart: "What do you love?", "Who do you love?"…). Write in two
  neighbouring dots and the line between them is inked in the picture's colour; until then it is a faint
  dotted guide, and a closed shape fills in a little more with every dot. A caption under the picture
  says how much of it is drawn ("Heart · 60% drawn", then "done!"), and the minimap draws the inked lines
  too with the percentage in its corner. The picture is placed whole where it doesn't cover anything,
  its dots never hang from one another (so no zone forms), and moving a dot bends the drawing with it.
  Tapping the caption opens a small bar to treat the picture as one thing: a row of soft colours gives
  it a muted background fill (`Node.picture.color`, saved on every dot), **−** / **+** shrink or grow
  the whole picture by 15% around its middle (never so small that two dots' cards touch, never off the
  canvas; ↶ puts it back), **Move** picks every dot in Move mode so dragging any one moves the picture,
  and **Done**, Escape or a tap elsewhere closes it ([sketch](../../docs/gestures/picture-resize.md),
  `hooks/usePictureEdit.ts`, `map/PictureCaptions.tsx`).
  Each node knows its dot through `Node.picture`; the pictures themselves live in `src/utils/pictures.ts`
  (`map/PicturePicker.tsx`, `map/PictureLayer.tsx`).
- **Text → nodes** — paste a text on the map itself, mark its pieces (by hand, or every line/sentence
  at once) and they become nodes around the click point, hanging from the whole text as a main node.
  The map's free room is counted first (`utils/freeSpots.ts`); when not every new node fits, the user
  sees how many do and chooses which pieces to pack into the main node. Its type buttons show each
  type the way the viewer's nodes do: its emoji in emoji first, else its symbol (`map/TypeFace.tsx`).
  See `src/map/TextToNodesModal.tsx`.
- **Split into nodes** — cut one of your own nodes into smaller ones: *✂ Split into nodes…* in the
  node panel's Info tab, right under the text (phone and desktop), or in the node's right-click / long-press menu. It opens
  the same marking step on the node's own text; each piece becomes a node hanging from it, placed
  beside it. By default the node keeps only the text no piece took (`utils/textSplit.ts`
  `textWithoutPieces`), or the whole text when that box is unticked or nothing would be left.
- **Edit, then Save change** — under the text in the node panel's Info tab, **Edit** puts the cursor
  in the text; as soon as the text differs from what's saved the same button reads **Save change**,
  and pressing it saves the edit and closes the panel, like Enter on a computer. It's the way to
  confirm an edit on a phone, where Enter adds a new line (`src/map/nodePanel/InfoTab.tsx`).
- **Tools arrow beside the text** — a small ▾ arrow at the right of the node panel's text box
  lists that node's tools in one place: *Modify* (opens that tab), *Change parent*, *Swap with
  parent*, *Pack*, the magnet, *Split into nodes*, *Extract text*, *Turn into a question*, *Move to a
  map* and *Lock*, whichever the node has. Each item saves the text first, then does the same as its
  button further down, so the tools are one tap away without scrolling past the pictures
  (`src/map/nodePanel/QuickTools.tsx`).
- **Pictures on nodes** — the node panel's Info tab shows the text and its buttons (*Edit* / *Save
  change*) first and the pictures after them: screenshots pasted with Ctrl+V, images dropped on the
  text or the pictures box or picked with its 🖼️ button land there (a node shown as a picture card
  doesn't open its pictures full size on a tap, only from each picture's 🔍); each is shrunk before upload (`utils/images.ts`). The backend keeps pictures in
  their own image store and the node gets back each one's `/api/images/…` address; `imageSrc` turns
  that (or an older inline data URL) into an `<img>` src. See
  `src/map/nodePanel/InfoTab.tsx` and `ImagesSection.tsx`.
- **Type symbols and emoji** — on the canvas every type shows its own symbol by default: pause bars
  for a Problem, play for a Problematic option and an Option, target rings for a Solution, ✓ Success,
  ✗ Fail, a bulb for an Idea and ? for unknown (`map/OutcomeBadge.tsx`); the study types keep a plain
  glyph, an open book for a Title, a speech bubble with a ? for a Question, a bookmark for a Definition, a flask for an Example and list lines for a Summary (`map/NodeTypeIcon.tsx`). Symbols first is the default: the
  type's symbol is face up. A node's own emoji (Modify tab, `map/nodePanel/EmojiPicker.tsx`, or the
  emoji ghost ring below) replaces its icon outright, in either mode: it stays face up and never turns
  over to the type's symbol, so changing it to another emoji simply swaps one for the other. With
  *Emoji first* turned on in the display menu (`Preferences.emojiUp`) a node without its own emoji
  wears the one the viewer picked for its type under *Emoji for each type*, where the symbol comes
  first and each type's usual emoji (❗ ⚠️ 🎯 🔀 ✅ ❌ 💡 ❓) leads the emoji; that one sits on a
  two-sided card with the type's symbol on the back, which turns over once when the node is chosen
  (`map/NodeFlipIcon.tsx`). A picture icon stays the face of its node. Choosing a zone (its parent, or
  holding it still) turns its cards over one after another, parent first, then the children by
  their order (`hooks/useFlipSequence.ts`). Both choices follow the user to every device
  (`utils/emojiFace.ts`, `/api/state`).
- **Changing a type** — there is no row of types in the node panel. Tapping a ghost of another type
  round your own node offers **↻ Make this a …** (the node itself takes that type) and **＋ New …**
  (a new node of it), above that type's starter phrases; tapping the ghost again still adds a new one.
  A weapon or protection node only offers the types an attack may carry. The node's right-click menu
  keeps *Change type* ([sketch](../../docs/gestures/ghost-change-type.md)).
- **No legend** — the canvas has no strip of types along the bottom: the ring of ghosts names every
  type where the user meets it.
- **Emoji ghosts** — after a type ghost is picked, a ring of feeling emoji (plus a skip ghost) is
  offered the same way, and the new node gets both; in *Emoji first* the feelings come first, then the
  types (`map/QuickAddGhosts.tsx`).
- **Select mode (☑)** — the toolbar's ☑ (beside ✥) turns it on: a tap on any node, of any type and
  anyone's, picks or drops just that node, with no panel and no drag; the bottom bar counts them and
  offers Actions (delete only takes your own). A tap on empty canvas or a zone, Enter and Esc do
  nothing, so only *Done* or ☑ again leaves it. *Choose…* on a node opens the same mode with its
  branch already picked (`pages/MapPage.tsx` `toggleSelectMode`, [sketch](../../docs/gestures/select-mode.md)).
  Press ✥ as well and dragging any picked node of yours moves all of them together, while a tap
  still picks or drops one (`hooks/useNodeDragAndDrop.ts`, [sketch](../../docs/gestures/select-move.md)).
- **A tap opens the node** — tapping or clicking any node opens its panel on the Info tab straight
  away: an attack, a node under attack, a card in the cards view and a node with pictures alike (the
  pictures show in the Info tab, and an attack on your own node keeps its Attack tab ready to strike
  back). Only the node's right-click or hold menu picks it without opening it; the menu's *Open*
  opens it (`pages/MapPage.tsx` `handleNodeClick`, [sketch](../../docs/gestures/tap-opens-node.md)).
- **Several panels at once** — tapping another node opens its panel beside the ones already open
  instead of replacing them: up to 2 on a phone, 6 on a tablet and 8 on a computer, the oldest
  closing past that. They tile the bottom half without overlapping (a computer fits 4 in a row, a
  tablet 3, a phone 1, then a second row). The node tapped last is the active one: centered, an accent
  border, its arrows step inside that panel; a press in another panel makes that one active. Each ✕
  closes just its panel; empty canvas or Esc closes them all (`utils/openPanels.ts`,
  [sketch](../../docs/gestures/several-panels.md)).
- **A picture's dot opens on its picture** — the Info tab of a dot of *Draw a picture* shows the
  picture's dots first (as they sit on the map, the written ones filled, this one ringed), then the
  text, then the picture's other dots as a list with their text or question; a tap on a dot in either
  opens that one (`map/nodePanel/PictureDots.tsx`).
- **Node panel under the node** — the node panel (and the pack picker and new-node panel) is a bottom
  sheet, half the screen, with the node's text first and its type's symbol in its header; the chosen node
  is centered in the half above it (`hooks/useCanvasViewport.ts`), and the quick-add ghosts ring that node itself. Creating a
  node (any way) opens `map/NewNodePanel.tsx` with its text field focused — with the feelings offered
  as a ring around the new node, optional — and editing opens the node's panel on its text.
  Big round ← / → arrows at either end of the sheet's top edge step to the previous or next
  node, with the resize handle between them. They go zone by zone: a parent and all its children,
  then the zones down the first child's branch, then the next, and the camera frames the whole zone
  the step is in rather than the one node, staying put while the steps stay inside it
  (`utils/nodeOrder.ts` `zoneOrder`, `zoneStepIds`; [sketch](../../docs/gestures/zone-by-zone.md)).
  The steps include every attack, right after the node it
  hit, and each node they reach opens on its Info tab (an attack on your own node otherwise opens on
  Attack, ready to strike back). With a zone chosen, the arrows (and ← / →) stay inside it and go by
  when each thought was written, newest first, so → walks back into how that thinking grew
  (`utils/nodeOrder.ts` `creationOrder`, reversed).
- **Picture icons and cards** — any picture on a node can be its round icon on the map ("Use as
  icon": a small square cut by `utils/images.ts` `makeIconImage`, saved as `Node.iconImage`) and/or a
  picture card above the node ("Show as card": `makeCardImage`, `Node.cardImage`; inside the card in
  the cards view). A card always shows the whole picture, never cropped, with its longer side twice a
  round node (96px, 72px while selected), so tall and wide paintings both sit in proportion.
- **Zoom in on a picture** — a small 🔍 on a picture card's or picture icon's top-right corner
  (there once the node is selected, or while a mouse hovers it) and on each picture in the node
  panel opens it full screen (`map/PictureViewer.tsx`, math in `utils/pictureZoom.ts`): pinch or the
  wheel zooms round the fingers or pointer up to 8×, a drag moves a zoomed picture, a double-tap
  (double-click) goes in at that spot and back out, − ⤢ + and keys + − 0 do the same, ‹ › or ← →
  step through a node's pictures, and ✕, Escape or a tap off the picture closes it. From the map it
  starts on the small copy and swaps in the node's full-size pictures once they're fetched
  (`map/nodeCard/PictureZoomButton.tsx`; [sketch](../../docs/gestures/picture-zoom.md)).
- **Template pictures** — next to *🖼️ Picture* in a node's pictures, *✨ Template* opens a set of eleven
  ready-made paintings (eyes, clock heads, a smiling martini, fishing for time, a yin-yang yo-yo,
  squeezed time, an orange clock, a puppet hand, a heart and mirror, a light bulb, a cake with a target;
  `utils/pictureTemplates.ts`). Their small thumbnails are built into the app; the full painting
  (WebP, at most 1024px, in `public/picture-templates/`) is fetched only when picked, then added like
  any other picture, so it can be the node's icon or card.
- **Pictures on starter structures** — a structure's first node arrives with a painting as its
  picture card, whether it's grown from the canvas menu, seeded into a new map of that kind, or the
  center of a *Think it through* map: *Develop an idea* the light bulb, *Analyze a problem* the puppet
  hand, *Make a decision* the yin-yang yo-yo, a retrospective the heart and mirror or the clock heads,
  and *Plan a goal* one of the three clock paintings or the cake with a target, picked at random each time
  (`MAP_KIND_PICTURES` in `utils/pictureTemplates.ts`, `utils/structurePicture.ts`). Offline the
  node simply comes without it. A template grown from a node's panel goes through the very same code
  as the canvas menu (`growTemplateFrom` in `hooks/useNodeCreation.ts`), so that node becomes a picture
  card too: *Try again* gets a retrospective's painting and the study cards the eyes
  (`TEMPLATE_PICTURE_KIND`). A node that already shows a picture of its own keeps it.
- **Text length** — typed node text is capped at 1000 characters (`utils/nodeText.ts`), with a counter
  in the panel; the inline inputs grow taller with the text, never wider. Text **pasted** past the
  limit isn't cut silently: what fits goes in (cut between words), and an offer
  (`components/TextOverflowOffer.tsx`) asks to put the rest in a new node, or as many as it takes
  (`carryText` in `hooks/useNodeCreation.ts`): all of them children of the first node and of its type,
  numbered in reading order (the first node is 1, unless it already has a number), and laid out in a
  row under it, clear of everything it really draws — a node shown as a card covers far more than
  an icon, so its drawn box is measured and kept clear (`utils/drawnBox.ts`).
  In the panel's text box it shows under the text and makes them at once; in a node's inline editor
  it's a banner at the top of the map; in the new-node panel and the dashboard's Quick note, saying
  yes sends the rest along when the node (or note) is made. It works with a tablet's paste bubble
  too, since it reads the paste event rather than keys.
- **Captions stay short and apart** — the caption under a node's icon keeps to its rows (2, 4 in icons
  + text): runs of spaces and blank lines read as one space, a formula on a line of its own is drawn
  inside the line, and the chip is never taller than its rows, so it can't run down over the nodes
  below (`MathText` `compact`). A caption that would lie over another node's icon, or over a caption
  already shown, is left out (first in map order wins, parents' captions always stay); its text still
  shows on hover and in the panel (`captionsCoveringOthers` in `utils/nodePriority.ts`).
- **Formulas** — maths typed or pasted into a node's title or text shows as real formulas on its
  card, under its icon, in the panel, on presentation slides and in the time-lapse replay
  (`map/MathText.tsx`, KaTeX). It reads the LaTeX that copied text already carries: `$…$` and
  `\(…\)` inside a sentence, `$$…$$` and `\[…\]` on a line of their own (as ChatGPT, Overleaf and
  lecture notes copy it), and Wikipedia's `{\displaystyle …}`. A `$` that looks like money (`$5 and
  $10`) stays text (`utils/mathText.ts`). In the panel a text with formulas shows only rendered;
  tapping it (or *Edit*) opens the raw text to change, and leaving the field saves it and shows the
  formulas again. The stored text stays plain, so search, export and the
  length cap are unchanged, and KaTeX is a separate download fetched only when a text has a formula.
- **Quiz me** — the map tests its reader ([sketch](../../docs/gestures/quiz-me.md)). Started from the
  empty-canvas menu (hold or right-click empty canvas) or the layers menu (at its top, with Present and
  Time-lapse, so a short window never hides it; a menu beside the computer's toolbar lifts to stay on
  screen and scrolls what doesn't fit, `hooks/useKeepOnScreen.ts`), it shows one card at a time
  over the map: only a ❓ (unknown), a Problem, a goal (Solution) or a study Question asks, and its ✅ (Success) children
  answer; a study Question answered in place (a template's question written into) is a card of its own,
  asking its question and answered by what was written; other nodes, and an asking node with no answer, make no card (`utils/quiz.ts`). Tap the card (Space) to turn
  it, then mark it *Not yet*, *Shaky* or *Know it* (1 / 2 / 3); ← steps back, Esc leaves. Under the
  card the reader can write their own answer first (Ctrl/Cmd+Enter turns the card from the field); the
  turned card then shows *Your answer* beside the true one to compare by eye. What's written is kept
  only for the round and never saved. A round starts
  with what isn't known yet, and its end counts the marks and offers *Go over the shaky ones*
  (`map/QuizOverlay.tsx`, `hooks/useQuiz.ts`). Marks are the viewer's own, like feelings, kept in their
  view of the map (`MapViewState.quizMarks`), and draw nothing on the map. Formulas show as maths.
- **After creating** — once a node is created from `map/NewNodePanel.tsx`, nothing stays open: the
  node lands and the map is in view again. It lands at once, without waiting for the server: it's drawn
  under a temporary id while its save is on the way, and the saved node takes its place on the same card
  (`hooks/useNodeCreation.ts`); if the save fails, it goes again and the error shows.
- **Hiding the ghosts** — the ring of ghosts comes up round every node you open; the 👻 at the top of
  its panel hides it for that node, and opening another brings the ghosts back. Cancelling a node
  picked from the ring hides it the same way, so it doesn't pop straight back up.
- **Offer ghosts** — a switch in the toolbar's display menu, on by default. Turned off, the ring of
  ghosts no longer comes up by itself round a node you open, nor round an empty map: nothing is
  offered until the 👻 on a node's panel asks for the ring there, and opening another node puts it away
  again. Templates and the emoji asked while writing a new node are unchanged. Kept in this browser
  and in your account, so it follows you (`utils/offerGhosts.ts`, `Preferences.offerGhosts`).
- **Numbering nodes in order** — its own mode ([sketch](../../docs/gestures/number-in-order.md)).
  Press *Start numbering here* beside *Step:* on your node's Modify tab. That node gets its step
  number at once (its own number if it has one, else 1), the panel and ghosts go away, and a short bar
  (`map/NumberingBar.tsx`) says *Tap the node that comes next: it becomes 2*. Each of your nodes tapped
  after it gets the next number on its step badge, saved straight away (`Node.order`, the same number
  *Step:*, select mode's *Number*, text export and the presentation's order read); nodes don't drag
  meanwhile, so a swipe pans. A node already numbered in the run, or someone else's, says why in the
  bar and keeps its number. *Undo* gives the last node back the number it had; *Finish*, Esc or Enter
  ends the run (`hooks/useNumbering.ts`, the `number` mode in `hooks/useCanvasMode.ts`).
- **Changing a parent** — its own mode. Press ↪ *Change parent* on the child's Info tab. The panel and
  the ghosts go away, the child stays ringed, and a short bar
  (`map/ReparentBar.tsx`) says to tap the new parent; nodes don't drag meanwhile, so a swipe pans the
  map. Tap a node and the child hangs from it instead, and its link to the old parent, if it had one,
  moves to the new parent too, same direction and feeling (`utils/edgeRedirect.ts` `linksToMove`). A
  node that can't take it (the child's own branch, which would close a loop; someone else's node; a
  non-attack for an attack) says why in the bar and the mode stays. Cancel or Escape
  leaves. The zones reshape to fit: the old parent's
  zone loses the child (and disappears when it's down to one), the new parent's grows to take it in or
  appears. A child already within one and a half zone reaches of its new parent stays where it is;
  one farther out comes in next to it on the side it sat, settled by the zone rules, and its own far
  children follow like a magnet. One undo puts the old parent and the spots back (a moved link stays
  where it went).
- **Swapping a child with its parent** — ⇅ *Swap with parent* on the child's Info tab (or, in the
  change-parent mode, tap its own parent). The child takes the parent's place: its spot, and the
  parent it hung from, so the zone still hangs where it did from the zone above. Every other node of
  the zone hangs from it now, and so does the old parent, which moves to the child's old spot. The old
  parent's links, to the zone's nodes and to nodes in other zones, move over to the child, same
  direction and feeling (`utils/edgeRedirect.ts` `takeParentPlace`); the one between the two stays.
  Refused, with why, when a node that would change isn't yours or the child is an attack. One undo
  puts the parents and spots back; a save that fails puts everything back at once.
- **Moving nodes** — a dragged node (or group) lands where it was let go, nudged only so it doesn't
  cover another node or its text, and so no zone ends up over another: if the drop would stretch its
  zone across a neighbour's (or put a zone's node inside another zone), it lands at the nearest spot
  where the zones stay apart, with a small gap between them. A child zone hanging off a member of its
  parent zone may touch it at that node only. Zones that already overlapped don't block a move that
  pulls them apart. The zone rules (`utils/zoneRules.ts`) still place new nodes, except
  a type dragged out of a node's ring, which lands where it was let go too. Dropping a node anywhere on
  another node's card (plus a small margin, `canvasLayout.ts` `dropTargetDistance`) joins that node's
  zone, and it then lands at the nearest spot that covers nothing; a member stays in its own zone until
  it's dragged past one and a half zone reaches from its root. A parent keeps its own nodes close like a
  magnet (`utils/parentMagnet.ts`): once it has moved, each of your children left more than one and a half
  zone reaches away glides back towards it on the side it was on, and if that spot is taken it slides on
  to the nearest free one still within reach; a pulled child brings its own far children along the same
  way, and one undo puts them all back. The 🧲 *Call its nodes back* button on a parent's Info tab does the
  same on demand, for every one of your children outside its zone. With More tools on, next to it
  *Lay out:* offers three compositions for a parent with two or more of your nodes
  (`utils/magnetLayouts.ts`): ◯ *Ring* puts them evenly round it in the order they already go round,
  🌳 *Tree* in rows under it (four to a row) left to right as they stand, and ⇆ *Two sides* half on its
  left and half on its right. Each child's own branch moves with it and keeps its shape, every node
  lands on the nearest spot that covers nothing, and one undo puts them all back. A single
  node only drags in Move mode (the ✥ button), with a mouse or a finger, so looking around the map
  never moves anything: out of Move mode a swipe that starts on a node pans the map. In Move mode a
  finger drags a node once it really travels (a tap or a small graze still opens it), and on any node
  holding still then lifting opens the node's menu (its *Select* adds it to a group), so holding a moment
  before dragging still drags. Dragging one
  member of a group (a whole zone picked out, or any selection) moves it like a creature: the touched
  node follows the finger and the rest walk its path behind it, one after another, each hopping on
  its own beat, and catch up after the drop; cards glued together follow the same way
  (`hooks/useNodeDragAndDrop.ts`, `utils/followTrail.ts`).
- **Zone menu** — holding or right-clicking a zone (`map/ZoneMenu.tsx`), or its name chip's menu, offers
  *Present this zone* (a presentation of only that zone, castles inside it included), *Copy as text* (every
  node in it, in map order), *Extract text…* (the parent's whole branch as one markdown outline to read or
  copy, each node once with its children nested under it (`utils/textExport.ts`), the same export as the Info tab of the zone's parent; *Levels* keeps only that many levels below
  the parent, and a zone with a subzone can narrow it to just *Problem and solutions* or *Solution and
  problems*, which takes the answers' whole branches, every level, not only what the drawn subzone holds), one *Shape* for your nodes in it, and
  *Delete* for them, above its view, layout and look.
- **Problem and solutions subzone** — inside a Problem's (or Problematic option's) zone, the problem and
  the Solutions and Options that answer it get a soft area of their own in the solutions' colour, so the
  answers stand out among everything else hanging from it; a Solution's (or Option's) zone sets apart the
  Problems and Problematic options it runs into the same way. It comes on its own, from the node types,
  and holds the answers' own children too, except a grandchild that is the parent of 2+ children: that
  branch has its own zone and is left out, so it adds no noise. A zone whose children all answer it gets
  no subzone, since the zone already is one; a problem with just one solution gets one round the pair, even
  with no zone of its own. The line runs round every member, clear of the cards, so a child never sits
  half outside on a corner. Drawn only, a tap still lands on the zone (`utils/answerSubzone.ts`). The zones lead: a subzone is only a soft tone with a faint edge on the canvas, and a soft tone with no line on the minimap.
- **Node panel's top row and its connections** — the big ← → arrows and the panel's tabs (Info, Modify,
  Connections, …) share one row at the top of the panel, the tabs scrolling sideways when they don't all fit.
  The Connections tab lists the parent it hangs from and the children hanging
  from it (the branch a zone is made of, set when a node is added to a zone) and its links. Each can be
  changed there: tap one to open it, *Move under…* another parent, or ✕ to take the node off its parent, take a
  child off, or remove a link (`map/nodePanel/ConnectionsList.tsx`). In a Discussion map the attacks the node took follow, and a Personal map says nothing about attacks. The text box fits its text.
- **Copy a node's text, its zone or the tree above it** — the Info tab's *Copy* copies a node alone in
  its branch straight away; a node in a zone or under a parent opens a short list first: *This node*,
  *Whole zone* (the zone it heads, else the one it sits in, castles inside included, as the same outline
  *Extract text…* gives) and *Tree above* (its parents from the top of the branch down to it, indented).
  Formulas copy as readable text (`x²`, `d/dx`, `√(x+1)`) rather than LaTeX (`utils/copyScopes.ts`,
  `map/nodePanel/CopyMenu.tsx`). Every exported or copied text names each thought's type in the
  interface language (*## Проблема: …* in Russian), without the hint in brackets the type pickers show
  (`exportWords` in `utils/textExport.ts`).
- **Keyboard copy, paste and delete** — with nothing being typed in, Ctrl/Cmd+C copies the chosen
  node or group and Ctrl/Cmd+V pastes it, on this map or another, with its text, pictures, picture
  icon and card, emoji, shape and card size (`utils/nodeClipboard.ts`, `hooks/useClipboardActions.ts`);
  Delete or Backspace deletes the chosen node (undoable) or your nodes in the group
  (`hooks/useMapKeyboard.ts`).
- **Screen readers and the Tab key** — every icon-only button (the toolbar, zoom, close ✕, banners)
  has a translated `aria-label`. In the node panel, Tab goes type → open tab → close → the tab's
  content → previous/next arrows; the type picker and the tab row are one Tab stop each, the arrow
  keys (and Home/End) move inside them (`utils/roving.ts`). Arrows switch tabs at once but only move
  between types; Enter or Space picks one, since every pick saves the node.
- **Deleting** — a deleted node pops like a bubble where it stood, or goes off in a small boom when it
  was a Problem, Problematic option or Fail (`map/NodeBurst.tsx`). Questions such
  as "Delete 3 nodes?" use the app's own dialog (`context/ConfirmContext.tsx`), not the browser's.
  Deleting a parent also deletes its own children one generation down that have no children of
  their own; a child that is itself a parent stays, with its branch, and just loses the link. Undo
  brings them all back together (`utils/restoreNode.ts` `leafChildrenOf`).
- **Deleted list** — everything deleted on a map since it was opened (one node, a group or a zone, a
  template taken back) waits in the toolbar's 🗑 list, with how many nodes each took, and *Restore*
  puts any of them back, in any order, with their text, pictures, children and links, until the map
  is closed. Each deletion is also a step for Undo / Ctrl+Z (`hooks/useDeletedNodes.ts`,
  `map/DeletedMenu.tsx`, `utils/restoreNode.ts`). Attacks and shields aren't kept: their damage
  doesn't replay.
- **Taking a template back** — once a template, a canvas-menu structure or a picture has grown, the
  notice ("Added 7 nodes") carries an *Undo* button, and Undo / Ctrl+Z does the same: every node it
  made goes in one step (into the Deleted list, so even that can be put back). A new map made from a
  kind opens with the same offer for its starter questions while none is answered yet
  (`onStructureMade` in `hooks/useNodeCreation.ts`, `offerStructureUndo` in `pages/MapPage.tsx`).
- **First map** — a one-time card lists the main gestures, touch or mouse ones (`map/GestureHint.tsx`).
- **Loading** — the map editor, *Think it through*, text splitting and admin load on demand
  (`App.tsx`); the build writes `asset-list.json` so the service worker keeps them for offline too.
- **Computer mode** — on a wide screen with a mouse/trackpad (`hooks/useDesktopLayout.ts`), the map's
  toolbar docks as a panel down the left edge, like a desktop's taskbar / main menu, with its menus
  opening beside it; language and theme sit at its bottom. Phones and narrow windows keep the
  floating top-left cluster.
- **Templates in the node panel** — the button saves the text just typed and grows the template in one tap.
- **Toolbar on a phone** — the floating cluster folds to three buttons: ← Back, + Add and ⋯ More. More
  opens a tray with everything else (move, select, undo, deleted, line, picture, layers, search; the
  owner's mode, opponent, history and finish; language and theme). A tool that acts at once folds the
  tray away; a dot on ⋯ shows a mode or search filter is still on. Tablets and computers are unchanged.
- **Toolbar while a node is open** — on a phone it folds to one ⋮ so it doesn't cover the ring of ghosts; on a tablet or wider it stays whole (`isMobileViewport`).
- **Phones and tablets with the keyboard up** — the floating toolbar follows the part of the page
  still on screen, so the keyboard sliding the page up doesn't carry it off the top, and the page is put
  back at the top once nothing is being typed in, which iPad browsers otherwise forget after the node panel closes (`hooks/useVisualViewportOffset.ts`). A long press in a text field on the
  canvas is left to the browser, so its own Paste bubble shows; words pasted into a node's text stay
  words even when the copy carries a picture of itself too (`utils/editable.ts`).
- **Live updates** — everyone with a map open sees each other's nodes, attacks, shields and deletions as
  they happen (`hooks/useMapSocket.ts`). If the live connection is down or the server never confirms the
  map's room, the map is fetched again every 10 seconds and the join retried; a tab that is shown again
  after sleeping catches up at once.
- **Offline** — the dashboard and every map you've opened before still open with no connection
  (the service worker keeps the app's files, `src/offline/` keeps the last copy of your data in
  IndexedDB). You can keep working: creating, editing, moving and deleting nodes, links and lines,
  creating/renaming/deleting maps and folders. Each change answers right away and waits in an
  outbox; when the server is reachable again they're sent in order, and anything made offline gets
  its real id swapped in for the temporary `local_…` one in every later request. A server that
  can't be reached counts as offline too: a bare 502/503/504 page from the proxy in front of it
  (Vercel's rewrite, Render while it's down or waking up) is treated like no connection. A pill at the
  bottom shows offline / waiting / syncing, and which changes the server refused (e.g. a node
  someone else deleted meanwhile — the server's state wins). Attacks, shields, packing, hiding a
  branch, choosing a circle and inviting need a connection, since only the server can decide them.
  Changes are tagged with the account that made them and only ever sent for that account; signing
  out clears the kept copy of the data but not unsent changes. See `src/offline/sync.ts`.
- **Admin** (`/admin`) — visible only if your account's `role` is `admin` (granted with
  `npm run admin:promote` in `Backend/`, never through the app itself). Block/unblock/delete
  users, wipe the database. Above the user list, **How the app is used**: people active today, in
  7 and 30 days, people who came back another day, new accounts, maps and nodes made, a bar of
  people active each day, **every feature, least used first** (unused ones flagged, so unpopular features stand out; `src/admin/featureRows.ts`), and a table of what they did (last 7, 30 or 90 days, demo accounts left
  out unless ticked; `src/admin/UsageSummary.tsx`). The user list shows each account's maps, written
  thoughts and last activity, flags **unused** ones (not an admin, never wrote a thought, idle 30
  days) and **Delete unused profiles** removes them all after one confirmation that names them.
  Below it, **Every map**: every map in the app whoever owns it, filterable by name or owner, each
  with a Delete that asks first (`src/admin/AdminMaps.tsx`, `src/admin/cleanup.ts`).
- **Usage numbers** — `src/utils/usage.ts` `track()` notes what a signed-in person does (opened the
  app or a page, signed up or in, quick note, map or node made, search, Think it through started
  and finished, a feeling or check-in, text split, picture drawn, view picked, map shared, attack,
  protect, discussion finished, replay played), plus every other feature through `feature()` (one `feature_used` event per feature in `FEATURES`, counted once per 3 seconds: editing, styling, zones, moving, linking, packing, folders, history, presentation, copy/paste, undo, export, minimap and more; add new features there). Only the event's name and a short label (a node
  type, a view) are sent, never a thought's text; events are batched and sent every few seconds
  and when the tab is hidden, kept for a while if offline. Browsers with Global Privacy Control
  or Do Not Track on send nothing.
- **i18n** — English, Czech, Ukrainian and Russian throughout the toolbar, panels, menus and error
  messages (`src/i18n/`), node type names included (the stored value stays English). The page asks browsers not to
  translate it (`translate="no"`, `<meta name="google" content="notranslate">` in `index.html`):
  Chrome's own translation on top garbled the menus and made node captions vanish on the map.
- **Templates** — the node panel's Info tab offers a ready branch on a node with no children yet:
  a Problem gets an issue-tree / plan-do-check structure, a Solution (goal) gets a SMART-style
  breakdown, an Idea gets "Develop this idea" (the need it meets, how it would work with the smallest
  way to try it, what would prove it, what could kill it, what is still unknown, and another idea for
  the same need), a failed (Fail) node gets "Analyze and try again", a Title gets "Study this topic"
  (in study types only: what it is, why it matters and two main parts as Titles; then each
  part's key idea and an Example, and how it connects to what you know; then what an exam would ask,
  what is still unclear and a Summary), a Question gets "Dig into this question" (why it is so and an
  example, then a common mistake and how to explain it simply), a Definition gets "Pin down this
  definition" (in your own words and an Example, then what it is not and its rule or formula), an
  Example gets "Work through this example" (what it shows and its steps, then another example and one
  where it doesn't work) and a Summary gets "Sum this up" (three key points, then what to remember and
  what to study next). A template's first level lands
  on a shape round the node: three (or six) make an equilateral triangle, four a square, any other
  number a circle, and each deeper level fans a step further out (`src/utils/shapeLayout.ts`,
  `src/utils/templates.ts`).
- **Study types** — besides the problem-solving types there are five for learning: a **Title** (📖, the
  heading of a topic or one of its parts), a **Question** (🤔, something to be able to answer), a
  **Definition** (📘, what a term means), an **Example** (🧪, a worked or real-life case) and a **Summary**
  (📝, the gist). None
  is an outcome, so like unknown they draw no halo or horns and can't be an attack's or a protection's
  type. A Question, Definition, Example or Summary written into from a template (its ghost's question asking,
  the writing answering) is a ready Quiz me card.
- **Turn into a question** — once a template's ghost is answered, its question (the prompt) no longer
  shows anywhere. ❓ *Turn into a question* on the answer's Info tab puts that question on the map as a
  **Question** node where the answer hung, with the answer now hanging from it, so the map keeps saying
  what was being answered (`utils/promptQuestion.ts`, `hooks/usePromptToQuestion.ts`). The answer keeps
  its prompt, and the button goes once the question is above it. In Quiz me the Question asks it and
  the answer under it answers, as one card.
- **Map types** — creating a map asks for a starting point: an **Empty map** (a blank canvas, no kind and
  no nodes) or one of six kinds (Problem analysis, Decision, Goal planning, Retrospective, Idea, Study),
  each seeded with a starter structure in your language, and for a mode (Personal, picked unless
  you choose Discussion). The owner can switch the mode later from the map's toolbar. A Personal map is drawn
  calm: no halo/horns, wings or crown badge on its nodes or quick-add ghosts, and no Attack tab or
  menu item (switch to Discussion for those).
- **Entrance** — the first time a map opens in this browser, Personal or Discussion, it builds
  itself up the way a template branch fills in: its nodes appear in the order they were made, each
  fading and growing in where it already sits, with links and weapon bows showing once both their
  nodes are there, and then each zone, with its wall and the realm border round a kingdom, is drawn
  whole round its nodes, in the order the zones came to be (when each parent got its second child).
  However big the map, it is all there within about 2.5 s, and a click or a
  wheel scroll anywhere on the canvas brings everything in at once. The camera stays on the opening
  framing. Later opens show the map at once; the slow node-by-node story is the **time-lapse**'s
  (`src/hooks/useNodeEntrance.ts`, `src/utils/nodeEntrance.ts`).
- **Time-lapse** — replays the map from its first node, one node at a time in the order they were
  made, with the camera following. Each node's info (its type, title and full text, as the node panel's
  Info tab shows them, read-only) opens above the bar as the node comes back, so the replay reminds you
  what every thought says; the last one stays open at the end. On the canvas the newest node also shows its
  title and text at its icon, up to 5 rows. The replay stays on each node long enough to read it (longer for a
  longer thought, about 2 to 5 s), and the bar offers three speeds, Slow, Normal and Fast, remembered in
  this browser. The arrows either side of Play (and ← / → on a keyboard) step back or forward one node
  at a time and pause the replay, so a thought can be read again or the next one brought in by hand;
  they grey out at the first and last node. A zone fades in just after the node that made it (its parent's second child), so the
  nodes come first and the zones they form follow (`src/map/TimeLapseBar.tsx`, `src/hooks/useTimeLapse.ts`).
- **Presentation** — the toolbar's Present steps through the map (or the chosen nodes or zone) as
  slides in a full-screen view. *Present this zone* in a zone's menu starts one with just that zone:
  its parent and every node below it, nested zones included (`usePresentation` `presentZone`). Each node gets a slide, with its children on it as
  cards, numbered steps in step order (so a long text carried on into pieces reads as written) and the rest left to right as they sit on the canvas; tapping a card opens that child's slide, and the
  *Under …* line goes back up to the parent's. The show goes a parent, then all of its own children one
  by one, then the next parent and its children, and so on (level by level, so a grandchild never
  interrupts its parent's siblings). The node and every child have a
  **Show on map** link that closes the presentation and opens that node on the map
  (`src/utils/presentation.ts` `computeSlideGroups`, `src/map/PresentationOverlay.tsx`). A slide shows
  its node's pictures under the text (fetched with the node the first time its slide comes up,
  `src/hooks/useSlidePictures.ts`); tap one to see it full size. A child's card shows its picture card,
  if it has one. A slide's text is sized to its length so it fits on the screen: a long thought gets
  smaller and reads left-aligned, and the *Under …* line shows two lines of the parent (`slideHeadSize`). The canvas under
  the slides stays as it was, so *Exit* lands back on exactly the view the presentation started from.
  If nodes were added or deleted while presenting (by the presenter or by anyone live), *Exit* then tells
  it on the canvas: the camera glides to each change in turn, a deleted node pops where it stood and a new
  one grows in where it now sits, all of them in the order the nodes were made; past ten
  changes the rest play together without the camera travelling, and a press on the canvas shows them all
  at once. *Show on map* skips this and goes straight to its node, and reduced motion turns it off
  (`src/utils/presentationEdits.ts`, `src/hooks/usePresentationReplay.ts`).
  Type chips under the header (*All*, then one per type the map has, with its count) narrow the slides
  and the summary to the picked types. The **Summary** tab gathers the map up instead of stepping
  through it (`src/utils/mapSummary.ts`, `src/map/PresentationSummary.tsx`): a map without a template
  lists its nodes grouped by type; a template map (some node still has a ghost's question) lists each
  question with its answer (or *Not answered yet*), grouped by template level (`Node.level`; the root and
  unleveled questions first), each level with *N of M answered* and a progress bar, and a lock line on a
  level whose level before it isn't filled in yet. The user's own nodes in a template map follow as
  *Your other notes*. Tapping a row opens its slide, or, for an unanswered question, the node on the map.
  A **⋯** menu next to *Exit* holds three things. **Add a node** opens a small sheet to write a thought,
  pick its type and put it under the slide's node (it shows among that slide's cards) or on a slide of
  its own (the show goes to it); the node goes on the map straight away, placed under its parent or in
  the middle of the view the map was left on, and a presentation of one zone or selection takes it in
  (`useNodeCreation` `addNodeFrom`, `src/map/PresentationAddNode.tsx`). It isn't there on a finished
  discussion or in the replay. **Compose slides** (the map's owner only) lists every slide in the order
  it plays, each with an eye and an up and a down arrow (buttons, so it works the same by mouse, finger
  or keyboard), and *Back to automatic order* once an order is chosen. The eye hides a slide from the
  show for everyone who presents the map: the node stays on the map, gets no slide and no card on its
  parent's slide, and its children keep their own slides; hidden slides stay in the list struck through,
  with *N hidden* and *Show all* (`Map.slideHidden`, `useMapControls` `setSlideHidden`, `hideSlides` in
  `src/utils/presentation.ts`). **Download** saves the slides as they play now (order, hidden slides,
  zone and types) as one HTML file that runs on its own in any browser: ← and → or its buttons step
  through it, and printing it gives one slide per page. Text only, since pictures stay behind the
  user's sign-in (`src/utils/presentationExport.ts`). Escape closes the menu or the sheet without
  leaving the presentation. The order is saved on the map (`Map.slideOrder`, `useMapControls`
  `setSlideOrder`, saved once the clicks pause) so everyone who presents the map sees it; a node made
  later keeps its automatic place, and rearranging a zone's or some types' slides keeps the rest of the
  saved order (`applySlideOrder`, `mergeSlideOrder` in `src/utils/presentation.ts`,
  `src/map/SlideOrderList.tsx`).
- **Opening a map** — a map opens at 100% on its first parent (its first node, else the oldest root with
  children), never on empty canvas. Coming back to a map goes to the node that was open last time, or the
  spot that was in the middle of the screen when that spot still shows a node; a search result opens on
  that node (`src/utils/openingFocus.ts`, `src/hooks/useRestoreView.ts`).
- **Search** — the magnifier in the map toolbar finds nodes by title, text or zone name (accents ignored);
  matches stay lit while everything else dims, and a result takes you to that node. Under the box,
  one chip per node type the map has (with its count) filters by type: pick one or more and only
  those nodes stay lit and are listed, combined with any typed words. The picked types stay in force
  after the search closes (the magnifier shows a dot) until *All types* clears them
  (`src/utils/nodeFilter.ts`, `src/map/NodeSearch.tsx`).
- **Hide a branch** — the map's owner can hide a branch from invited members in a node's Modify tab; hidden
  nodes carry a crossed-eye badge for the owner. Enforced by the backend, not just the UI.
- **More tools** — a newcomer sees only the basics of untangling a thought; every other tool waits
  behind one switch, *More tools* / *Fewer tools*, at the bottom of the dashboard (with a line on what
  it holds while it's off) and beside language and theme in the map's toolbar. Off: no Select, line,
  Draw a picture or display (layers) button, so no looks, presentation, Quiz me or time-lapse; no
  Personal/Discussion switch on a Personal map (a Discussion map keeps its own controls, and its owner
  can still take it back to Personal); no group or picture in the "+" menu; no picture, Text → nodes,
  Text → map or Quiz me on the right-click menu; no split, change or swap parent, lock (unless locked)
  or extract in a node's Info tab, and no Connections tab on a Personal map; no New folder or Text → map on
  the dashboard; and *New map* and *Think it through* ask for no colours or mode (always Personal).
  Nothing is removed. A new account starts with it off (`preferences.moreTools = false`, saved by the
  backend when the account is made), an older account has nothing saved and keeps every tool, and a
  demo starts with it off (this browser's copy carries the switch, `mc_more_tools`). See
  `utils/moreTools.ts`, `hooks/useMoreTools.ts`, `components/MoreToolsSwitch.tsx`.
- **Simplified view** — the toolbar's `Aa` menu has a switch that shrinks icons and drops halo/horns,
  wings and circle-parent rings to cut visual noise. It defaults to on for a phone-sized screen and
  is remembered per browser.

- **One word per concept** — every word on screen that names a concept comes from
  [docs/glossary.md](../../docs/glossary.md), so no two things share a name: the node panel's
  *Connections* tab (was *History*, which is the Discussion map's own log, now titled *Discussion
  history*), *Move under…* for a new parent (was *Change*), *Show all text* / *Show less* for a long
  text (was *Expand* / *Collapse*, which in Czech, Ukrainian and Russian read like *Pack*), *Inbox* for
  the place quick notes land (was also *Unsorted notes*) and *Map* (was sometimes *board*).

## Known API limitations reflected in the UI

- Combat has no cooldowns. In Battle (Discussion) mode attacks do damage (a map made from *New map* or *Think it through* starts Personal; one made through the API without `discussionMode` is still a Discussion map); the map's owner may
  attack with any node type, other members answer a negative node with a positive one and a positive
  node with a question or a Problem / Problematic option (enforced by the backend's `attackAbl.ts`).
  In Creating mode attacks only add their node and do no damage. The one way to stop a battle-mode
  attack is a protection node, created by the target's own owner.
- An attack belongs to no zone of the castle it hits. Another member's attack, or the imitated opponent's
  move, is placed outside the walls of that castle and can't be dragged into any castle. Dragging an
  attack onto another attack makes a zone of attacks (dragging it back out hangs it from its target
  again), and any node can join that zone; attacks link to each other like any nodes (Choose, then
  Link). In a discussion nobody can drag their own nodes into another player's castle either
  (`utils/zoneRules.ts` `othersTerritory`). Opening an attack on
  one of your nodes lands on its Attack tab, ready to strike back (each hit on it heals your node by
  10); the opponent's-turn panel offers the same right after its move.
- A strong attack (a Counterpoint, which takes a fresh node to 75%, or a Fatal flaw, which takes it to
  50%) plays Pac-Man while the mouse rests on it, or on the node it hit (then every strong attack on
  that node runs at once), or once when you tap the attack itself on a phone (stepping onto it with the
  panel's arrows, or tapping the node it hit, leaves it still): the attack node itself, its icon unchanged,
  runs to the node it hit (or that node's shield), nudges into it once and runs back, while a wedge facing
  the target opens in its round icon like a mouth, starting as the empty part of its health ring and
  widening on the way in (`utils/pacman.ts`, `hooks/useTapChomp.ts`, `NodeCard`'s `chomp`). A Nitpick stays still.