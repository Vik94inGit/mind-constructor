import { useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { CANVAS_W, CANVAS_H, realmMembers, realmOutline } from "../utils/canvasLayout";
import { roundedPath } from "../utils/drawLine";
import { useI18n } from "../i18n/I18nContext";
import type { NodeGroup } from "../utils/canvasLayout";
import { nodeRefId, zoneParentId, ZONE_COLORS } from "../utils/nodeType";
import type { Sentiment } from "../utils/nodeType";
import type { EdgeDoc, LineDoc, NodeDoc, SelectedCircle } from "../types";
import { ZONE_EDGE_DEFAULT, zoneColorFor } from "../utils/zoneStyle";
import { ZonePatternDef } from "./ZonePattern";
import { subzoneOutline } from "../utils/answerSubzone";
import type { AnswerSubzone } from "../utils/answerSubzone";

interface Props {
  /** The time-lapse is playing: a zone fades in just after the node that makes it (see index.css). */
  replaying?: boolean;
  nodeGroups: NodeGroup[];
  /** A problem and its solutions (or a solution and its problems) set apart inside their zone (utils/answerSubzone.ts). */
  subzones?: AnswerSubzone[];
  /** The chosen (stabilized) circle, if any — every other zone/branch dims against it. */
  selectedCircle: SelectedCircle | null | undefined;
  /** The zones near the middle of the view (MapPage's focusedZones) — every other zone is drawn muted. null when nothing is muted. */
  focusedZones?: Set<string> | null;
  visibleNodes: NodeDoc[];
  edges: EdgeDoc[];
  posFor: (node: NodeDoc) => { x: number; y: number };
  circleRootSentimentByNode: Map<string, Sentiment>;
  linkCycles: string[][];
  /** Every node currently chosen (multi-selection, else the single selection) — edges away from them fade. */
  chosenNodeIds: Set<string> | null;
  /** The nodes a link is being confirmed for — kept ringed while the sentiment modal is open. */
  pendingLink: NodeDoc[] | null;
  /** `at` is where a zone itself was tapped (screen coordinates and event time), for the double-tap that adds a node to it. */
  onCircleClick: (rootId: string, at?: { clientX: number; clientY: number; timeStamp: number }) => void;
  /** Right-click (long-press on touch) on a zone: opens that zone's menu at that screen spot. */
  onZoneMenu?: (rootId: string, clientX: number, clientY: number) => void;
  /** Separator lines drawn on the map. */
  lines: LineDoc[];
  canDeleteLine: (line: LineDoc) => boolean;
  onLineClick: (line: LineDoc) => void;
  /** False while drawing a line: zones and grouped branches stop taking clicks, so a click on one lands on the canvas as a (refused) point instead of choosing a circle. */
  interactive: boolean;
  /** Zones (by root) holding a Success that solved a Problem or reached a goal — outlined in gold. */
  solvedZones?: Set<string>;
  /** Discussion mode: every zone's outline drawn as a battlemented wall — the kingdom's (a parentless keep) thicker and doubled. */
  walls?: boolean;
  /** The kingdom's outer border round each whole tree that has castles inside it (utils/canvasLayout.ts realmOutline). */
  realmBorders?: boolean;
  /** The simplified view: no ring drawn around a circle's parent. */
  compact?: boolean;
  /** The line being drawn right now — placed points, the pointer position, and whether the pointer is over a free spot. */
  drawing: { points: { x: number; y: number }[]; hover: { x: number; y: number } | null; hoverFree: boolean } | null;
  /** The nodes laid out as cards on the board (the cards view): nothing links them — no branch arrows, links or zones between two of them. */
  cardBoard?: Set<string>;
}

const SOLVED_GOLD = "#f5b301";
/** How long a finger rests on a zone before its menu opens. */
export const ZONE_HOLD_MS = 500;

// Everything drawn *behind* the node cards: zone polygons, manual zones and
// circle-parent rings, link figures, branch arrows, plain edges. One overlay
// SVG in canvas coordinates; pointer-events-none throughout, with only the
// zone shapes and grouped branches opting back in (they stabilize a circle).
export function CanvasBackdrop({
  replaying = false,
  nodeGroups: allGroups,
  subzones = [],
  selectedCircle,
  focusedZones = null,
  visibleNodes,
  edges,
  posFor,
  circleRootSentimentByNode,
  linkCycles,
  chosenNodeIds,
  pendingLink,
  onCircleClick,
  lines,
  canDeleteLine,
  onLineClick,
  interactive,
  drawing,
  compact = false,
  solvedZones,
  walls = false,
  realmBorders = false,
  onZoneMenu,
  cardBoard,
}: Props) {
  const { t } = useI18n();
  // The cards view draws no links: cards lie side by side to be compared, so
  // a zone made only of cards, and an arrow or link between two cards, is
  // left out.
  const onBoard = (id: string | undefined) => !!id && !!cardBoard?.has(id);
  const nodeGroups = cardBoard?.size
    ? allGroups.filter((g) => !(onBoard(g.rootId) && g.members.every((m) => onBoard(m.nodeId))))
    : allGroups;
  // A finger held still on a zone opens its menu (touch has no right-click).
  // The click that follows lifting the finger is swallowed, so the hold
  // doesn't also stabilize the zone.
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const swallowClick = useRef(false);
  function cancelHold() {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  }
  function startHold(rootId: string, e: ReactPointerEvent) {
    cancelHold();
    if (e.pointerType === "mouse" || !onZoneMenu) return;
    const { clientX, clientY } = e;
    hold.current = {
      x: clientX,
      y: clientY,
      timer: setTimeout(() => {
        hold.current = null;
        swallowClick.current = true;
        onZoneMenu!(rootId, clientX, clientY);
      }, ZONE_HOLD_MS),
    };
  }
  function moveHold(e: ReactPointerEvent) {
    if (hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 8) cancelHold();
  }
  // A zone's corners where its nodes are drawn right now — so a node being
  // dragged pulls its own corner along live, and nothing else moves.
  const byId = new Map(visibleNodes.map((n) => [n.nodeId, n]));
  const cornersOf = (g: NodeGroup) =>
    g.outlineIds?.length === g.outline.length
      ? g.outlineIds.map((id, i) => {
          const n = byId.get(id);
          return n ? posFor(n) : g.outline[i];
        })
      : g.outline;
  const pointsOf = (g: NodeGroup) =>
    cornersOf(g)
      .map((p) => `${p.x},${p.y}`)
      .join(" ");
  return (
    <svg
      data-replay={replaying || undefined}
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
    >
      {/*
        Zones: the outline polygon traced through every member of a group (root + its 2+
        direct parentId-children — see nodeGroups) — a triangle at the 3-member minimum,
        growing to a quad/pentagon/hexagon/… as the group grows, colored by the group's
        own majority sentiment (positive-majority halo-gold, negative-majority horns-red,
        a tied/all-"unknown" group neutral gray — see circleSentiment's own doc comment).
        Deepest layer on the canvas, under even the link figures below — every member
        stays a real, individually clickable node; this is purely a backdrop. Shape
        actually reflects the tree's own spread now instead of one fixed bounding circle
        either overlapping unrelated nodes or leaving a lot of empty space, and it visibly
        deforms live as members get dragged around — nodeGroups recomputes `outline` from
        current positions (including mid-drag) on every render, nothing here is a
        snapshot. Same "click to stabilize" control the old plain-circle backdrop had.
      */}
      {/*
        The kingdom's border: round a whole tree — its parentless zone parent
        and every castle below — once the tree reaches past the kingdom's own
        zone, so nobody has to draw the realm's wall by hand. Deepest layer,
        follows the nodes live like the zones do. In discussion mode it is a
        stone wall; otherwise a quiet line.
      */}
      {realmBorders &&
        nodeGroups.map((g) => {
          const root = visibleNodes.find((n) => n.nodeId === g.rootId);
          if (!root || nodeRefId(root.parentId)) return null;
          const members = realmMembers(g.rootId, visibleNodes);
          if (members.length <= g.members.length) return null;
          const outline = realmOutline(members.map(posFor));
          if (outline.length < 3) return null;
          const d = `M${outline.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(" L")} Z`;
          return (
            <g key={`realm-${g.rootId}`} data-testid="realm-border" data-reveal-zone={g.rootId} opacity={walls ? 0.5 : 0.3}>
              {walls && <path d={d} fill="none" stroke="var(--color-ink-soft)" strokeWidth={12} strokeOpacity={0.2} strokeLinejoin="round" />}
              <path
                d={d}
                fill="none"
                stroke="var(--color-ink-soft)"
                strokeWidth={walls ? 6 : 3}
                strokeDasharray={walls ? "14 8" : undefined}
                strokeLinejoin="round"
              />
            </g>
          );
        })}
      {nodeGroups.map((g) => {
        // A zone's own look lives on its parent (Node.zoneColor/zonePattern).
        const root = visibleNodes.find((n) => n.nodeId === g.rootId);
        const color = zoneColorFor(root, g.sentiment);
        // Same "chosen one stays fuller-opacity, every other zone
        // dims" spotlight the branch-arrow lines below (and the
        // minimap's own zones) use — one shared signal for which
        // group, if any, is currently stabilized.
        const isStabilized = selectedCircle?.rootId === g.rootId;
        const dimmed = selectedCircle ? !isStabilized : !!focusedZones && !focusedZones.has(g.rootId);
        const zonePoints = pointsOf(g);
        const patternId = root?.zonePattern ? `zone-pattern-${g.rootId}` : null;
        return (
          <g key={`zone-${g.rootId}`}>
            <polygon
              points={zonePoints}
              // Tagged for the map's entrance (see applyEntranceFrame): the
              // whole zone appears in its own turn, with its parent node,
              // and its members fill it in after.
              data-reveal-zone={g.rootId}
              fill={color}
              fillOpacity={dimmed ? 0.06 : 0.14}
              stroke={color}
              // The parent's own edge brightness (Node.zoneEdge), halved when dimmed.
              strokeOpacity={(root?.zoneEdge ?? ZONE_EDGE_DEFAULT) * (dimmed ? 0.5 : 1)}
              strokeWidth={1.5}
              // The whole overlay SVG is pointer-events-none (so its
              // decorative shapes never steal a drag/click from a
              // NodeCard div sitting underneath) — a zone is one of
              // the few things in it that's actually meant to be
              // clicked, so it has to explicitly opt back in.
              style={interactive ? { cursor: "pointer", pointerEvents: "auto", WebkitTouchCallout: "none" } : undefined}
              onClick={(e) => {
                e.stopPropagation();
                if (swallowClick.current) {
                  swallowClick.current = false;
                  return;
                }
                onCircleClick(g.rootId, { clientX: e.clientX, clientY: e.clientY, timeStamp: e.timeStamp });
              }}
              // The zone's own menu (view, layout, look): right-click, or hold
              // a finger on it. Android also fires contextmenu for a hold —
              // both just open the same menu at the same spot.
              onContextMenu={(e) => {
                if (!onZoneMenu) return;
                e.preventDefault();
                e.stopPropagation();
                cancelHold();
                onZoneMenu!(g.rootId, e.clientX, e.clientY);
              }}
              onPointerDown={(e) => {
                swallowClick.current = false;
                startHold(g.rootId, e);
              }}
              onPointerMove={moveHold}
              onPointerUp={cancelHold}
              onPointerCancel={cancelHold}
              onPointerLeave={cancelHold}
            >
              <title>
                {isStabilized
                  ? t.ui.canvas.stabilized
                  : t.ui.canvas.stabilizeZone}
              </title>
            </polygon>
            {root?.zonePattern && patternId && (
              <>
                <defs>
                  <ZonePatternDef id={patternId} pattern={root.zonePattern} color={color} />
                </defs>
                <polygon
                  points={zonePoints}
                  data-reveal-zone={g.rootId}
                  fill={`url(#${patternId})`}
                  opacity={dimmed ? 0.4 : 1}
                />
              </>
            )}
          </g>
        );
      })}
      {/*
        Subzones: a Problem with the Solutions and Options that answer it (a
        Solution with the Problems it runs into) get an area of their own,
        in the answering side's color, a rounded line clear round
        every member, so the answers stand out among everything else hanging
        from the parent. A problem with its one solution gets one too. The
        zones lead: a subzone is only a soft tone of its side's color with a
        faint solid edge, no dashes, so many of them side by side stay calm.
        Drawn only, never clicked: a tap still lands on the zone below.
      */}
      {subzones
        .filter((z) => !(cardBoard?.size && z.memberIds.every((id) => onBoard(id))))
        .map((z) => {
          const color = ZONE_COLORS[z.kind === "solutions" ? "positive" : "negative"];
          const dimmed = selectedCircle ? selectedCircle.rootId !== z.rootId : !!focusedZones && !focusedZones.has(z.rootId);
          const live = z.memberIds.map((id) => byId.get(id)).filter((n): n is NodeDoc => !!n);
          const outline = live.length === z.memberIds.length ? subzoneOutline(live.map(posFor)) : z.outline;
          if (outline.length < 3) return null;
          const d = `M${outline.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(" L")} Z`;
          return (
            <path
              key={`subzone-${z.rootId}`}
              data-testid="answer-subzone"
              data-subzone-kind={z.kind}
              d={d}
              data-reveal-zone={z.rootId}
              fill={color}
              fillOpacity={dimmed ? 0.03 : 0.08}
              stroke={color}
              strokeOpacity={dimmed ? 0.1 : 0.25}
              strokeWidth={1}
              strokeLinejoin="round"
            />
          );
        })}
      {/*
        Solved zones: a zone holding a Success that solved a Problem or reached
        a goal gets a glowing gold line all the way round, over the zones'
        own fills, so the area where it worked out stands out at a glance.
      */}
      {nodeGroups
        .filter((g) => solvedZones?.has(g.rootId))
        .map((g) => {
          const zonePoints = pointsOf(g);
          return (
            <polygon
              key={`solved-${g.rootId}`}
              points={zonePoints}
              data-reveal-zone={g.rootId}
              fill="none"
              stroke={SOLVED_GOLD}
              strokeWidth={2.5}
              strokeOpacity={0.7}
              strokeLinejoin="round"
              style={{ filter: `drop-shadow(0 0 3px ${SOLVED_GOLD})` }}
            />
          );
        })}
      {/*
        Walls (discussion mode): each zone is a castle and its outline the
        castle wall — a thick dashed line reads as battlements. A zone whose
        parent hangs from nothing is the kingdom, so its border is heavier and
        doubled. See utils/siege.ts.
      */}
      {walls &&
        nodeGroups.map((g) => {
          const root = visibleNodes.find((n) => n.nodeId === g.rootId);
          const kingdom = !nodeRefId(root?.parentId);
          const color = zoneColorFor(root, g.sentiment);
          const dimmed = selectedCircle ? selectedCircle.rootId !== g.rootId : !!focusedZones && !focusedZones.has(g.rootId);
          const zonePoints = pointsOf(g);
          return (
            <g key={`wall-${g.rootId}`} data-testid={kingdom ? "kingdom-wall" : "castle-wall"} opacity={dimmed ? 0.25 : 0.55}>
              {kingdom && (
                <polygon
                  points={zonePoints}
                  data-reveal-zone={g.rootId}
                  fill="none"
                  stroke={color}
                  strokeWidth={14}
                  strokeOpacity={0.2}
                  strokeLinejoin="round"
                />
              )}
              <polygon
                points={zonePoints}
                data-reveal-zone={g.rootId}
                fill="none"
                stroke={color}
                strokeWidth={kingdom ? 8 : 6}
                strokeDasharray={kingdom ? "12 7" : "9 6"}
                strokeLinejoin="miter"
              />
            </g>
          );
        })}
      {/*
        Manual zones: a single node's own owner-chosen zone ring (node.manualZone —
        see NodePanel's Info tab), independent of the automatic parentId-group zones
        above — no 2+-children requirement, color picked outright rather than voted.
        Fixed-radius circle (there's no multi-member outline to trace, unlike the
        polygon zones) around just that one node's own position. Drawn alongside an
        automatic zone if a node happens to be in both at once — these are separate
        layers, not mutually exclusive.
      */}
      {visibleNodes
        .filter((n) => n.manualZone)
        .map((n) => {
          const p = posFor(n);
          const color = n.manualZone === "positive" ? ZONE_COLORS.positive : ZONE_COLORS.negative;
          return (
            <circle
              key={`manual-zone-${n.nodeId}`}
              cx={p.x}
              cy={p.y}
              data-reveal-at={n.nodeId}
              r={55}
              fill={color}
              fillOpacity={0.14}
              stroke={color}
              strokeOpacity={0.5}
              strokeWidth={2.5}
            />
          );
        })}
      {/*
        Circle-parent ring: a small automatic version of the manual zone circle just
        above, drawn around every circle root/parent (circleRootSentimentByNode — same
        nodes NodeCard's own crown badge marks), colored the same way its zone backdrop
        already is (majority pos/neg/neutral vote). Same fixed-radius-circle shape as a
        manual zone, just tighter (close around the node itself, not a wide zone) and
        never owner-chosen — this one exists for every circle root automatically,
        alongside the crown badge rather than instead of it.
      */}
      {!compact &&
        visibleNodes
        .filter((n) => circleRootSentimentByNode.has(n.nodeId) && !onBoard(n.nodeId))
        .map((n) => {
          const p = posFor(n);
          const color = zoneColorFor(n, circleRootSentimentByNode.get(n.nodeId)!);
          return (
            <circle
              key={`circle-parent-ring-${n.nodeId}`}
              cx={p.x}
              cy={p.y}
              data-reveal-at={n.nodeId}
              r={34}
              fill={color}
              fillOpacity={0.16}
              stroke={color}
              strokeOpacity={0.6}
              strokeWidth={2}
            />
          );
        })}
      {/*
        Figures: any closed loop in the Link graph — colored fill as a backdrop, under
        everything else. A plain two-node link is a line and can never close, so it never
        shows up here; this is what "except line" means in practice, not a special case.
      */}
      {linkCycles.map((cycle) => {
        // visibleNodes, not nodes — a member folded into a pack
        // drops out of the shape entirely (same as the plain Edge
        // lines below), rather than a figure still tracing a vertex
        // at a node nobody can see any more.
        const members = cycle
          .map((id) => visibleNodes.find((n) => n.nodeId === id))
          .filter((n): n is NodeDoc => !!n);
        const pts = members.map((n) => posFor(n));
        if (pts.length < 3) return null;
        const figurePoints = pts.map((p) => `${p.x},${p.y}`).join(" ");
        return (
          <polygon
            key={`figure-${cycle.slice().sort().join("-")}`}
            points={figurePoints}
            data-reveal-points={members.map((n) => n.nodeId).join(" ")}
            fill="var(--accent)"
            fillOpacity={0.1}
            stroke="var(--accent)"
            strokeOpacity={0.4}
            strokeWidth={1.5}
          />
        );
      })}
      {/*
        Branch arrows: tree lineage (node.parentId), set when a node is created via
        the quick-add ghosts off an existing node — drawn over the zone polygon above, so
        the direction/depth of who-branched-off-whom stays visible inside its own zone. A
        branch that's part of a "circle" (its parent has 2+ such children — see
        nodeGroups) is colored by the group's own majority sentiment (positive-majority
        halo-gold, negative-majority horns-red, neutral gray on a tie), same as the zone
        it's inside, and doubles
        as that circle's stabilize/release control too — one more place to click it,
        alongside the zone shape itself. A lone branch (its parent has just this one
        child, no group at all — nothing for a zone to enclose) keeps the plain,
        unclickable accent dash.
      */}
      {visibleNodes.map((node) => {
        // An attack node hangs from its target, but the bow-and-arrows mark
        // already says what it points at — no branch line as well, unless it
        // was moved into another attack's zone.
        const parentId = zoneParentId(node);
        if (!parentId) return null;
        if (onBoard(parentId) && onBoard(node.nodeId)) return null;
        const parentNode = visibleNodes.find((n) => n.nodeId === parentId);
        if (!parentNode) return null;
        const b = posFor(node);
        const a = posFor(parentNode);
        const group = nodeGroups.find((g) => g.rootId === parentId);
        const color = group ? zoneColorFor(parentNode, group.sentiment) : "var(--accent)";
        // Same "chosen one stays full-opacity, every other circle
        // dims" spotlight the old backdrop drew — see its own
        // removed comment for why. Ungrouped branches never dim for
        // *that* reason; they were never part of the spotlight to
        // begin with. A 2+-node group selection dims independently
        // of all that — any branch with neither end selected fades,
        // grouped or not, so the selection's own neighborhood reads
        // clearly against everything else (see NodeCard's matching
        // `muted` computation and the plain-Edge dimming just below).
        const isStabilized = !!group && selectedCircle?.rootId === group.rootId;
        const circleDimmed =
          !!group && (selectedCircle ? !isStabilized : !!focusedZones && !focusedZones.has(group.rootId));
        const chosenDimmed =
          !!chosenNodeIds && !chosenNodeIds.has(parentId) && !chosenNodeIds.has(node.nodeId);
        const dimmed = circleDimmed || chosenDimmed;
        // The flip side of chosenDimmed — this branch touches the
        // chosen node itself, not just "isn't dimmed" (which also
        // covers the plain default state, nothing chosen at all).
        // Boosted brighter than the normal baseline, not just left
        // alone, so the chosen node's own connections actually pop
        // against the dimmed rest instead of only avoiding the fade.
        const chosenHighlighted =
          !!chosenNodeIds && (chosenNodeIds.has(parentId) || chosenNodeIds.has(node.nodeId));
        return (
          <line
            key={`branch-${node.nodeId}`}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            // At rest a branch is a quiet gray hairline, so the nodes and their
            // text hold the eye; it takes its zone's colour only once one of
            // its ends is chosen.
            stroke={chosenHighlighted ? color : "var(--ink-soft)"}
            strokeOpacity={dimmed ? 0.1 : chosenHighlighted ? (group ? 0.95 : 0.6) : group ? 0.32 : 0.22}
            strokeWidth={chosenHighlighted ? 1.75 : 1.25}
            strokeDasharray={group ? undefined : "5 4"}
            markerEnd="url(#branch-arrow)"
            // The whole overlay SVG is pointer-events-none (so its
            // decorative edges/arrows never steal a drag/click from
            // a NodeCard div sitting underneath) — a grouped branch
            // is the one case here that's actually meant to be
            // clicked (see handleCircleBackdropClick, same handler
            // the old backdrop circle used), so it has to explicitly
            // opt back in; an ungrouped one stays inert.
            data-reveal-line={`${parentId} ${node.nodeId}`}
            style={group && interactive ? { cursor: "pointer", pointerEvents: "auto" } : undefined}
            onClick={
              group
                ? (e) => {
                    e.stopPropagation();
                    onCircleClick(group.rootId);
                  }
                : undefined
            }
          >
            {group && (
              <title>
                {isStabilized
                  ? t.ui.canvas.stabilized
                  : t.ui.canvas.stabilizeCircle}
              </title>
            )}
          </line>
        );
      })}
      {/* Plain lines, no arrowhead — Edges are an undirected "these
          two are linked, and here's how they feel about each
          other" relationship (the sentiment color is the actual
          payload), not a directed one the way a branch arrow or a
          weapon's bow is, so an arrowhead here was implying a
          direction this doesn't actually have. */}
      {edges.map((edge) => {
        // fromNodeId/toNodeId come back null (not a string, not a
        // populated ref) when the node they pointed at was deleted
        // out from under the edge — skip rendering rather than
        // crash on `.nodeId` of null.
        const fromId = nodeRefId(edge.fromNodeId);
        const toId = nodeRefId(edge.toNodeId);
        if (!fromId || !toId) return null;
        if (onBoard(fromId) && onBoard(toId)) return null;
        // visibleNodes, not nodes — a packed-away endpoint hides
        // this edge along with it (same relationship as a branch
        // arrow into a packed node, which already goes through
        // visibleNodes below); unpacking either end brings the edge
        // right back since this re-resolves on every render.
        const fromNode = visibleNodes.find((n) => n.nodeId === fromId);
        const toNode = visibleNodes.find((n) => n.nodeId === toId);
        if (!fromNode || !toNode) return null;
        const a = posFor(fromNode);
        const b = posFor(toNode);
        const color =
          edge.sentiment === "negative"
            ? "var(--danger)"
            : edge.sentiment === "positive"
              ? "var(--success)"
              : "var(--ink-soft)";
        // Same chosen-node dimming the branch arrows above apply —
        // an edge with neither end chosen (selected or
        // multi-selected) fades, so the selected node's own
        // connections read clearly against the rest.
        const dimmed = !!chosenNodeIds && !chosenNodeIds.has(fromId) && !chosenNodeIds.has(toId);
        // The flip side of `dimmed` — this edge touches the chosen
        // node itself. Boosted brighter than the plain default
        // (0.55, used when nothing at all is chosen), not just left
        // there, so the chosen node's own edges actually pop against
        // the dimmed rest instead of only avoiding the fade.
        const highlighted = !!chosenNodeIds && (chosenNodeIds.has(fromId) || chosenNodeIds.has(toId));
        // Full opacity against var(--danger)/var(--success)'s own
        // already-saturated colors read as glaring, especially with
        // several edges overlapping near a busy node — toned down
        // to 0.55 normally (dimmed keeps roughly the same ratio to
        // it, not just to the old 1); highlighted goes brighter
        // still, close to full.
        return (
          <line
            key={edge.edgeId}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            data-reveal-line={`${fromId} ${toId}`}
            // Neutral gray at rest, like the branches; the sentiment colour
            // shows once one of its ends is chosen.
            stroke={highlighted ? color : "var(--ink-soft)"}
            strokeWidth={highlighted ? 2 : 1.5}
            strokeOpacity={dimmed ? 0.06 : highlighted ? 0.9 : 0.3}
          />
        );
      })}
      {/* Separator lines: plain strokes drawn to split groups of nodes. The
          wide transparent stroke on top is the click target for deleting one
          (only for whoever drew it, or the map's owner — and not while
          drawing). */}
      {lines.map((line) => {
        // Corners rounded a little (see roundedPath) once a line is finished.
        const d = roundedPath(line.points);
        const deletable = interactive && canDeleteLine(line);
        return (
          <g key={line.lineId}>
            <path
              d={d}
              fill="none"
              stroke="var(--ink)"
              strokeOpacity={0.55}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {deletable && (
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={18}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ cursor: "pointer", pointerEvents: "stroke" }}
                onClick={(e) => {
                  e.stopPropagation();
                  onLineClick(line);
                }}
              >
                <title>{t.ui.lines.deleteTitle}</title>
              </path>
            )}
          </g>
        );
      })}
      {/* The line in progress: dashed, with a marker on each placed point and a
          ring under the pointer — green over a free spot, red over one a node
          or zone occupies. */}
      {drawing && (
        <g>
          {drawing.points.length > 0 && (
            <polyline
              points={[...drawing.points, ...(drawing.hover && drawing.hoverFree ? [drawing.hover] : [])]
                .map((p) => `${p.x},${p.y}`)
                .join(" ")}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={3}
              strokeDasharray="8 6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {drawing.points.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={i === 0 ? 6 : 5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
          ))}
          {drawing.hover && (
            <circle
              cx={drawing.hover.x}
              cy={drawing.hover.y}
              r={9}
              fill={drawing.hoverFree ? "var(--success)" : "var(--danger)"}
              fillOpacity={0.25}
              stroke={drawing.hoverFree ? "var(--success)" : "var(--danger)"}
              strokeWidth={2}
            />
          )}
        </g>
      )}
      {/* The chosen set stays lit while the sentiment modal is open. */}
      {pendingLink?.map((n) => {
        const p = posFor(n);
        return (
          <circle
            key={`pending-${n.nodeId}`}
            cx={p.x}
            cy={p.y}
            data-reveal-at={n.nodeId}
            r={18}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={3}
          />
        );
      })}
      <defs>
        {/* fill="context-stroke": picks up whichever line is
            actually using this marker's own `stroke` (plain accent
            for an ungrouped branch, the group's gold/red sentiment
            color for a grouped one — see the branch-arrows map
            above) instead of one fixed color for every branch. */}
        <marker id="branch-arrow" markerWidth="4.5" markerHeight="4.5" refX="4" refY="2.25" orient="auto">
          <path d="M0,0 L4.5,2.25 L0,4.5 Z" fill="context-stroke" opacity="0.75" />
        </marker>
      </defs>
    </svg>
  );
}
