import { nodeRefId } from "./nodeType";
import type { NodeDoc, NodeType } from "../types";
import type { Translation } from "../i18n/translations";

// Numbered steps (Node.order) come first, in step order; everything else keeps
// its on-canvas position order. A step number also prefixes the node's line.
export const stepRank = (n: NodeDoc) => n.order ?? Number.MAX_SAFE_INTEGER;
export const stepPrefix = (n: NodeDoc) => (n.order != null ? `${n.order}. ` : "");

/** The words an export writes besides the nodes' own text: each type's name, the loose nodes' heading and the empty map's line. */
export interface ExportWords {
  type: (type: NodeType) => string;
  otherNodes: string;
  empty: string;
}

/** The stored (English) words, for when no interface language is given. */
export const ENGLISH_EXPORT_WORDS: ExportWords = {
  type: (type) => type,
  otherNodes: "Other thoughts",
  empty: "Nothing to export yet — this map has no thoughts.",
};

/**
 * The export's words in the interface language. A type's name drops the hint
 * in brackets the type pickers show ("Solution (goal)" writes "Solution").
 */
export function exportWords(t: Translation): ExportWords {
  return {
    type: (type) => (t.ui.types[type] ?? type).replace(/\s*\([^)]*\)\s*$/, ""),
    otherNodes: t.ui.exportText.otherNodes,
    empty: t.ui.exportText.empty,
  };
}

/** "3. Problem: " — the step number and the type's name in front of a node's text. */
export const typeLabel = (n: NodeDoc, words: ExportWords = ENGLISH_EXPORT_WORDS) =>
  `${stepPrefix(n)}${words.type(n.type)}: `;

// Walks the map's branch tree (Node.parentId — the same lineage
// nodeGroups/branch-arrows already read on the canvas, not the separate
// Link/Edge graph) and writes it as one markdown outline: each top node
// that has children is a "## Type: text" heading (the type named in the
// interface language, `words`), and everything below it
// follows as nested bullets, each node once, its children indented under
// it. A long text's later lines stay indented under its first. Nodes are
// ordered by step number, then top-to-bottom, then left-to-right, at every
// level, so the document reads in the order the canvas does.
//
// Auto-spawned weapon/protection nodes are excluded entirely (isWeapon/
// isProtection) — they're combat artifacts hung off a target, not part of
// the argument tree, and would otherwise flood the export.
//
// A node with no branch at all (neither a parent nor anyone's child in the
// list) is collected into one trailing "Other thoughts" section instead of
// silently dropped.
export function buildTreeExport(
  allNodes: NodeDoc[],
  positions: Map<string, { x: number; y: number }>,
  words: ExportWords = ENGLISH_EXPORT_WORDS,
): string {
  const nodes = allNodes.filter((n) => !n.isWeapon && !n.isProtection);
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));

  const childrenByParent = new Map<string, NodeDoc[]>();
  for (const n of nodes) {
    const parentId = nodeRefId(n.parentId);
    if (!parentId || !byId.has(parentId)) continue;
    if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
    childrenByParent.get(parentId)!.push(n);
  }

  // Falls back to the node's own stored x/y if this particular id has no
  // entry in `positions` — never throws on a lookup miss.
  function pos(n: NodeDoc) {
    return positions.get(n.nodeId) ?? { x: n.x ?? 0, y: n.y ?? 0 };
  }
  function byPosition(a: NodeDoc, b: NodeDoc) {
    const pa = pos(a);
    const pb = pos(b);
    return stepRank(a) - stepRank(b) || pa.y - pb.y || pa.x - pb.x;
  }
  const label = (n: NodeDoc) => typeLabel(n, words);

  const lines: string[] = [];
  const written = new Set<string>();
  function writeChildren(parentId: string, depth: number) {
    for (const child of (childrenByParent.get(parentId) ?? []).slice().sort(byPosition)) {
      if (written.has(child.nodeId)) continue;
      written.add(child.nodeId);
      const pad = "  ".repeat(depth);
      const [first, ...rest] = child.text.split("\n");
      lines.push(`${pad}- ${label(child)}${first}`);
      for (const line of rest) lines.push(`${pad}  ${line}`);
      writeChildren(child.nodeId, depth + 1);
    }
  }

  const isTop = (n: NodeDoc) => {
    const parentId = nodeRefId(n.parentId);
    return !parentId || !byId.has(parentId);
  };
  const tops = nodes.filter(isTop).sort(byPosition);
  for (const top of tops.filter((n) => childrenByParent.has(n.nodeId))) {
    written.add(top.nodeId);
    const [first, ...rest] = top.text.split("\n");
    lines.push(`## ${label(top)}${first}`, ...rest);
    writeChildren(top.nodeId, 0);
    lines.push("");
  }

  // Nodes no top reaches (a loop of parents) still get written, as their own sections.
  for (const n of nodes.filter((n) => !written.has(n.nodeId) && childrenByParent.has(n.nodeId)).sort(byPosition)) {
    if (written.has(n.nodeId)) continue;
    written.add(n.nodeId);
    lines.push(`## ${label(n)}${n.text}`);
    writeChildren(n.nodeId, 0);
    lines.push("");
  }

  const orphans = nodes.filter((n) => !written.has(n.nodeId)).sort(byPosition);
  if (orphans.length > 0) {
    lines.push(`## ${words.otherNodes}`);
    for (const n of orphans) lines.push(`- ${label(n)}${n.text}`);
    lines.push("");
  }

  return lines.join("\n").trim() || words.empty;
}

/**
 * How deep each node sits in `nodes`: 0 for a top one (its parent isn't in
 * the list), 1 for its children, and so on. Attacks and shields are left out.
 */
export function exportDepths(nodes: NodeDoc[]): Map<string, number> {
  const real = nodes.filter((n) => !n.isWeapon && !n.isProtection);
  const byId = new Map(real.map((n) => [n.nodeId, n]));
  const depth = new Map<string, number>();
  const depthOf = (n: NodeDoc, seen: Set<string>): number => {
    const known = depth.get(n.nodeId);
    if (known !== undefined) return known;
    const parentId = nodeRefId(n.parentId);
    const parent = parentId ? byId.get(parentId) : undefined;
    // A loop counts as a top so it can't run forever.
    const d = parent && !seen.has(parent.nodeId) ? depthOf(parent, seen.add(n.nodeId)) + 1 : 0;
    depth.set(n.nodeId, d);
    return d;
  };
  for (const n of real) depthOf(n, new Set());
  return depth;
}

/** `nodes` down to `levels` levels below the top ones (1 = the top and its children); null keeps every level. */
export function limitDepth(nodes: NodeDoc[], levels: number | null): NodeDoc[] {
  if (levels == null) return nodes;
  const depth = exportDepths(nodes);
  return nodes.filter((n) => (depth.get(n.nodeId) ?? 0) <= levels);
}
