# Changes are derived from the Existing and Proposed Plans

A Project holds two plans: the Existing Plan, and a Proposed Plan that starts as a copy of it. The Owner-Builder edits the Proposed Plan by drawing, and every Change (Add, Remove, Relocate, Replace, Modify) is computed by comparing the two plans. Changes are never entered directly. Drawing is more natural to an Owner-Builder than writing change items, and one source of truth means the Change list can never drift from the drawing.

## Consequences

- Plan Elements must keep a stable identity across both plans; a moved sink is a Relocate only because it is recognisably the same sink.
- Tasks, Purchases and Budget figures are linked to computed Changes, so editing the Proposed Plan can orphan them (see ADR-0003).
- A Countertop's corners can't tell a move from a resize, since typing a Side displaces them too. So each plan also holds how far it has been dragged, and a resized Countertop is a Relocate as well when the two plans' distances differ. One moved before distances were recorded is judged by its corners alone, so once resized it is only a Modify.
- Nor can a Wall's ends tell whether it was dragged or had an end moved by a new Length. So each plan also holds how far typing Lengths has moved the Wall's start. A Wall that is elsewhere for that reason alone is only a Modify, unless both ends moved and its Length is what it was, which would otherwise not show at all. What is on it, though measured from its start, isn't a Relocate for having stayed put.
- A Change has no cause: an Opening that a shortened Wall narrows or slides to keep it on the Wall is its own Modify and Relocate, because it really must be reframed. Hiding it would leave that work off the Task list and let the Change list drift from the drawing.
