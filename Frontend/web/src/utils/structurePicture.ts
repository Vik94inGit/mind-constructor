import * as nodesApi from "../api/nodes";
import { makeCardImage, shrinkImage } from "./images";
import { pickMapKindPicture, pictureTemplateFile } from "./pictureTemplates";
import type { TemplateKind } from "./templates";
import type { MapKind, NodeDoc } from "../types";

interface Deps {
  random?: () => number;
  fetchFile?: typeof pictureTemplateFile;
  shrink?: typeof shrinkImage;
  makeCard?: typeof makeCardImage;
  update?: typeof nodesApi.updateNode;
  get?: typeof nodesApi.getNode;
}

/**
 * Which kind's painting a template's root gets. A map kind's own template is
 * that kind; the ones a single node grows from its panel borrow the nearest
 * kind (trying again looks back like a retro, a study card is study).
 */
export const TEMPLATE_PICTURE_KIND: Record<TemplateKind, MapKind> = {
  problem: "problem",
  goal: "goal",
  decision: "decision",
  retro: "retro",
  idea: "idea",
  study: "study",
  retry: "retro",
  question: "study",
  definition: "study",
  example: "study",
  summary: "study",
};

/** Whether a node already shows a picture of its own, which a template's painting must not replace. */
export function hasOwnPicture(node: NodeDoc): boolean {
  return !!node.cardImage || (node.images?.length ?? 0) > 0;
}

/**
 * Gives a starter structure's first node (the canvas menu's "Analyze a
 * problem"…, a new map of that kind, a Think it through map) the kind's
 * painting (MAP_KIND_PICTURES): added as its picture and shown as its picture
 * card. Best-effort: the structure is there either way, so a painting that
 * can't be fetched (offline) or saved leaves the node as it was and gives null.
 */
export async function addStructurePicture(nodeId: string, kind: MapKind, deps: Deps = {}): Promise<NodeDoc | null> {
  try {
    const file = await (deps.fetchFile ?? pictureTemplateFile)(pickMapKindPicture(kind, deps.random));
    const image = await (deps.shrink ?? shrinkImage)(file);
    const cardImage = await (deps.makeCard ?? makeCardImage)(image);
    const update = deps.update ?? nodesApi.updateNode;
    return await update(nodeId, { images: [image], cardImage });
  } catch {
    return null;
  }
}

/**
 * addStructurePicture for a template grown from a node that may already be on
 * the map: a node that shows a picture of its own keeps it. The map's node
 * list leaves `images` out, so a node without them is fetched to be sure.
 */
export async function addTemplatePicture(node: NodeDoc, kind: TemplateKind, deps: Deps = {}): Promise<NodeDoc | null> {
  if (hasOwnPicture(node)) return null;
  if (node.images === undefined) {
    try {
      if (hasOwnPicture(await (deps.get ?? nodesApi.getNode)(node.nodeId))) return null;
    } catch {
      return null;
    }
  }
  return addStructurePicture(node.nodeId, TEMPLATE_PICTURE_KIND[kind], deps);
}
