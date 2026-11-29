# "Change" opens the node's settings, not its text

Date: 2026-11-29 · PR: <link once it exists>

## What the user wants to do

"When click change, it's not about editing content but change in node panel" (Viktor). In Czech,
Ukrainian and Russian the node panel's **Modify** tab and the buttons that start editing the text
carry the same word (*Upravit* / *Змінити* / *Изменить*), so pressing "Change" lands in the text
instead of the node's settings.

What happens today:

- Hold / right-click menu, **Edit** (*Изменить*): opens the panel on Info, the text editable.
- Modify tab, **Edit** button (*Изменить*, title "Open the canvas's own inline editor"): jumps back
  to editing the text.
- Info tab, **Edit** under the text: edits the text (this one is right).

## The gesture

- **Touch / mouse:** in the hold or right-click menu, **Change** opens the node's panel on the
  **Modify** tab (its look, step number, pack), not on its text.
- The Modify tab loses its button that jumps into the text: it duplicates the Info tab's.
- The word for editing the text becomes its own: **Edit text** (*Upravit text* / *Редагувати
  текст* / *Редактировать текст*), on the Info tab's button and wherever else the text is edited.
  "Change" (*Upravit* / *Змінити* / *Изменить*) is kept for the Modify tab and the menu item that
  opens it.
- **What the user sees:** after **Change**, the panel with Modify chosen and no keyboard.
- **How to leave or undo it:** the panel's tabs, or tap away, as today. Double-click / double-tap
  on the text still edits it.

## Sketch

```
before                                   after
hold node ─► [Edit] ─► panel: Info,      hold node ─► [Change] ─► panel: Modify
              text open                                  (look, number, pack…)
Modify tab: [Изменить] ─► text open       Modify tab: no text button
Info tab:   [Изменить] ─► text open       Info tab:   [Редактировать текст] ─► text open
```

## Could be confused with

| Inventory gesture | How they're told apart |
|---|---|
| Node, tap: opens its panel on Info | Unchanged; a tap is for reading, *Change* for settings. |
| Node, double-click / double-tap: edits the text | Unchanged, and now the only quick way into the text besides *Edit text*. |
| Menu, *Change type* | Stays its own item; *Change* opens the Modify tab. |

## Quick test

Tasks to give, in Russian: "Give this thought a different look" and then "fix a typo in it".

| Person | Tried first | Stuck on | Changed |
|---|---|---|---|
| Viktor | | | |

## Decision

To fill after the test.
