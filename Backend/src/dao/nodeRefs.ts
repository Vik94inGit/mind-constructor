// The Node fields that point at another node (internal ObjectId refs), and
// the small public projection each is populated with — so a node read one at
// a time (nodeDao.ts's NODE_POPULATE) and a whole map's nodes read at once
// (mapsDao.ts's getNodesByMapDao) can never drift apart again. They used to
// be two hand-kept lists, and a field added to one but not the other came
// back missing on a fresh page load.
export const NODE_REF_FIELDS = ["parentId", "targetNodeId", "protectsNodeId", "packedIntoNodeId"] as const;

export const NODE_REF_SELECT = "nodeId text type";
