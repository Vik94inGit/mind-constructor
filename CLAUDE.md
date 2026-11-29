# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working in this repository.

> **Before doing any implementation or task, check the available Skills and use whichever ones
> are relevant.** Do this first, not as an afterthought.

## What this is

Mind Constructor is "notes you can see". The main path is personal: jot a thought in a second (a
quick note lands in the user's **Inbox** map, `Frontend/web/src/utils/inbox.ts`), lay thoughts out
on a canvas as typed **nodes** (Problem / Problematic option / Solution / Option / Success / Fail /
Idea / unknown, and for studying Title / Question / Definition / Example / Summary) whose place, zone and links show how they relate, and find any of them again with search
across all maps. A thought can also carry how it feels to the user (a private emoji badge), and *Think it through*
asks how they feel before and, later, after, so the dashboard can show the shift. Starter structures arrive as faded **ghost** nodes that carry only a question
(`Node.prompt`) and fill in as the user answers them.

On top of that, maps can be shared and edited live, and a map in **discussion mode**
(`Map.discussionMode !== false`; "Personal"/creating mode is `false`) becomes a battle: members
attack nodes with objections, shield their own, and the owner can play an imitated opponent. On the
canvas a discussion reads as a realm under siege (`Frontend/web/src/utils/siege.ts`): a zone whose
parent hangs from nothing is the **kingdom**, a zone whose parent hangs from another node is a
**castle** inside it, and every zone outline is drawn as a wall, with the kingdom's outer border drawn
automatically round the whole tree (`CanvasBackdrop.tsx`, `canvasLayout.ts` `realmOutline`). A
discussion is finished only **fairly** (the opponent had the last word, or everyone agreed), and
every edit and deletion in it is kept in an append-only **history** visible to all members.

## Repo layout

One git repository:

- **`Backend/`** — Express 5 + TypeScript + MongoDB (Mongoose) REST API plus a Socket.IO server.
  Its own [Backend/CLAUDE.md](Backend/CLAUDE.md) is the authoritative reference for the domain model,
  layering (routes → controllers → abl → dao → models), combat/finish/history rules and every node
  field. REST reference: [Backend/docs/api-guide.html](Backend/docs/api-guide.html).
- **`Frontend/web/`** — React 18 + TypeScript + Vite + Tailwind 4 SPA. Its
  [README](Frontend/web/README.md) is the feature-by-feature rundown of the UI.
- **`.github/workflows/ci.yml`** — CI, see below.
- `docker-compose.yml`, `render.yaml`, [DEPLOY.md](DEPLOY.md) — deployment (backend on Render,
  frontend on Vercel; `Frontend/web/vercel.json` rewrites `/api/*` to the backend).

## Commands

```bash
# Backend (cd Backend) — needs a .env, see Backend/.env.example and Backend/CLAUDE.md
npm run dev          # http://localhost:3000
npx tsc --noEmit     # typecheck
npm run test:run     # vitest once; DAOs are mocked, no MongoDB needed

# Frontend (cd Frontend/web)
npm run dev          # http://localhost:5173, VITE_API_URL defaults to http://localhost:3000
npm run lint         # tsc --noEmit
npm test             # vitest run (jsdom); npm run test:watch for watch mode
npm run build        # tsc -b && vite build
```

**CI** runs on every pull request and every push to `main`: the backend job does `npm ci`,
`npx tsc --noEmit`, `npm run test:run`; the frontend job does `npm ci`, `npm run lint`, `npm test`,
`npm run build` (Node 22). Run the same commands for whichever side you touched before pushing.

## Frontend architecture (`Frontend/web/src`)

- **`pages/`** — `DashboardPage` (on a phone the main menu is a node with a ring of ghosts, `dashboard/MenuNode.tsx`; a computer keeps quick note, Inbox and "What's on your mind?" stacked; then folders + maps grid),
  `ThinkPage` (the guided "Think it through" flow, logic in `utils/thoughtFlow.ts` and `think/`),
  `MapPage` (the canvas; ~2,400 lines, so most behavior is pulled out into `hooks/` and `map/`),
  `SplitTextPage`, `AdminPage`, login/register.
- **`api/`** — one module per backend resource (`maps`, `nodes`, `edges`, `lines`, `folders`,
  `state`, `auth`, `usage`) over `client.ts`. `socket.ts` holds the one shared Socket.IO connection; it
  connects cross-site straight to the backend and also sends the short-lived socket token, because
  Safari won't send the session cookie there (see `Backend/src/realtime/socketToken.ts`).
- **`hooks/`** — canvas behavior as testable hooks: `useMapData` (loading + realtime merge via
  `useMapSocket`), viewport/framing, drag and drop, marquee select, node creation, pack mode, line
  drawing, the change-parent mode (`useReparent`, `reparent` in `useCanvasMode`, opened from the node panel; `utils/edgeRedirect.ts` also swaps a child with its parent), the zones and what the canvas reads off them (`useZoneGroups`), the map's entrance and the view it settles into (`useMapEntrance`, with `useAutoPack` for the overview), presentation, undo of moves, the map's Deleted list (`useDeletedNodes`: everything deleted since the map was opened, each to restore; a grown template is taken back through it too), position glide, `useCanvasMenu` (the node, zone and canvas menus as one value, so only one is ever open), `useDismiss` (every menu and popover closes on a press outside or Escape through it), `useWeaponReplay` (weapon marks in the
  time-lapse replay; `MapPage` loads `GET /api/:mapId/attacks` so the replay shows health as it was).
- **`map/`** — canvas components: `NodeCard` (its badges and icon face in `nodeCard/`; drawn on the canvas through the memoized `CanvasNodeCard`, which takes one stable `actions` object from `hooks/useStableActions` so a drag or pan doesn't redraw every card), `StickerCard` (a node in the cards view, which draws no links and lays its cards close: `utils/cardPack.ts`, `hooks/useCardPacking.ts`; it keeps to what fits the screen, showing one numbered zone at a time when it can't: `utils/cardFit.ts`, `hooks/useCardFit.ts`), `ViewPrompt` (whole map, overview or cards, asked once the map has built itself up; the overview auto-packs parents, `utils/autoPack.ts`), `CanvasBackdrop` (zones, walls, realm
  border), `MiniMap` (with `AreaStrip` on top: a full map grows extra areas, one shown at a time, `utils/mapAreas.ts`, `hooks/useMapAreas.ts`), `ViewCorner` (eye menu, zoom, minimap in the bottom-right corner),
  `QuickAddGhosts` (type and emoji rings), `NodePanel` + `nodePanel/` tabs (Info, Modify, Attack,
  Protect, Packed, Connections; pictures in `useNodeImages`), `SiegePanel` (the imitated opponent's turn), `HistoryPanel` (the map's
  discussion history), `FinishedBanner`, `TimeLapseBar`, zone menus and style pickers.
- **`utils/`** — pure logic, each with a `*.test.ts` beside it: `zoneRules.ts` (where a new node
  may go: no node inside a zone it doesn't belong to, zones never overlap, no wasted space; a node the
  user drags only keeps off other nodes and keeps zones apart, its `free` mode),
  `canvasLayout.ts`, `answerSubzone.ts` (a problem and its solutions, or a solution and its problems, set apart inside their zone; also a filter for *Extract text*), `siege.ts` (opponent strategies and moves), `finish.ts` (mirrors the backend's
  `finishRule` so the Finish button can say why it waits; the server still decides), `nodeType.ts`
  (mirrors `allowedAttackTypes`), `seedMap.ts`/`templates.ts` (starter structures as ghosts, in the
  user's language, asked in rounds: `templateLevels.ts` keeps a later round locked and off the canvas until the earlier ones are answered, `hooks/useLevelReveal.ts` says when one opens), `shapeLayout.ts` (templates and the Think map laid out as a circle, square or triangle, shared with the preview), `textSplit.ts`, `pictures.ts` ("Draw a picture": a connect-the-dots of ghost nodes whose lines ink in as they are written, `Node.picture`), `cardGlue.ts` (cards glue side to side and never
  overlap), `parentMagnet.ts` (a moved parent pulls its own far children back in; `magnetLayouts.ts` lays them out round it as a ring, tree or two sides), `emojiFace.ts` (emoji first, each type's emoji, a still emoji), `usage.ts` (`track()`: how the app is used, a name and short labels per event, never a thought's text; shown on the admin page by `admin/UsageSummary.tsx`), `quiz.ts` (Quiz me: cards from the map itself, a ❓, Problem or goal asking and its ✅ children answering; the viewer's own marks, `map/QuizOverlay.tsx`), `openPanels.ts` (several node panels open at once, tiled, a limit per device), `feeling.ts` (a viewer's own
  feeling per thought and the before/after check-in, private to them like the rest of their view of a map).
- **`offline/`** — read cache of every GET plus an outbox of changes made offline, replayed in order
  once the server is back (temporary `local_…` ids swapped for real ones); `public/sw.js` caches the
  app shell.
- **`i18n/`** — English, Czech, Ukrainian, Russian. Every user-visible string goes through
  `translations.ts` / `uiStrings.ts` / `siegeStrings.ts` / `thinkStrings.ts` / `feelingStrings.ts`
  (each holds the shape and the English) and `locales/<cs|uk|ru>.ts` (that language's copy of all
  five, loaded only when picked: `loadTranslation`); add a new string in all four. Stored values
  (node types etc.) stay English.
  A word on screen that names a concept comes from [docs/glossary.md](docs/glossary.md) (one word
  per concept, one concept per word); a new concept adds its row there in all four languages.
- **More tools** (`utils/moreTools.ts`, `hooks/useMoreTools.ts`): a new account sees only the basics
  of untangling a thought, and discussion, pictures, looks, presentation, Quiz me, folders and power
  editing wait behind one switch. When adding a tool that a first-time user doesn't need, gate it on
  `useMoreTools().moreTools` rather than putting it in front of everyone.
- Per-browser view preferences (card fills, locked blocks, minimap) live in
  `localStorage`; anything that should follow the user across devices goes through `/api/state`
  (`context/UserStateContext.tsx`).

## Conventions

- Keep the frontend's mirrored rules (`utils/finish.ts`, `utils/nodeType.ts`) in step with the
  backend's (`finishAbl.ts`, `attackAbl.ts`) in the same change.
- Pull logic out of `MapPage.tsx` into a hook or a pure util with tests rather than growing it.
- A node's children by parent come from `childrenByParent` / `childIdsByParent` in `utils/mapGraph.ts`,
  with the caller's own rule for which parent counts, rather than another hand-built map.
- **Design before code for gestures.** Before building a new gesture on the map (a drag, hold, tap
  target, right-click, key or mode) or changing how one behaves, write a one-page sketch in
  `docs/gestures/<name>.md` from [docs/gestures/TEMPLATE.md](docs/gestures/TEMPLATE.md), check it
  against the inventory in [docs/gestures/README.md](docs/gestures/README.md), and get one quick test
  from the user before coding. Then build it in one PR that links the sketch and updates the
  inventory. If asked to build a gesture without a sketch, draft the sketch first and ask for the test.
- When you add, rename or remove a route, ABL module, DAO or model, update
  [Backend/CLAUDE.md](Backend/CLAUDE.md); when you add or change a user-facing feature, update
  [Frontend/web/README.md](Frontend/web/README.md); update this file when the layout or the
  product's shape changes.
