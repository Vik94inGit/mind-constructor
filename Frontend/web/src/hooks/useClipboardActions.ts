import type { Dispatch, SetStateAction } from "react";
import * as nodesApi from "../api/nodes";
import * as edgesApi from "../api/edges";
import { ApiRequestError } from "../api/client";
import { buildNodeClipboard, pastedExtras, readNodeClipboard, writeNodeClipboard } from "../utils/nodeClipboard";
import { pictureDataUrl } from "../utils/images";
import { buildTreeExport, exportWords, stepRank, typeLabel } from "../utils/textExport";
import { ancestorChain, formatChain, readableText, writeClipboardText, zoneRootFor } from "../utils/copyScopes";
import { treeFrom } from "../utils/mapGraph";
import { nodeRefId } from "../utils/nodeType";
import type { CopyScope } from "../utils/copyScopes";
import type { NodeClipboard } from "../utils/nodeClipboard";
import type { NoticeAction } from "./useNotice";
import { avoidOverlap, nodeObstacles, pickNonOverlappingPosition } from "../utils/canvasLayout";
import { subzoneBranch } from "../utils/answerSubzone";
import type { AnswerSubzone } from "../utils/answerSubzone";
import type { NodeGroup, Obstacle, ViewportBounds } from "../utils/canvasLayout";
import type { Translation } from "../i18n/translations";
import type { EdgeDoc, NodeDoc } from "../types";
import { feature } from "../utils/usage";

type Pt = { x: number; y: number };

interface Params {
  mapId: string | undefined;
  nodes: NodeDoc[];
  edges: EdgeDoc[];
  visibleNodes: NodeDoc[];
  positions: Map<string, Pt>;
  nodeGroups: NodeGroup[];
  /** Each zone's problem-and-solutions subzone (utils/answerSubzone.ts), for "Extract text"'s filter. */
  subzones?: AnswerSubzone[];
  multiSelectIds: Set<string>;
  selectedId: string | null;
  ensureNodeText: (ids: string[]) => Promise<Record<string, string>>;
  upsertNode: (node: NodeDoc) => void;
  upsertEdge: (edge: EdgeDoc) => void;
  setActionError: (message: string | null) => void;
  showNotice: (message: string, action?: NoticeAction) => void;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setMultiSelectIds: Dispatch<SetStateAction<Set<string>>>;
  setCelebrateIds: Dispatch<SetStateAction<Set<string>>>;
  setShowExportText: Dispatch<SetStateAction<boolean>>;
  setExtractClusterRootId: Dispatch<SetStateAction<string | null>>;
  obstaclePoints: (exclude?: Set<string>) => Pt[];
  bigNodeObstacles: (excludeRootIds?: Set<string>) => Obstacle[];
  viewportBounds: () => ViewportBounds;
  refreshInsights: (mapId: string) => void;
  /** Cut only: which nodes the viewer may remove (the rest are copied and stay). */
  isOwnNode?: (node: NodeDoc) => boolean;
  /** Cut only: removes these nodes into the map's Deleted list (useDeletedNodes) and returns what went. */
  removeNodes?: (ids: string[]) => Promise<string[]>;
  /** Cut only: the notice's Undo, the same step Ctrl+Z takes back. */
  undoLast?: () => void;
  t: Translation;
}

// Fixed offset (not random/growing) so a repeated copy-paste-paste-paste on
// the *same* map fans pasted copies out along one consistent diagonal
// instead of clustering — avoidOverlap (used when actually placing each
// one, in pasteClipboard below) still nudges clear of whatever's already
// there regardless.
const PASTE_OFFSET = 40;

