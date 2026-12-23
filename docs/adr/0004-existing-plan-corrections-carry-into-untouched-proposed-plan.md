# Corrections to the Existing Plan carry into the Proposed Plan wherever it is untouched

Correcting the Existing Plan must never produce a Change, yet once the Owner-Builder has edited the Proposed Plan the two are stored apart. A correction is therefore carried into the Proposed Plan by one rule: **untouched follows, edited stays**. It is applied field by field (position, angle, each size, height, rating, material, name; an area's outline is one field, and a Countertop's dragged distance goes with it): each field the Proposed Plan still holds at its old Existing value takes the corrected value, and every field the Owner-Builder changed in the Proposed Plan keeps what they chose. A Plan Element or Space added to the Existing Plan is always added to the Proposed Plan; one deleted from the Existing Plan goes from the Proposed Plan only if it is untouched there, and otherwise stays as an Add. Spaces follow the same rule.

We rejected shifting the Proposed Plan by the same amount as the correction, because it would silently move items the Owner-Builder had deliberately placed. We also rejected never carrying corrections over, because every nudge would show up as a false Relocate or Modify.

## Consequences

- Cabinets, Appliances and Openings attached to a Wall are placed by Wall, distance along it and side, not by floor position, so a corrected Wall carries its attached items and each keeps the distance along it that the Proposed Plan gave it.
- An Opening cannot outlive its Wall: a Wall deleted from both plans takes even an edited Opening with it. A Utility Point whose Served Element is gone from the Proposed Plan is detached there.
- A replacement stands in for the original it `replaces`: a correction to the original reaches every field the replacement still holds at the original's value, so a replaced fridge and the Utility Points it took over stay together. If the original is deleted from the Existing Plan, the replacement stays, as an Add.
- An edited item's Change is now measured from the corrected Existing Plan, e.g. a sink moved in the Proposed Plan still reads as a Relocate after its Existing position is nudged.
- A correction that re-measures items along a Wall can't be carried field by field once the Proposed Plan has edited them. So joining two in-line Walls into one is refused while the Proposed Plan has changed either Wall, or anything on a Wall whose items the join re-measures.
