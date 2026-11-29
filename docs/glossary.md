# Glossary: one word per concept

The words a user sees, one per concept, and the copy in each language. Every user-visible string in
`Frontend/web/src/i18n/` uses these words, and no word here means two things. Before adding a string
that names a concept, reuse the word from this table, or add a row (all four languages) if the
concept is new. Code names (`zone`, `ghost`, `pack`, `links` tab) can differ from these; only the
words on screen have to match.

Why (from the dividing-concepts read of 29 Nov 2026): confusion came from two things sharing a word (*Change*,
*History*, *Collapse*/*Packed*), not from how many there are.

## Five kinds of concept

Each concept belongs to exactly one kind, and each kind has one place and one way out.

| Kind | Answers | Concepts | Lives in | Leave with |
|---|---|---|---|---|
| Things | What is on my map? | map, thought (node), question (ghost), link, zone, picture | the canvas | (they stay) |
| The map's character | What kind of map is this? | Personal, Discussion | chosen when the map is made; map settings | map settings |
| Ways of looking | How am I looking at it? | whole map, overview, cards, presentation, replay (time-lapse), Quiz me | the eye menu | another view, or ✕ |
| Tools | What does my next tap do? | select, pack, draw a line, change parent, number in order, draw a picture | a menu; one at a time, with its own bar | *Done* or Esc |
| Panels | What can I do with this one thing? | node panel, zone menu, canvas menu | beside what was tapped | ✕, Esc, tap outside |

## Words

| Concept | English | Čeština | Українська | Русский | Never call it |
|---|---|---|---|---|---|
| A canvas of thoughts | Map | Mapa | Мапа | Карта | board |
| The place quick notes land | Inbox | Doručené | Вхідні | Входящие | unsorted notes |
| A note that lands there | Quick note | Rychlá poznámka | Швидка нотатка | Быстрая заметка | |
| A node's settings tab (type, looks, order) and the menu item that opens it | Modify / Change | Upravit | Змінити | Изменить | (not for the text) |
| Writing a node's text | Edit text | Upravit text | Редагувати текст | Редактировать текст | Change, Modify |
| Picking nodes to act on them together (Select mode, the node menu's row) | Select / Select with branch | Vybrat / Vybrat s větví | Вибрати / Вибрати з гілкою | Выбрать / Выбрать с веткой | choose |
| Hanging a node from another | Move under… / Change parent | Přesunout pod… / Změnit rodiče | Перемістити під… / Змінити батьківський | Переместить под… / Сменить родителя | Change (alone) |
| The panel tab of a node's parent, children, links (and attacks in a Discussion map) | Connections | Spojení | Зв’язки | Связи | History |
| The edits and deletions kept in a Discussion map | Discussion history | Historie diskuse | Історія дискусії | История дискуссии | |
| Folding children into their parent | Pack / Packed | Sbalit / Sbaleno | Згорнути / Згорнуто | Свернуть / Свёрнуто | collapse |
| Showing a long node text in full | Show all text / Show less | Zobrazit celý text / Zobrazit méně | Показати весь текст / Показати менше | Показать весь текст / Показать меньше | expand, collapse |
| A faded node asking a question | (no word on screen: it shows its question) | | | | ghost (in copy) |
| Rounds of a template | 3 more questions (on buttons); level (in hints) | | | | |
| Castle, kingdom, wall, attack, shield, opponent | only in a Discussion map | | | | (anything in a Personal map) |

Ukrainian copy uses both *мапа* and *карта* today; new strings use *мапа*.
