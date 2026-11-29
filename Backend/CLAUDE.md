# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working in **this** directory

> **Before doing any implementation or task, check the available Skills and use whichever ones
> are relevant.** Do this first, not as an afterthought.

## What this is

The backend for Mind Constructor: notes you can see. The product's main path is personal — jot a
thought (a quick note lands in an Inbox map), lay thoughts out on a canvas, find any of them again
through search — with sharing and a discussion ("battle") layer on top. Users build a
**map** of **nodes** (Problem / Problematic option / Solution / Option / Success / Fail / Idea / unknown,
plus the study types Title, Question, Definition, Example and Summary, which like unknown have no outcome and are never an attack's or a protection's type)
connected by **edges** with a sentiment (positive/negative/neutral). Multiple invited members work
the same map live over Socket.IO. Layered on top of the mapping itself is a "combat" system:
members can attack *any* node on the map with one of three weapons (nitpick/counterpoint/
fatalFlaw, each with its own damage) to deplete its health, and each landed attack spawns a visible
"weapon node" pointing at its target. Combat has two modes per map (`Map.discussionMode`): **Battle**
(Discussion, the default) — attacks hurt, and only the map's owner may attack with any node type;
every other member is limited by the target's side (see `attackAbl.ts`'s `allowedAttackTypes`) — and
**Creating** (Personal) — attacks still spawn their node but are decoration only (no damage, no
heal, any type). No cooldowns either way. Landing a hit on a weapon node heals whatever that weapon
node's own target's parent is, for whoever lands it (battle mode only).
The one way to actually stop an attack: a **protection node**, created by a node's own owner
(`POST /api/nodes/:nodeId/protect`), fully blocks every attack on its linked target for as long as
it stays undefeated (see `attackAbl.ts`'s `protectNodeAbl`/`findActiveProtectorDao`). Nodes can also
be **packed** into a chosen container node (`packAbl.ts`) — folded off the canvas, reversible via
unpack — and given one of three visual size tiers, which a container auto-bumps out of once
something is first packed into it. The backend also derives read-only insight from the graph:
auto-detected circles (`parentId` stars — see `circleAbl.ts`) and attack indicators.

Stack: Express 5 + TypeScript + MongoDB (Mongoose), plus a Socket.IO server (attached to the same
HTTP server) for live map updates. Full REST endpoint reference:
[docs/api-guide.html](docs/api-guide.html).

## Commands

```bash
npm run dev              # nodemon + tsx, runs server.ts on $PORT (default 3000)
npm run build             # tsc -> dist
npm test                  # vitest, watch mode
npm run test:run          # vitest, single run (use this one for CI-style checks)
npx vitest run tests/nodeAbl.test.ts        # single test file
npx vitest run -t "test name substring"     # single test by name
npm run admin:promote -- someone@example.com  # promote a user to admin (no in-app endpoint for this, by design)
npm run images:move       # move inline pictures into the image store, and MongoDB-kept ones into the bucket
npm run db:stats          # print collection counts/sizes of the connected database
npx tsc --noEmit          # typecheck (CI runs this before the tests)
```

Requires a `.env` with `PORT`, `MONGO_URI`, `SESSION_SECRET`, `REDIS_URL`, `GOOGLE_CLIENT_ID` (the
OAuth client id "Sign in with Google" ID tokens are verified against — see `authAbl.ts`'s
`googleAuthAbl`). `REDIS_URL` may be left unset locally (sessions fall back to an in-memory store —
see `server.ts`), but is required in production. `S3_*` (optional) turns on file storage for node
pictures — see the image store below.
`test-db.ts` is a standalone connectivity check (`npx tsx test-db.ts`), not part of the test suite.

Tests mock the DAO layer with `vi.mock(...)` (see any file in `tests/`) rather than hitting a real
MongoDB, so `npm run test:run` doesn't need `MONGO_URI` to pass.

CI (`.github/workflows/ci.yml`, on every PR and push to `main`) runs `npm ci`, `npx tsc --noEmit` and
`npm run test:run` here, and lint/test/build in `Frontend/web`; run the same before pushing.

## Architecture

Strict layering, one direction only: **routes → controllers → abl → dao → models**.

- **`src/routes/*.ts`** (`authRoutes.ts`, `mapRoute.ts`, `nodeRoute.ts`, `edgeRoute.ts`, `lineRoute.ts`, `imageRoute.ts`, `userStateRoute.ts`, `folderRoute.ts`, `usageRoute.ts`, `adminRoute.ts`) — wires
  URLs to controller functions, applies `protect` (and `requireAdmin` where needed) from
  `src/middleware/auth.ts`. No logic here. Mounted in [server.ts](server.ts) as `/api/auth`,
  `/api/nodes`, `/api/edges`, `/api/lines`, `/api/admin` (admin only, mounted before the map routes: `GET /users` every account with `ownedMaps`, `writtenNodes`, `lastActiveAt` and `unused`; `POST /users/delete-unused` body `{ userIds }`, deletes only those still unused, returns `{ deleted, skipped }`; `GET /maps` every map with owner and counts; `DELETE /maps/:mapId` any map with its whole cascade; see `adminAbl.ts`: unused means not an admin, no node written that isn't an untouched ghost, and no sign of life, sign-up included, for 30 days), `/api/usage` (how the app is used — `POST /` any signed-in user: body `{ events: [{ name, props?, at? }] }`, at most 50, 202; `GET /summary?days=1–365&includeDemo=` admin only: active people today/7/30 days, people who came back another day, accounts/maps/nodes made, people per day, and per event and per feature (`feature_used` events grouped by their `feature` label) how often and by how many; see `usageAbl.ts`), `/api/images` (`GET /:imageId`, a stored node picture — see the image store below), `/api/state` (the signed-in user's own state, so they pick up where they left off on any device — `GET /` preferences + last map, `PATCH /preferences` (theme, language, reading mode, compact view, `emojiUp` (emoji face up; off by default — the old `emojiFirst` is still accepted but no longer read), and `typeEmoji`: the user's own emoji per node type, or `"symbol"` to keep that type's symbol, and `nodeFade`, 0–100: how strongly quiet nodes fade on the canvas, and `moreTools`: every tool on screen or only the basics, saved as `false` for every new account by `authAbl.ts` (register and a first Google sign-in), unset on older accounts, which keep every tool), and `offerGhosts`: whether the ring of quick-add ghosts comes up by itself, unset meaning it does, `GET`/`PATCH /maps/:mapId` their view of a map (including `feelings`, their own feeling per node from the 16 `FEELINGS` (worried, anxious, scared, sad, angry, frustrated, confused, tired, curious, hopeful, excited, happy, proud, grateful, calm, relieved) and `checkIn`, `{ before, after }` each `{ feeling, strength 1–5, at }` or null: how they felt about the map before and after thinking it through, and `quizMarks`, their own Quiz me mark per node, one of `QUIZ_MARKS` (notYet, shaky, know); private to them like the rest of the view), `GET /check-ins` (every map's check-in, mapId → `{ before, after }`, for the dashboard), `GET`/`PATCH`/`DELETE /drafts/:kind`; see `models/UserState.ts`), `/api/folders` (a user's own dashboard folders — `GET`/`POST /`, `PATCH`/`DELETE /:folderId`, and `PATCH /maps/:mapId` with `{ folderId | null }` to file a map; mounted before the map routes so `folders` isn't read as a mapId), and `/api` (map routes — note the mount point itself has no `/maps`
  segment, so these resolve as `/api/{mapId}/{nodes,edges,lines,circles/select,circles/deselect,
attack-indicators,summary}`, not `/api/maps/{mapId}/...`). `GET /api/search?q=` (same router, declared before `/:mapId`; `searchNodesAbl` + `searchNodesDao`) searches every node the caller can see across all their maps — text, title, prompt or zone name, case-insensitive substring, newest first, at most 50 — and returns a snippet around the match rather than the full text, with the hidden-branch rule of `getNodesByMapDao`. `DELETE /api/nodes` (body: `{ nodeIds }`)
  is the bulk counterpart of `DELETE /api/nodes/:nodeId` — one request for a multi-select delete
  instead of N parallel single-node ones; same per-node ownership check, silently skipping any id
  the caller doesn't own rather than failing the whole batch. `PATCH /api/nodes` (body:
  `{ moves: [{ nodeId, x?, y?, cardX?, cardY? }] }`, at most 500; `moveNodesAbl` + `moveNodesDao`, one
  `bulkWrite`) saves a group move (dragged selection, glued cards, a parent's magnet) the same way, only
  the caller's own nodes, and broadcasts one `nodes:moved` (the moved nodes) per map, with nodes in a
  hidden branch in a separate batch so they don't hold back the rest. `GET /:mapId/nodes` omits each node's
  own `text` (see `getNodesByMapDao`'s `.select("-text")`) — a frontend hides most node captions by
  default, so sending the full text of every node on every load would mostly go to waste;
  `POST /:mapId/nodes/text` (body: `{ nodeIds }`, via `getNodesTextDao`) is the lazy backfill the
  client calls, in bulk, only for whichever nodes actually need their real text right now.
- **`src/controllers/*.ts`** — HTTP concerns only: pull `req.user`/`req.params`/`req.body`, call
  one ABL function, translate its return value and thrown error classes into a status code + JSON
  body, call `broadcastToMap` on success. Every handler behind `protect` is written as
  `authed(logLabel, async (req, res, userId) => …, { errors, message })` from
  `controllers/errorHandling.ts`: it answers 401 if `req.user` is missing, hands the action the
  caller's id, and sends anything thrown through `handleAblError`, which maps `ValidationError`
  (400), `MapFinishedError` (409) and the action's own `errors` list of ABL error classes before
  falling back to a 500 with `message`. The same file has `fail(res, status, error)`,
  `param(req, name)`, `publicMapIdOf(doc)` and `isIdList(value)`. Follow that pattern for any new
  endpoint rather than writing a try/catch or a different error shape. Only the public auth
  routes in `authController.ts` keep their own try/catch.
- **`src/abl/*.ts`** ("application business logic") — the actual domain logic: validation (via
  `zod` schemas + `parseOrThrow` from `abl/errors.ts`, which turns a failed `safeParse` into a
  `ValidationError`), authorization checks (map membership, node ownership), and orchestrating DAO
  calls. Each module defines its own domain-specific error classes (e.g. `MapNotFoundError`,
  `ParentNotOwnedError`) that the matching controller knows how to map to a status code. Modules:
  `authAbl`, `userAbl`, `mapAbl`, `nodeAbl`, `edgeAbl`, `lineAbl`,
  `attackAbl`, `attackIndicatorAbl`, `finishAbl`, `historyAbl`, `circleAbl`, `packAbl`, `imageAbl`,
  `userStateAbl`, `folderAbl`, `adminAbl` (the admin page's clean-up: unused accounts, any map), `usageAbl` (usage events: only names from its `EVENT_PROPS` and short whitelisted labels are kept, never a thought's text; unknown events or labels and times older than a week are dropped quietly so one bad event doesn't lose the batch).
- **`src/dao/*.ts`** (`userDao`, `mapsDao`, `nodeDao`, `edgeDao`, `lineDao`, `attackDao`, `imageDao`, `historyDao`,
  `visibilityDao`, `userStateDao`, `folderDao`, `usageDao`, `adminDao`, `userContentDao`) — the only layer
  that touches Mongoose models directly. `dao/nodeRefs.ts` lists the Node fields that point at another node and
  their populate projection, shared by `nodeDao`'s `NODE_POPULATE` and `mapsDao`'s `getNodesByMapDao`; add a new
  node-ref field there, not to either list.
- **`src/models/*.ts`** (`User`, `Map`, `Node`, `Edge`, `Line`, `Attack`, `Image`, `NodeRevision`, `UserState`, `Folder`, `UsageEvent` (one usage event: user, name, labels, demo flag, time and UTC day; a TTL index drops it after 400 days)) — schemas. Each one strips
  `_id`/`__v` in its `toJSON` transform and exposes only a public id instead (`nodeId`, `mapId`,
  `edgeId` — nanoids, not Mongo ObjectIds). **This public/internal id split is load-bearing
  everywhere**: DAOs take a public id in, resolve it to an internal `ObjectId` to query with;
  anything that forgets to resolve (`parentId` below is one worked example of the pattern) breaks
  silently or throws a Mongoose cast error.

Cross-cutting pieces:

- **`src/middleware/auth.ts`** — `protect` reads `req.session.userId` (a Redis-backed, cookie-based
  session — see `server.ts`'s `express-session`/`connect-redis` setup, `mc_sid` cookie), loads the
  user, rejects blocked users (checked per-request, not just at login), attaches `req.user`.
  `requireAdmin` must run after it. `POST /api/auth/logout` (`authController.ts`) now actually
  destroys the session server-side — unlike the JWT version this replaced, blocking or logging out
  a user revokes access immediately rather than waiting for a token to expire client-side.
- **`src/realtime/io.ts`** — Socket.IO server sharing the same HTTP server *and the same
  express-session middleware instance* as the REST API (`io.engine.use(sessionMiddleware)`), so a
  browser's `mc_sid` cookie authenticates the socket handshake against the same session store. One
  room per map, keyed by the map's public id, plus one `user:{id}` room per signed-in user that
  `notifyUser(userId, event, payload)` addresses (an invite sends `map:invited` to the invitee). `broadcastToMap(publicMapId, event,
payload)` is the one function controllers call after a mutation commits; it's a no-op if `io`
  was never initialized (true under the test app), so it's safe to call unconditionally.
- **`src/realtime/socketToken.ts`** — Safari never sends the `mc_sid` cookie on the cross-site socket
  handshake, so the frontend also fetches a short-lived HMAC token (`GET /api/auth/socket-token`, over
  the same-origin REST API where the cookie *is* sent; `SOCKET_TOKEN_TTL_MS` = 2 min, keyed by
  `SESSION_SECRET`) on every connect/reconnect and hands it to the handshake. `io.ts` accepts either; the
  user is still looked up, and a blocked one refused, at handshake time.
- **`src/abl/errors.ts`** — shared `ValidationError` + `parseOrThrow`.
- **`src/middleware/rateLimit.ts`** + `helmet` in `server.ts` — the sign-in routes (`/register`, `/login`,
  `/google`, `/demo`) allow `AUTH_MAX_ATTEMPTS` (20) per address per 15 minutes (in-memory store, `429`
  after); every other `/api` call is capped by `apiLimiter` at `API_MAX_REQUESTS` (1200) a minute,
  counted per signed-in user (`apiKey`; production traffic arrives through Vercel's rewrite, so many
  people can share one address) and per address without a session; every response carries helmet's
  security headers, with `Cross-Origin-Resource-Policy: cross-origin` so the frontend's own origin can
  still load `/api/images`.
- **Hardening rules worth keeping:** a failed login always runs one bcrypt comparison (a dummy hash
  when the email is unknown), so reply time doesn't reveal registered emails; new passwords are 6 to 72
  bytes (bcrypt ignores the rest); bulk id lists in bodies go through `isIdList`
  (`controllers/errorHandling.ts`, at most `MAX_ID_LIST` = 5000 short ids); user text that goes into a
  RegExp goes through `src/utils/escapeRegExp.ts`; socket handlers catch their own errors, and
  `server.ts` logs an unhandled rejection instead of letting it stop the server. Note that zod's
  string `.max()` counts code points, not `.length`.
- **`src/abl/authAbl.ts`** `googleAuthAbl` — "Sign in with Google" is one endpoint
  (`POST /api/auth/google`) for both registering and logging in: the frontend hands it a Google ID
  token (never a password), the backend verifies it against `GOOGLE_CLIENT_ID` via
  `google-auth-library`, then resolves an account by the token's `sub` claim (`User.googleId`) —
  falling back to matching by email (linking Google onto an existing password account) before
  creating a brand-new one with a username taken from the Google profile name (else the email's
  local part; `defaultUsername`) and `User.usernameConfirmed: false`, so the frontend offers to
  change it once (`PATCH /api/auth/me/username`, `setUsernameAbl`). Usernames are unique regardless
  of case; registering without one gets the email's local part. `User.passwordHash`
  is therefore optional: a Google-only account never gets one, and `loginAbl` treats that the same
  as a wrong password rather than a distinct error, so a probing login can't tell which case it hit.
- **`src/abl/authAbl.ts`** `createDemoSessionAbl` (`POST /api/auth/demo`, no request body) — "try it
  without registering": mints a throwaway `User` (`isDemo: true`, no password/googleId,
  `createDemoUserDao`) and a real, already-seeded `Map` for it via `mapAbl.ts`'s own `createMapAbl`
  (the `"demo"` `MAP_TEMPLATES` entry, *Should I change jobs?* — a Problem with two Option children,
  each with its own Success/Fail child, so it's already an auto-detected circle), made as a Personal
  (`discussionMode: false`) decision map, since untangling a decision of your own is what the app
  leads with. Isolated per visitor, not a shared
  map — every call creates a brand-new account+map pair. Returns the same `{ user }` shape every
  other auth endpoint does (plus `{ map: { mapId } }` so the frontend can navigate straight there)
  and signs the caller in via the same session cookie. No cleanup job for these accounts exists yet.
- **`src/abl/circleAbl.ts`** — a "circle" is a node with 2+ direct `parentId`-children (the
  parentId "star" a frontend draws as a plain translucent, sentiment-colored backdrop — positive-
  majority halo color vs. negative-majority horns color, no actual halo/horns/wings artwork).
  Circles are computed on the fly from current nodes' `parentId` on every request, never persisted.
  Selecting one (`POST /:mapId/circles/select`) locks its members (`Node.locked`) and unlocks every
  other node; a frontend's layout/physics loop is expected to drift every unlocked, group-member
  node and leave locked ones alone — once a circle is chosen there's nothing left to click out to,
  so its members hold their drifted position for good, not just until the next drag. A member
  leaves its circle by clearing its own `parentId` (`PATCH /api/nodes/:nodeId` with `parentId:
null`, e.g. a frontend's drag-node-out-of-the-backdrop gesture) — once a root has fewer than 2
  children left it simply stops being a circle. A same-sentiment k-core ("cluster") detector
  wouldn't work here: this app's maps are normally trees radiating from a Problem/Option node, and
  a tree's k-core for any `minDegree >= 2` is always empty (a forest has no cycles), so that
  approach could never actually fire on a real map.
- **`Line`** (`models/Line.ts`, `lineAbl.ts`, `lineDao.ts`) — a separator line a member draws on a map: a
  polyline of 2..200 canvas points (`{ x, y }`, within ±10000), meant to split groups of nodes apart
  visually. Purely a drawing — nothing about nodes, zones or edges reads it, and the backend does not
  police where its points sit (the frontend only offers spots that no node or zone covers). Any member
  may draw one (`POST /api/lines/:mapId`, body `{ points }`); `GET /api/:mapId/lines` lists a map's
  lines (members only); `DELETE /api/lines/:lineId` is allowed for whoever drew it or the map's owner
  (`NotLineDeleterError` otherwise). Broadcast to the map's room as `line:created` / `line:deleted`, and
  removed with the map (`deleteMapDao`'s cascade).
- **`Node.emoji`** — an optional emoji (max 32 chars, `""` = none; letters/digits refused by
  `emojiSchema` in `nodeAbl.ts`) set via `POST`/`PATCH /api/nodes`, owner-only. A frontend draws the
  node's icon as a two-sided card: the emoji on one face, the type's symbol on the other. Like `title`,
  it is *not* stripped from `GET /:mapId/nodes`.
- **Image store** (`models/Image.ts`, `dao/imageDao.ts`, `abl/imageAbl.ts`, `imageController.ts`,
  `routes/imageRoute.ts`, `config/fileStorage.ts`) — a node's pictures live outside the Node document:
  an `Image` record (mime type and the map/node/user it belongs to) per picture, its bytes in an
  S3-compatible file storage bucket (Cloudflare R2 suggested; `S3_BUCKET`, `S3_ENDPOINT`,
  `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, optional `S3_REGION` — see `.env.example`) under
  `images/<imageId>`, or in the record itself (`Image.data`) when no bucket is configured. The bucket
  stays private; the backend reads pictures back itself. A frontend still
  sends pictures as data URLs; `updateNodeAbl` stores each one and saves its address
  (`/api/images/<imageId>`) on the node instead, accepts an address back only for a picture stored for
  that same node (`"unknown picture"` otherwise), and deletes any of the node's pictures it no longer
  points at. `GET /api/images/:imageId` serves the image itself (not JSON), with a long private cache,
  to whoever may open its node (`findNodeDao`'s membership and hidden-branch rules); 404 otherwise.
  Pictures (and their bucket files) go with their node (`deleteNodeDao`'s cascade, including the weapon/protection nodes it
  takes along) and with their map (`deleteMapDao`). Nodes saved before the store existed may still hold
  inline data URLs (both kinds are valid); `npm run images:move` moves them into the store, and moves
  pictures still kept in MongoDB into the bucket once one is configured.
- **`Node.iconImage`** — an optional small square thumbnail (sent as a JPEG/PNG/WebP data URL of at
  most `MAX_ICON_IMAGE_CHARS` = 40 000 chars, kept in the image store; `""` = none; `iconImageSchema` in
  `nodeAbl.ts`) set via `PATCH /api/nodes/:nodeId`. A frontend cuts it from one of the node's pictures
  and draws it as the node's icon in place of the type's symbol. Unlike `images`, it is kept on
  `GET /:mapId/nodes`.
- **`Node.cardImage`** — like `iconImage`, but a small copy of a picture in its own shape (at most
  `MAX_CARD_IMAGE_CHARS` = 80 000 chars), drawn as a picture card under the node. Independent of
  `iconImage` (a node can show either or both) and also kept on `GET /:mapId/nodes`.
- **`Node.images`** — pictures attached to a node (screenshots, photos), sent as image data URLs
  (`data:image/png|jpeg|webp|gif;base64,…`) and kept in the image store: at most `MAX_NODE_IMAGES` (6),
  each at most `MAX_IMAGE_CHARS` characters (`imagesSchema` in `nodeAbl.ts`). Set via
  `PATCH /api/nodes/:nodeId` with the whole list (`[]` removes them all; a picture already stored is
  sent back as its address), owner-only like every node edit; the frontend shrinks and re-encodes each
  picture before sending it. Like `text`, stripped from `GET /:mapId/nodes` (`.select("-text -images")`)
  — a frontend fetches them with the single node (`GET /api/nodes/:nodeId`) when its panel opens. The
  JSON body limit in `server.ts` (3 MB) is sized to fit a full list.
- **`Node.text`** — may be `""` on `POST /api/nodes/:mapId` (`createNodeSchema`): a frontend lets a
  member sketch a branch first (drag a type out of the quick-add ring) and write it later. `PATCH`
  still refuses an empty text, and weapon/protection nodes still require one.
- **`Node.title`** — an optional short label (max 80 chars, `""` = none) a frontend shows under a node
  in place of the start of its `text`. Set via `POST`/`PATCH /api/nodes` (`titleSchema` in
  `nodeAbl.ts`; an empty string on PATCH clears it). Unlike `text`, it is *not* stripped from
  `GET /:mapId/nodes` — it's small enough to ride along, and it's what lets a frontend caption a node
  without the lazy `text` backfill. The `"demo"` map template seeds a couple of titles.
- **`Node.prompt` / `Node.ghost`** — a ghost is a node made with empty text (`createNodeAbl` sets
  `ghost` from the text); the first non-empty `text` on `PATCH` clears it. `prompt` (max 200 chars,
  `""` = none) is the question a frontend shows as the ghost's placeholder — map templates create
  ghosts with a prompt and no text or title. Both ride along on `GET /:mapId/nodes` like `title`:
  the stored flag is what lets a frontend fade a ghost without the lazy `text` backfill.
- **`Node.level`** — which round of a leveled template a ghost belongs to (whole number 1..9, `null` =
  none: a template's root and every other node). Set only on `POST /api/nodes/:mapId` (`levelSchema`
  in `nodeAbl.ts`); rides along on the node list. The backend only stores it: the frontend
  (`utils/templateLevels.ts`) keeps a level's ghosts locked until every ghost of the earlier levels
  under the same template root has been filled in (or deleted).
- **`Node.area`** and **`Map.areaCount`** — a map whose canvas fills up can grow extra areas, each a
  whole canvas of its own; the frontend shows one at a time (`Frontend/web/src/utils/mapAreas.ts`).
  `Map.areaCount` is 1..5 (`MAX_MAP_AREAS` in `models/palette.ts`, default 1), set through the owner-only
  `PATCH /api/:mapId`; lowering it is refused while any node sits on an area it would drop
  (`hasNodesFromAreaDao`). `Node.area` (0 = main, default) is set only on `POST /api/nodes/:mapId` and
  must be below the map's `areaCount`.
- **`Node.picture`** — `{ id, kind, dot, color }` or null: which dot of a picture a node is, for nodes made by
  the frontend's "Draw a picture" (`Frontend/web/src/utils/pictures.ts` owns the pictures and draws
  their lines between the dots as the ghosts are filled in). `id` groups one picture's dots, `kind`
  is 1-20 lowercase letters (the backend doesn't keep the list), `dot` 0..63. Set only on
  `POST /api/nodes/:mapId`; rides along on the node list. The one exception is `color`, the picture's
  fill (`ZONE_PALETTE` or null), changed with `PATCH /api/nodes/:nodeId` `{ pictureColor }`, which is
  refused on a node outside a picture; the frontend sends it to every dot.
- **`Node.zoneName`** — an optional name (max 40 chars, `""` = none) for the zone a circle parent
  radiates. Set via `PATCH /api/nodes/:nodeId` (`zoneNameSchema` in `nodeAbl.ts`; an empty string
  clears it), owner-only like every node edit. A frontend shows it under the parent on the canvas and
  on the minimap. In a frontend, the circle parent at the top of a tree wears a crown and one that
  itself hangs from another node (`parentId` set) is a variant and wears a helmet. Like `title`, it is
  *not* stripped from `GET /:mapId/nodes`.
- **Hidden branches** (`Node.hiddenFromMembers`, `dao/visibilityDao.ts`, `POST /api/nodes/:nodeId/visibility`
  body `{ hidden }`) — the map's *owner* (not merely the node's creator; `NotMapOwnerError` → 403
  otherwise) can hide a branch from invited members. A node is hidden when it, or any ancestor by
  `parentId`, is flagged, or when it is a protection node guarding a hidden node, or a weapon node
  aimed at one (by `targetNodeId`, so an attack moved under another attack still follows its target). Enforced server-side for non-owners: the node list
  (`getNodesByMapDao`), the lazy text backfill, the edge list (links touching a hidden node),
  `findNodeDao` (single node → 404) and `attackNodeAbl` (→ null/404). Not filtered: the map summary
  counts, attack indicators and the selected-circle id lists. Realtime: `io.ts` puts the map's owner in
  an extra room `map:{id}:owner`, and `broadcastToMap` sends any event whose payload mentions a hidden
  node's `nodeId` to that room only (per-map queue keeps event order); a toggle broadcasts
  `nodes:visibility` (no node id in its payload, so everyone gets it) and clients reload what they may see.
- **`Map.kind`** — `problem | decision | goal | retro | idea | study` (`MAP_KINDS`), chosen when a map is created
  (`POST /api/` body `kind`, alongside `discussionMode`). Descriptive only; a frontend seeds the matching
  starter structure itself (`utils/seedMap.ts`), so the seeded text is in the user's language. The older
  server-side `template` seeds (blank / single-problem / decision-tree / pro-con / demo) still work.
- **`Map.background`** — the canvas behind the nodes: `dots | plain | lined | dark` (`MAP_BACKGROUNDS`),
  `null` = the default dot grid. Owner-only, through the same `PATCH /api/:mapId` (`map:updated` reaches
  every member). **`Map.backgroundColor`** (`ZONE_PALETTE` or null) is a soft tint on top of it, set the
  same way; the frontend mixes it into the paper colour so it stays muted. **`Map.backgroundImage`** is the owner's own
  wallpaper: `PATCH /api/:mapId { backgroundImage }` with a PNG/JPEG/WebP data URL (at most
  `MAX_BACKGROUND_IMAGE_CHARS` = 400 000 chars) stores it in the image store as an `Image` with no
  `nodeId` and keeps its address; sending the same address keeps it, `""` removes it, and the picture
  it replaced is deleted. `GET /api/images/:imageId` serves a node-less picture to every member of
  its map. The frontend veils it with the paper colour so it stays muted. **`Map.backgroundShade`**
  (-100..100, default 0) draws that picture darker (below 0) or lighter (above 0), set the same way.
- **`Map.slideOrder`** — the order the owner chose for the map's presentation slides: public nodeIds,
  first slide first (at most 5000, `MAX_SLIDE_ORDER`), set through the same owner-only `PATCH /api/:mapId`;
  `[]` (the default) is the automatic order. The backend only stores it: the frontend applies it
  (`utils/presentation.ts` `applySlideOrder`), skipping ids whose node is gone and leaving unnamed nodes at
  their automatic place.
- **`Map.slideHidden`** — the slides the owner left out of the presentation: public nodeIds (at most
  `MAX_SLIDE_ORDER`), set through the same owner-only `PATCH /api/:mapId`; `[]` (the default) shows
  every slide. The nodes stay on the map; the frontend skips them in the slideshow and its download.
- **Finishing a discussion** (`abl/finishAbl.ts`, `finishController.ts`; `Map.finishedAt`, `Map.finishAgreedBy`) —
  only the map's owner may finish (`POST /api/:mapId/finish`), and only fairly (`finishRule`): the newest
  node on the map is another member's or an imitated-opponent move (`Node.byOpponent`), or every other
  member agreed (`POST /api/:mapId/finish/agree`, body `{ agree }`, non-owners only), or nobody else is on
  the map and the owner never played the opponent, or the map is empty. Otherwise
  `FinishNotAllowedError` → 409. `GET /api/:mapId/finish` reports `{ finishedAt, agreedBy, allowed, reason,
  waitingFor }`; `POST /api/:mapId/reopen` (owner) clears both fields. Finish/agree/reopen broadcast
  `map:updated`. A finished map refuses new nodes, attacks and shields (`MapFinishedError` from
  `abl/errors.ts` → 409 `{ finished: true }`); edits and deletes are not frozen.
- **The imitated opponent** (`Node.byOpponent`, `Attack.byOpponent`) — the map's owner may play the other
  side alone: `attackNodeAbl` / `protectNodeAbl` take `byOpponent: true` in their content, honoured for the
  owner only, and stamp it on the weapon/protection node and the `Attack` record. `Attack.blocked` records
  whether a shield stopped the hit. `GET /api/:mapId/attacks` (`listMapAttacksAbl`) lists every attack on
  the map oldest first (target's public `nodeId`, weapon, damage, blocked, byOpponent, createdAt), with the
  hidden-branch rule for non-owners — what a frontend's replay uses to show health as it was.
- **Discussion history** (`models/NodeRevision.ts`, `dao/historyDao.ts`, `abl/historyAbl.ts`) — in a discussion
  (`Map.discussionMode !== false`) every change to a node's `text`, `title` or `type` (`updateNodeAbl` →
  `recordEditAbl`) and every deletion (`deleteNode`/`deleteManyNodes` → `recordDeletionsAbl`) is appended as a
  `NodeRevision` (`before`/`after` snapshots; `after: null` for a deletion). Append-only: no endpoint edits or
  removes one, and a failure to record is logged, never thrown. `GET /api/:mapId/history` lists a map's changes
  newest first (500 max, `userId` populated to `{ username }`) for any member, hidden branches left out for
  non-owners. Deleting the map takes its history along (`deleteMapDao`).
- **`Node.order`** — an optional step number (whole number 1..9999, `null` = none) for describing a
  process by labeling nodes in sequence; a frontend draws it as a small numbered badge on the node.
  Set via `POST`/`PATCH /api/nodes` (`orderSchema` in `nodeAbl.ts`; explicit `null` on PATCH clears
  it). A plain label: nothing orders, links or validates against other nodes' numbers, so two nodes
  may share one. Like `title`, it is *not* stripped from `GET /:mapId/nodes`.
- **`Node.manualZone`** — a manually-placed zone ring around exactly one node, independent of
  `circleAbl.ts`'s automatic detection above (no 2+-children requirement, and the color — positive/
  negative, `MANUAL_ZONE_COLORS` — is chosen outright rather than computed by majority vote). Plain
  `PATCH /api/nodes/:nodeId`, owner-only, same gating as `symbolOverride`; `null` removes it. If a
  node happens to have both an automatic circle *and* a manual zone at once, a frontend draws both —
  they're independent layers, not mutually exclusive.
- **`Node.cardX` / `Node.cardY`** — where the node sits while a frontend draws it as a puzzle card,
  kept apart from `x`/`y` (the icon's spot) because a card is far bigger than an icon. `null` (the
  default) means never placed as a card, and a frontend falls back to `x`/`y`. Plain
  `PATCH /api/nodes/:nodeId`, owner-only like `x`/`y`; `null` forgets it.
- **`Node.cardW` / `cardH` / `cardFont` / `cardShape`** — a card's own size in canvas units
  (`CARD_SIZE_MIN`..`CARD_SIZE_MAX`, 40..800), its text size in px (9..32) and its outline
  (`rounded | square | round`, `CARD_SHAPES`); `null` is the default (sized to its text, rounded).
  Shared like `cardX`/`cardY`, so every member sees the same cards touch or keep apart. Plain
  `PATCH /api/nodes/:nodeId`, owner-only.
- **`Node.emojiStill`** — the node's own emoji stays face up and never turns over to the type's
  symbol. Plain `PATCH`, owner-only; default `false`.
- **`Node.shape`** — `circle | square | triangle` (`NODE_SHAPES`), the node's outline on the canvas;
  `null` (the default) is the usual circle. Plain `PATCH /api/nodes/:nodeId`, owner-only. Purely visual.
- **`Node.zonePattern` / `Node.zoneColor`** — the look of the zone a circle parent radiates:
  `zonePattern` is `dots | stripes | grid | chess` (`ZONE_PATTERNS`), drawn faintly over the zone's
  fill; `zoneColor` is one of a small calm palette (`ZONE_PALETTE`: sand, sage, sky, lavender, rose,
  slate) used in place of the majority-sentiment colour. `null` (the default) keeps no pattern / the
  sentiment colour. `zoneEdge` (0..1, `null` = a soft 0.25) is how bright the zone's outline is drawn. Plain
  `PATCH /api/nodes/:nodeId`, owner-only. Purely visual, shared with every member. One person, one colour:
  a `zoneColor` another member's node on the same map already wears is refused (`ZoneColorTakenError` → 409,
  via `zoneColorTakenDao`); a frontend shows such colours as taken.
- **`src/models/Attack.ts`** (`WEAPONS`) — the weapon catalog (label, damage). Damage is snapshotted
  onto each `Attack` document at attack time, so rebalancing a weapon later doesn't rewrite history.
  No cooldown field — combat has none to track (see `attackAbl.ts` below).
- **`src/abl/attackAbl.ts`** — combat rules. `attackNodeAbl` checks map membership, then, in battle
  mode only, which node type the attack carries: the map's owner may use any of the seven types
  (an attack may also be a question — the `"unknown"` type, which a protection node may not be);
  any other member answers a *negative* target (Problem / Problematic option / Fail) with a
  positive type (Solution / Option / Success / Idea), and a *positive or unknown* target with a question
  or a Problem / Problematic option (`allowedAttackTypes`, mirrored in the frontend's
  `utils/nodeType.ts`). A disallowed type throws `AttackTypeNotAllowedError` (403, with the
  `allowed` list). There is no own-node rule, no weapon-node exclusion, no already-defeated block
  and no cooldown. `Map.discussionMode` (owner-only PATCH via `updateMapAbl`/`PATCH /api/:mapId`,
  broadcast as `map:updated`): `!== false` is battle mode; `=== false` is creating mode, where the
  attack still creates its weapon node and history entry but with 0 damage, no defeat, no protector
  check and no retaliation heal, and the type rules don't apply. In battle mode, landing a hit on a
  weapon node heals *that weapon node's own target's parent* (`Node.parentId`) by a fixed
  `RETALIATION_HEAL_AMOUNT`, via `healNodeDao` — capped at 100, and never clears `defeated` on its
  own — for whoever lands it. The attack response/broadcast (`node:attacked`) carries this as
  `healedParent` (`null` when the target wasn't a weapon node, or was one with nothing to heal)
  alongside the existing `node`/`weaponNode`. `attackNodeAbl` also checks
  `findActiveProtectorDao(node._id)` right before computing damage — if any undefeated protection
  node points at the target (`Node.isProtection` + `protectsNodeId`), the hit is blocked entirely:
  0 damage to the target, but the damage isn't erased — it's banked on the protector itself
  (`Node.blockedDamage`, via `incrementBlockedDamageDao`) instead. A shield defers a hit, it doesn't
  cancel it: deleting a protection node releases its whole running `blockedDamage` total onto
  whatever it was defending in one lump sum (`deleteNodeDao`'s own extra step, returning
  `{ node, damagedProtectedNode }` instead of just `node` — `damagedProtectedNode` is `null` unless
  that release actually happened) — "the protected node has its own damage back," per the feature's
  own ask. `deleteNode`'s controller broadcasts a `node:updated` for `damagedProtectedNode` alongside
  the usual `node:deleted`, unlike this same cascade's other, silent side effects (edge/parentId/
  weapon cleanup), specifically because a live health change is worth surfacing immediately rather
  than waiting for next reload. The attack response/broadcast (`node:attacked`) carries `blocked:
  true` and the protector's own updated document (as `protector`, its `blockedDamage` bumped) when
  blocked; the attacker's objection is still recorded as a real weapon node and in `logAttackDao`'s
  history either way. Protection nodes themselves are created by `protectNodeAbl`
  (`POST /:nodeId/protect`, `attackAbl.ts`) — same "real, typed content Node" shape as a weapon node
  (`createProtectionNodeMutationDao` mirrors `createWeaponNodeMutationDao`), but owner-of-the-target
  only (`NotNodeOwnerError`), not open like combat — a shield has a map-wide, no-cost, no-cooldown
  effect on everyone else's future attacks, so it's gated like editing the node's own text/type
  rather than left open. Creating one also immediately heals the node it defends by a fixed
  `PROTECT_CREATE_HEAL_AMOUNT` (via `healNodeDao`, capped at 100, returned/broadcast as
  `healedNode`) — on top of, not instead of, the ongoing block-and-bank-damage behavior above; adding
  a shield is both an immediate show of support and a standing defense. A frontend positions a protection node differently depending on whether the
  target currently has an active attacker (the most recent weapon node aimed at it): with one, the
  shield sits literally on that attack's own flight path, at the attacker-target midpoint (not nudged
  clear of either, unlike every other placement in `MapPage.tsx`'s `positions` memo — that midpoint
  is always within both nodes' own minimum-spacing zone, so the usual overlap-avoidance would just
  walk it back off the path), and that attack's arrows stop there instead of reaching the target; with
  none, it's placed like any other companion node. Either way it's rendered through the same `NodeCard`
  every node uses, distinguished only by its own small 🛡️ badge — no separate directional
  bow-and-emblem overlay any more, that read as redundant clutter once the node itself already sits on
  the arrow path.
- **`src/abl/packAbl.ts`** — folds one or more nodes into a chosen container node
  (`POST /:nodeId/pack`, body `{ nodeIds }`) so they stop rendering on the canvas
  (`Node.packedIntoNodeId`), reversible per member (`POST /:memberId/unpack`). A different
  relationship from a circle on purpose: eligible pack candidates are the union of the container's
  branch neighbors (`parentId` children + its own parent) *and* every node on either end of an
  `Edge` touching it — recomputed server-side on every call rather than trusting the client's picks,
  same "don't trust a stale snapshot" principle `selectCircleAbl` already applies to circle
  membership. Container-owner-only (`PackNotOwnedError`), same reasoning as protection's
  owner-gating above. The first time a container is ever packed, and only while its `Node.sizeTier`
  has never been touched (`null` — see below), `packNodesAbl` bumps it to tier 2 via the atomic
  `bumpSizeTierIfDefaultDao` (guarded by a `sizeTier: null` filter so a concurrent manual PATCH can't
  be clobbered). Deleting a container unpacks its members (`deleteNodeDao`'s cascade) rather than
  leaving them permanently hidden.
- **`Node.sizeTier`** (`1 | 2 | 3`, `models/Node.ts`) — three visual size tiers a frontend renders
  at 100%/115%/130%. `null` (not `1`) means "never touched, by anyone or anything" — that's the one
  state `packAbl.ts`'s auto-bump above will ever act on; once set, by the auto-bump or a plain
  `PATCH /api/nodes/:nodeId`, packing never silently changes it again. A frontend's "reset to 100%"
  control is expected to PATCH an explicit `1`, not `null`, so resetting doesn't quietly re-arm the
  auto-bump.
- **`scripts/promoteAdmin.ts`** — the only way to grant the `admin` role; deliberately not exposed
  as an API endpoint.

### `parentId` vs `Edge`

`Node.parentId` (the argument-tree link, separate from the `Edge` collection) is stored as an
internal Mongo `ObjectId` but arrives at both `createNodeAbl` and `updateNodeAbl` as a public
`nodeId` — both resolve it the same way `createEdgeAbl` resolves `fromNodeId`/`toNodeId` (same map,
owned by the caller) before handing it to Mongoose, and node list responses populate it back out to
`{ nodeId, text, type }` — `circleAbl.ts`'s whole feature depends on this resolution working.
Explicit `Edge` documents remain a separate, parallel graph (what the frontend canvas actually
draws as links) — a node's `parentId` and its `Edge`s don't have to agree, and usually represent
different things (branch lineage vs. an argued-for/against relationship).

## Keeping this file current

This file should stay in sync with the actual routes/abl/dao/model layout — when you add, rename,
or remove a route, ABL module, DAO, or model, update the relevant bullet above in the same change.
