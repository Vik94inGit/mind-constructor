# One bar for every tool

Date: 2026-11-29 · PR: (after the quick test)

## What the user wants to do

"I tapped something and now taps do something else. What am I in, and how do I get out?"

Five tools change what the next tap on the map does: **Select** (☑), **Pack** (pick children to
fold), **Draw a line**, **Change parent**, **Number in order**. Each one already shows a sheet at the
bottom of the screen, but each one looks and leaves differently:

| Tool | Bar today | Its way out | Esc |
|---|---|---|---|
| Select | `SelectionBar` | *Done* | does nothing (only *Done* or ☑ leave) |
| Pack | `PackPickerPanel` | *Cancel* | closes |
| Draw a line | `DrawLineBar` | *Exit* (and *Finish line*) | clears the line, then leaves |
| Change parent | `ReparentBar` | *Cancel* | closes |
| Number in order | `NumberingBar` | *Finish* | finishes |

So a person can't learn "this is what a tool looks like, this is how I leave".

## The gesture

Nothing new to do with the fingers. What changes is what the user sees, and that the way out is
always the same.

- **One bar, one look** (`map/ToolBar.tsx`, used by all five): same bottom slot as now, with a
  coloured stripe on top in one *tool colour* that nothing else on the map uses (not the selection
  colour, not red).
- **It always says three things, left to right**: the tool's icon and name (*☑ Select*, *Change
  parent*, *Number in order*…), one line on what the next tap does (the hint each bar has today),
  and on the right the tool's own extra buttons (Undo, *Finish line*, *Pack 3*) and then **Done**.
- **The map gets a thin frame in the tool colour** while a tool is on, so you can tell even when the
  bar is hidden behind the keyboard.
- **Leaving is the same everywhere: *Done*, or Esc.** Esc in Select mode starts leaving it too
  (today it does nothing). What each one keeps:
  - Select: keeps the picked nodes picked, like *Done* today.
  - Pack: leaves without packing (as *Cancel* does now); *Pack N* is the one that packs.
  - Draw a line: first Esc clears an unfinished line (as now), the next leaves.
  - Change parent: leaves with nothing changed.
  - Number in order: keeps the numbers given (as *Finish* does now).
- **Tapping empty canvas does not leave a tool.** Draw a line uses canvas taps for its points, and a
  stray tap must not drop a half-made selection. (The 29 Nov advice suggested it; this corrects it.)
- **Only one tool at a time**: starting another ends the one that's on, and open node panels step
  aside while a tool is on (as now).

## Sketch

```
today (Change parent)                       new
┌──────────────────────────────────┐        ┌──────────────────────────────────┐
│ Pick a parent for "Remote job"   │        │▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│ ← tool colour
│ Tap the node it should hang from │        │ ⤴ Change parent        [ Done ] │
│                         [Cancel] │        │ Tap the node "Remote job" should │
└──────────────────────────────────┘        │ hang from.                       │
                                            └──────────────────────────────────┘
today (Number in order)                     new
┌──────────────────────────────────┐        ┌──────────────────────────────────┐
│ Numbering · next is 4            │        │▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│ Tap nodes in order               │        │ 1·2·3 Number in order  [Undo][Done]│
│                 [Undo] [Finish]  │        │ Next tap gets 4.                 │
└──────────────────────────────────┘        └──────────────────────────────────┘
```

## Could be confused with

- **A node panel** (same bottom slot on a phone): a panel has a node's text and tabs and no tool
  stripe; the bar has the stripe, a tool name and *Done*.
- **A notice** (*Deleted. Undo*): a notice fades by itself and has no stripe.
- **Move mode (✥)**: it's a toggle in the toolbar, not one of these tools, and keeps no bar. If the
  test shows people take it for a tool, it can get the same bar later.

## Quick test

To do: show the two "new" bars above (or the sketch on a phone) to one or two people, with the map
behind. Ask: *"What happens if you tap a node now? How do you get back to normal?"* Pass: they say
what the tool does and point at *Done*.

| Person | Tried first | Stuck on | Changed |
|---|---|---|---|
| | | | |

## Decision

To be written after the test.
