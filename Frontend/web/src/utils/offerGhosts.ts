// "Offer ghosts" (the toolbar's display menu): whether the ring of quick-add
// ghosts comes up by itself round every node opened, and round an empty map.
// On (the default), the 👻 on a node's panel hides the ring for that node;
// off, nothing is offered until that same 👻 asks for the ring on the node
// it's pressed on. Kept in this browser and on the server
// (Preferences.offerGhosts, see useMapViewerPrefs), like emoji first.

const STORAGE_KEY = "mc_offer_ghosts";

/** This browser's choice; on unless it was turned off here. */
export function loadOfferGhosts(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function saveOfferGhosts(on: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, on ? "1" : "0");
  } catch {
    // best-effort — the choice just won't survive a reload
  }
}

/**
 * Whether the ring is up round the selected node. `toggledFor` is the node
 * whose 👻 was pressed (or whose picked ghost was cancelled): it flips that
 * node away from the setting, hidden when ghosts are offered, shown when not.
 */
export function ghostsUp(offer: boolean, selectedId: string | null, toggledFor: string | null): boolean {
  if (!selectedId) return false;
  const toggled = toggledFor === selectedId;
  return offer ? !toggled : toggled;
}

/** The `toggledFor` that puts the ring up (or down) round `nodeId`. */
export function toggleGhostsFor(offer: boolean, nodeId: string, up: boolean): string | null {
  return up === offer ? null : nodeId;
}