// Ctrl/Cmd+C / Ctrl/Cmd+V, the selection menu's Copy, the "+" menu's Copy
// whole map / Paste, the canvas menu's Paste here, and both "Export text"
// flows — see utils/nodeClipboard.ts for what a copy holds and why it
// survives a reload and is shared between tabs.
export function useClipboardActions({
  mapId,
  nodes,
  edges,
  visibleNodes,
  positions,
  nodeGroups,
  subzones = [],
  multiSelectIds,
  selectedId,
  ensureNodeText,
  upsertNode,
  upsertEdge,
  setActionError,
  showNotice,
  setSelectedId,
  setMultiSelectIds,
  setCelebrateIds,
  setShowExportText,
  setExtractClusterRootId,
  obstaclePoints,
  bigNodeObstacles,
  viewportBounds,
  refreshInsights,
  isOwnNode = () => true,
  removeNodes,
  undoLast,
  t,
}: Params) {
  // What a copy (or a cut) of `pickIds` holds; null when none of them can be copied.
  async function snapshot(pickIds: string[] | null, includePacked = false): Promise<NodeClipboard | null> {
    if (!mapId) return null;
    // Awaited, not read straight off `n.text` — a marquee/long-press pick
    // never necessarily opened any of these nodes first, so their real text
    // may not have loaded yet (see ensureNodeText's own doc comment on why
    // its *return value*, not a re-read of `nodes`, is what's safe to use
    // right after awaiting it).
    const wanted = (pickIds ?? visibleNodes.map((n) => n.nodeId)).filter((id) => {
      const n = nodes.find((x) => x.nodeId === id);
      return !!n && !n.isWeapon && !n.isProtection;
    });
    // The map's node list carries no pictures, so each copied node is fetched
    // whole for its own; one that can't be read is copied without them.
    const [textById, full] = await Promise.all([
      ensureNodeText(wanted),
      Promise.all(wanted.map((id) => nodesApi.getNode(id).catch(() => null))),
    ]);
    const imagesById: Record<string, string[]> = {};
    for (const n of full) if (n?.images?.length) imagesById[n.nodeId] = n.images;
    return buildNodeClipboard(mapId, nodes, pickIds, textById, edges, imagesById, { includePacked });
  }

  // `pickIds` null = every node on the map.
  async function copyNodes(pickIds: string[] | null) {
    feature("copy_paste");
    if (!mapId) return;
    const clipboard = await snapshot(pickIds);
    if (!clipboard) {
      showNotice(t.ui.clipboard.nothingToCopy);
      return;
    }
    if (!writeNodeClipboard(clipboard)) {
      setActionError(t.ui.clipboard.storeFailed);
      return;
    }
    showNotice(t.ui.clipboard.copied(clipboard.nodes.length));
  }

  // Copies the chosen node(s) (multiSelectIds if any are picked, else the
  // single selectedId) with their text, look, layout, branch parents and the
  // connections among them — but not health, attacks or packing, and
  // nothing pointing at a node that wasn't copied.
  async function copySelection() {
    const ids = multiSelectIds.size > 0 ? Array.from(multiSelectIds) : selectedId ? [selectedId] : [];
    if (ids.length === 0) return;
    await copyNodes(ids);
  }

  async function copyWholeMap() {
    await copyNodes(null);
  }

  // Cut (docs/gestures/cut-nodes.md): a copy, then the viewer's own nodes of
  // it removed into the Deleted list, without asking since nothing is lost.
  // Other members' nodes are copied and stay, as Delete leaves them.
  async function cutNodes(ids: string[]) {
    feature("copy_paste");
    if (!mapId || !removeNodes || ids.length === 0) return;
    const clipboard = await snapshot(ids, true);
    if (!clipboard) {
      showNotice(t.ui.clipboard.nothingToCopy);
      return;
    }
    const own = clipboard.nodes
      .map((c) => nodes.find((n) => n.nodeId === c.id))
      .filter((n): n is NodeDoc => !!n && isOwnNode(n))
      .map((n) => n.nodeId);
    // Put back in place on a paste only when every original really goes.
    if (!writeNodeClipboard({ ...clipboard, cut: own.length === clipboard.nodes.length })) {
      setActionError(t.ui.clipboard.storeFailed);
      return;
    }
    if (own.length === 0) {
      showNotice(t.ui.clipboard.copied(clipboard.nodes.length));
      return;
    }
    setActionError(null);
    try {
      const gone = await removeNodes(own);
      setSelectedId(null);
      setMultiSelectIds(new Set());
      showNotice(
        t.ui.clipboard.cutDone(clipboard.nodes.length),
        undoLast && gone.length > 0 ? { label: t.ui.templates.undo, run: undoLast } : undefined,
      );
    } catch (err) {
      setActionError(err instanceof ApiRequestError ? err.message : t.ui.errors.deleteSelected);
    }
  }

  // A node with its whole branch, every level below it — what a node's menu cuts.
  function branchIds(rootId: string): string[] {
    return treeFrom(
      rootId,
      nodes.filter((n) => !n.isWeapon && !n.isProtection),
      (n) => nodeRefId(n.parentId),
    ).map((n) => n.nodeId);
  }

  async function cutBranch(rootId: string) {
    await cutNodes(branchIds(rootId));
  }

  // Ctrl/Cmd+X: the picked nodes, else the open node with its branch.
  async function cutSelection() {
    if (multiSelectIds.size > 0) await cutNodes(Array.from(multiSelectIds));
    else if (selectedId) await cutBranch(selectedId);
  }

  // SelectionMenu's "Copy as text" — unlike copySelection above (which feeds
  // Ctrl/Cmd+V's in-app duplicate-paste), this writes plain text straight to
  // the OS clipboard for pasting into a doc/chat/wherever, same
  // navigator.clipboard.writeText pattern ExportTextModal/NodePanel already
  // use for their own Copy buttons. Ordered top-to-bottom/left-to-right (not
  // selection order) so the text reads in the same spatial order as the
  // canvas, same tie-break buildTreeExport uses.
  // `only`: copy these nodes instead of the selection (a zone's menu).
  async function copySelectionAsText(only?: string[]) {
    const ids = only ?? (multiSelectIds.size > 0 ? Array.from(multiSelectIds) : selectedId ? [selectedId] : []);
    if (ids.length === 0) return;
    const picked = ids
      .map((id) => nodes.find((n) => n.nodeId === id))
      .filter((n): n is NodeDoc => !!n && !n.isWeapon && !n.isProtection)
      .sort((a, b) => {
        const pa = positions.get(a.nodeId) ?? { x: a.x ?? 0, y: a.y ?? 0 };
        const pb = positions.get(b.nodeId) ?? { x: b.x ?? 0, y: b.y ?? 0 };
        return stepRank(a) - stepRank(b) || pa.y - pb.y || pa.x - pb.x;
      });
    if (picked.length === 0) return;
    // See copySelection's own comment above — same reason this reads the
    // returned map instead of `n.text` directly.
    const textById = await ensureNodeText(picked.map((n) => n.nodeId));
    const words = exportWords(t);
    const text = picked.map((n) => `${typeLabel(n, words)}${textById[n.nodeId] ?? n.text}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setActionError(t.ui.errors.clipboard);
    }
  }

  // The "+" AddMenu's whole-map "Export text" — the only place this now
  // lives (NodePanel's own copy of this same button is gone; a parent node
  // gets the cluster-scoped extractClusterText below instead). Backfills
  // every visible, real node's text before opening the modal — buildTreeExport
  // needs all of it at once, unlike the other export/copy actions above,
  // which only ever need a chosen few nodes' worth.
  async function openExportText() {
    const ids = visibleNodes.filter((n) => !n.isWeapon && !n.isProtection).map((n) => n.nodeId);
    if (ids.length > 0) await ensureNodeText(ids);
    setShowExportText(true);
  }

  // NodePanel's own "Extract text" for a circle's parent node — scoped to
  // just that node's own cluster (itself + its direct children) plus, for
  // any child that's itself the root of a further cluster, that cluster too
  // — recursively, so a whole chain of nested clusters headed by this
  // node's own descendants comes along, but nothing outside this node's own
  // branch does. Same buildTreeExport-shaped output as the whole-map export
  // (see textExport.ts), just walked from one starting node instead of
  // every root on the map.
  function collectClusterSubtree(rootId: string): NodeDoc[] {
    const collected = new Map<string, NodeDoc>();
    const queue = [rootId];
    while (queue.length > 0) {
      const id = queue.shift()!;
      const group = nodeGroups.find((g) => g.rootId === id);
      if (!group) continue;
      for (const member of group.members) {
        if (collected.has(member.nodeId)) continue;
        collected.set(member.nodeId, member);
        // A member that's itself a cluster's own root gets that cluster
        // pulled in too — nodeGroups.find above will pick it up on a later
        // pass through the queue.
        queue.push(member.nodeId);
      }
    }
    return Array.from(collected.values());
  }

  // The zone's subzone — the problem and its solutions, or the solution and
  // its problems — for "Extract text"'s filter. Empty when it has none.
  function collectSubzone(rootId: string): NodeDoc[] {
    const zone = subzones.find((z) => z.rootId === rootId);
    if (!zone) return [];
    // The answers' whole branches, not just the drawn members (subzoneBranch).
    return subzoneBranch(zone, visibleNodes);
  }

  // "Extract text…": the node's whole branch, every level below it (the
  // modal lets the reader keep fewer levels, utils/textExport.ts limitDepth).
  function collectBranch(rootId: string): NodeDoc[] {
    return treeFrom(
      rootId,
      visibleNodes.filter((n) => !n.isWeapon && !n.isProtection),
      (n) => nodeRefId(n.parentId),
    );
  }

  async function extractClusterText(rootId: string) {
    const subtree = collectBranch(rootId);
    if (subtree.length < 2) return;
    const ids = new Set([...subtree, ...collectSubzone(rootId)].map((n) => n.nodeId));
    await ensureNodeText([...ids]);
    setExtractClusterRootId(rootId);
  }

  // The node panel's Copy menu: the node itself, its zone (the one it heads,
  // else the one it sits in) or the tree above it, as plain text with
  // formulas readable. The text is put together while the clipboard waits
  // (writeClipboardText), so a node whose text hasn't loaded yet still copies
  // in the same tap. Resolves false when there was nothing to copy or the
  // browser refused.
  function copyScopeText(nodeId: string, scope: CopyScope): Promise<string> | null {
    const real = (n: NodeDoc) => !n.isWeapon && !n.isProtection;
    if (scope === "node") {
      const node = nodes.find((n) => n.nodeId === nodeId);
      if (!node) return null;
      return ensureNodeText([nodeId]).then((byId) => readableText(byId[nodeId] ?? node.text));
    }
    if (scope === "above") {
      const chain = ancestorChain(nodes.filter(real), nodeId);
      if (chain.length === 0) return null;
      return ensureNodeText(chain.map((n) => n.nodeId)).then((byId) => formatChain(chain, (n) => byId[n.nodeId] ?? n.text, exportWords(t)));
    }
    const rootId = zoneRootFor(nodes, nodeGroups, nodeId);
    const zone = rootId ? collectClusterSubtree(rootId).filter(real) : [];
    if (zone.length === 0) return null;
    return ensureNodeText(zone.map((n) => n.nodeId)).then((byId) =>
      buildTreeExport(
        zone.map((n) => ({ ...n, text: readableText(byId[n.nodeId] ?? n.text) })),
        positions,
        exportWords(t),
      ),
    );
  }

  async function copyNodeScope(nodeId: string, scope: CopyScope): Promise<boolean> {
    const text = copyScopeText(nodeId, scope);
    if (!text) return false;
    feature("export");
    try {
      await writeClipboardText(text);
      return true;
    } catch {
      return false;
    }
  }

  // Pastes what's on the clipboard (see copyNodes) into this map — this one
  // or a different one — as brand-new nodes, keeping branch parents and the
  // connections among them. `at` (a canvas point, from the canvas menu's
  // "Paste here") puts the group's middle there.
  async function pasteClipboard(at?: Pt) {
    feature("copy_paste");
    const clipboard = readNodeClipboard();
    if (!mapId) return;
    if (!clipboard) {
      showNotice(t.ui.clipboard.nothingToPaste);
      return;
    }
    setActionError(null);
    // Pasting back into the map it was copied from: keep the originals'
    // own positions as the anchor (PASTE_OFFSET nudges just clear of them).
    // Pasting into a *different* map: those raw x/y are meaningless here —
    // that map's own layout has nothing to do with this one's — so anchor
    // the whole copied group at a fresh spot inside the *current* viewport
    // instead (same call "+ Add node" already uses), preserving the
    // copied nodes' own relative arrangement around that new anchor rather
    // than each one's original absolute position.
    const sameMap = clipboard.sourceMapId === mapId;
    // Right after a cut the originals are gone: a plain paste back into their
    // map puts the nodes where they were, hanging from the same parents.
    const backInPlace = sameMap && !at && !!clipboard.cut;
    let dx = backInPlace ? 0 : PASTE_OFFSET;
    let dy = backInPlace ? 0 : PASTE_OFFSET;
    if (at || !sameMap) {
      const cx = clipboard.nodes.reduce((sum, n) => sum + n.x, 0) / clipboard.nodes.length;
      const cy = clipboard.nodes.reduce((sum, n) => sum + n.y, 0) / clipboard.nodes.length;
      const anchor = at ?? pickNonOverlappingPosition(obstaclePoints(), bigNodeObstacles(), viewportBounds());
      dx = anchor.x - cx;
      dy = anchor.y - cy;
    }
    // Each node's spot, nudged clear of what is already on the map and of the
    // pasted nodes placed before it — decided up front so the group keeps its
    // shape wherever it can.
    const existing = [...nodeObstacles(obstaclePoints()), ...bigNodeObstacles()];
    const placedPoints: Pt[] = [];
    const placement = new Map<string, Pt>();
    for (const n of clipboard.nodes) {
      const placed = avoidOverlap({ x: n.x + dx, y: n.y + dy }, [...existing, ...nodeObstacles(placedPoints)], viewportBounds());
      placement.set(n.id, placed);
      placedPoints.push(placed);
    }
    const created: NodeDoc[] = [];
    try {
      // A node can only be created once the node it branches from exists, so
      // this goes in waves: everything without a copied parent first, then
      // their children, and so on. Each wave runs in parallel.
      const newIdBySource = new Map<string, string>();
      let pending = clipboard.nodes.slice();
      while (pending.length > 0) {
        let ready = pending.filter((n) => !n.parentId || newIdBySource.has(n.parentId));
        if (ready.length === 0) ready = pending; // a parent loop can't be satisfied — create the rest unlinked
        const batch = await Promise.all(
          ready.map((n) => {
            const spot = placement.get(n.id)!;
            return nodesApi.createNode(mapId, {
              text: n.text,
              title: n.title,
              prompt: n.prompt,
              type: n.type,
              x: spot.x,
              y: spot.y,
              parentId: n.parentId
                ? (newIdBySource.get(n.parentId) ?? null)
                : backInPlace && n.outsideParentId && nodes.some((x) => x.nodeId === n.outsideParentId)
                  ? n.outsideParentId
                  : null,
              order: n.order,
              symbolOverride: n.symbolOverride,
              sizeTier: n.sizeTier,
              manualZone: n.manualZone,
            });
          }),
        );
        ready.forEach((n, i) => newIdBySource.set(n.id, batch[i].nodeId));
        // Then each one's emoji, look and pictures, which creating a node doesn't take.
        await Promise.all(
          ready.map(async (n, i) => {
            const extras = await pastedExtras(n, pictureDataUrl);
            if (Object.keys(extras).length) batch[i] = await nodesApi.updateNode(batch[i].nodeId, extras);
          }),
        );
        batch.forEach((n) => {
          upsertNode(n);
          setCelebrateIds((prev) => new Set(prev).add(n.nodeId));
        });
        created.push(...batch);
        const done = new Set(ready.map((n) => n.id));
        pending = pending.filter((n) => !done.has(n.id));
      }
      // Then the connections among the copied nodes.
      const newEdges = await Promise.all(
        clipboard.edges.map((e) => {
          const from = newIdBySource.get(e.from);
          const to = newIdBySource.get(e.to);
          return from && to ? edgesApi.createEdge(mapId, { fromNodeId: from, toNodeId: to, sentiment: e.sentiment }) : null;
        }),
      );
      newEdges.forEach((e) => e && upsertEdge(e));
      if (newEdges.some(Boolean)) refreshInsights(mapId);
      // The pasted copies become the new selection — same "what you just
      // did is now selected" convention confirmPendingCreate/group-drag
      // already follow, so it's immediately obvious what paste produced
      // and a follow-up paste (offset again from *these*, not the
      // originals) reads as "keep fanning out from here."
      if (created.length > 1) {
        setSelectedId(null);
        setMultiSelectIds(new Set(created.map((n) => n.nodeId)));
      } else if (created.length === 1) {
        setMultiSelectIds(new Set());
        setSelectedId(created[0].nodeId);
      }
      // Only the first paste after a cut goes back in place; the next ones fan out.
      if (clipboard.cut) writeNodeClipboard({ ...clipboard, cut: false });
      showNotice(t.ui.clipboard.pasted(created.length));
    } catch (err) {
      setActionError(err instanceof ApiRequestError ? err.message : t.ui.errors.paste);
    }
  }

  return {
    copySelection,
    copyWholeMap,
    copyNodes,
    cutNodes,
    cutBranch,
    cutSelection,
    copySelectionAsText,
    openExportText,
    collectClusterSubtree,
    extractClusterText,
    collectSubzone,
    collectBranch,
    copyNodeScope,
    pasteClipboard,
  };
}
