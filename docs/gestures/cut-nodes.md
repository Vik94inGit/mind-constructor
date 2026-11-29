# Cut nodes

Date: 2026-11-29 · PR: <link once it exists>

## What the user wants to do

"This thought (or these few) is in the wrong place, or on the wrong map. I want to pick it up and
put it down somewhere else, not end up with two copies."

## The gesture

Cut is Copy followed by Delete, in one step. Paste is unchanged and puts the nodes down again.

- **Selection menu and the phone's selection bar** (☑ picks, or a marquee): a **Cut** row right
  under **Copy**. It copies every picked node (their text, look, pictures, branch links and the
  connections among them, as Copy does today), then removes the picked nodes that are yours. Other
  members' nodes are copied but stay where they are, the same rule Delete follows.
- **A node's long-press / right-click menu** (your own node): **Cut** next to Delete. It takes the
  node **with its whole branch** (every level below it), since moving a thought without its
  children would leave them hanging from nothing.
- **Mouse / keyboard:** Ctrl/Cmd+X with nothing being typed in cuts the selection (the picked nodes,
  else the open node and its branch). Inside a text box Ctrl/Cmd+X still cuts text as usual.
- **No "Are you sure?"**: nothing is lost, the nodes are on the clipboard and in the map's Deleted
  list. A notice says *Cut 3 nodes. Paste them anywhere* with **Undo** for a few seconds.
- **Pasting** (Ctrl/Cmd+V, *Paste N nodes here* in the canvas or a node's menu, the + menu's Paste):
  as today, on this map or another one. Ctrl/Cmd+V on the same map right after a cut, with no spot
  given, puts them back exactly where they were instead of 40 px off, since the originals are gone.
- **How to leave or undo it:** Undo on the notice, or the map's Deleted list. Pasting twice makes two
  copies, as with Copy.
- **Discussion maps:** same as Delete there. A cut node goes into the map's history like any other
  deletion; attacks and shields on it don't travel with it (Copy never carried them).

## Sketch

```
selection menu            node menu (yours)         after Cut
┌─────────────────┐       ┌──────────────────┐      ┌──────────────────────────────┐
│ Link            │       │ Create           │      │   map, the branch is gone    │
│ Copy            │       │ Edit             │      │                              │
│ Cut         ← new       │ …                │      │ Cut 4 nodes. Paste them      │
│ Copy as text    │       │ Cut         ← new│      │ anywhere.             Undo   │
│ Delete 3        │       │ Delete           │      └──────────────────────────────┘
└─────────────────┘       └──────────────────┘
then: long-press the empty canvas (or another node) → "Paste 4 nodes here"
```

## Could be confused with

- **Delete** (node menu, selection menu, Delete key): removes without keeping a copy. Cut sits right
  beside it with its own word, and the notice says the nodes can be pasted.
- **Move mode drag** (✥): moves nodes within the screen. Cut is for far away, another zone across
  the map, or another map.
- **Change parent** (node panel): hangs a node from another parent without moving it by hand. Cut
  and paste makes new nodes, so links from nodes outside the cut are not kept.

## Quick test

Task given: "This branch belongs on your other map. Move it there." Then: "Move these three notes to
the far corner of this map."

| Person | Tried first | Stuck on | Changed |
|---|---|---|---|
| Viktor | Read the sketch | | Nothing, built as sketched (2026-11-29) |

## Decision

Built as sketched: *Cut* in your own node's menu (the node and its whole branch, packed children
included), *Cut* in the selection's Actions menu (the picked nodes; other members' are copied and
stay), and Ctrl/Cmd+X (the picked nodes, else the open node's branch). No confirm; the notice's Undo,
Ctrl+Z and the Deleted list bring the nodes back. The clipboard remembers it was a cut until the first
paste, so a plain paste on the same map puts the nodes back where they were and under their old
parents (`ClipboardNode.outsideParentId`); every paste after that is an ordinary copy.
