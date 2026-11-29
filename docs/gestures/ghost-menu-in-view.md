# Picked ghost brings its whole menu into view

Date: 2026-11-29 · PR: <link once it exists> · Builds on [ghost-change-type.md](ghost-change-type.md)

## What the user wants to do

"When ghost chosen move camera to show all menu (change type, create etc.)" (Viktor). On a phone a
ghost near the screen's edge or behind the panel opens *Make this a …*, *New …* and its starter
phrases partly off screen, so the choice can't be read or tapped.

## The gesture

- **Touch:** tap a ghost (no change to the tap itself). If its chips and phrases don't all fit in the
  part of the screen the panel leaves free, the map glides (about 300 ms) just far enough that they
  do, with a 16 px margin. If they already fit, nothing moves.
- **Mouse / keyboard:** the same on a click.
- **What the user sees:** the ghost, its two solid chips and its dashed phrases, all on screen and
  above the panel. The node itself may slide towards the edge but stays at least partly on screen.
- **How to leave or undo it:** the camera stays where it glided to. Tapping another ghost glides
  again only if that one doesn't fit; tapping elsewhere closes the menu without moving back.
- **Zoom:** never changes. If the menu is taller than the free space (a small phone, a long list),
  the chips go first, so they are what's kept on screen.

## Sketch

```
before (ghost at the bottom edge)      after
+----------------------+               +----------------------+
|        [node]        |               |        [node]        |
|  (Idea)      (Fail)  |               |  (Idea)      (Fail)  |
|      (Problem)←picked|               |      (Problem)       |
| [↻ Make this a Pro…  |               |   [↻ Make this a Problem]
|======================|               |   [＋ New Problem]   |
| panel covers the rest|               |   ( phrase ) ( phrase )
|                      |               |======================|
+----------------------+               | panel                |
                                       +----------------------+
```

## Could be confused with

| Inventory gesture | How they're told apart |
|---|---|
| Ring of ghosts, tap a ghost | Same tap; only the camera is new, and only when the menu is cut off. |
| Ring of ghosts, tap again: adds a thought | The glide must not move the ghost out from under a finger that taps twice fast: a second tap during the glide still counts on that ghost. |
| Panel arrows: the camera frames a zone | Frames a whole zone; this only nudges for one ghost's menu. |

## Quick test

Task to give, on a phone: "Turn this thought into a Problem", with the Problem ghost at the bottom
edge.

| Person | Tried first | Stuck on | Changed |
|---|---|---|---|
| Viktor | | | |

## Decision

To fill after the test.
