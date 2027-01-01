# Kitchen Remodel

Helps a homeowner plan and run their own kitchen remodel, from a floor plan of the existing kitchen through to finished work, acting as their own general contractor.

## Language

**Owner-Builder**:
The homeowner who plans the remodel and acts as its general contractor, hiring and coordinating trades themselves.
_Avoid_: User, customer, client, GC

**Project**:
One kitchen remodel undertaken by an Owner-Builder.
_Avoid_: Job, remodel, renovation

## Plans

**Existing Plan**:
A 2D, to-scale, top-down plan of the kitchen as it stands before the Project. Editing it (including deleting a Plan Element) only corrects the record of what exists; it never produces a Change. A correction is carried into the Proposed Plan wherever the Proposed Plan has not been changed (ADR-0004).
_Avoid_: Current plan, before plan, as-built

**Correction**:
An edit to the Existing Plan that fixes the record of what exists. It never produces a Change, and it is carried into the Proposed Plan wherever that plan is untouched (ADR-0004).
_Avoid_: Fix, adjustment

**Proposed Plan**:
A 2D, to-scale, top-down plan of the kitchen as the Owner-Builder intends it to be when the Project is finished. It starts as a copy of the Existing Plan.
_Avoid_: New plan, after plan, design

**Restore**:
Putting a Plan Element removed from the Proposed Plan back as it stands on the Existing Plan, which cancels its Remove Change. Its Openings, its Backsplashes and any links the removal broke come back with it, unless the Owner-Builder has since edited them. Only a Plan Element on the Existing Plan can be restored.
_Avoid_: Undelete, undo, revert

**Duplicate**:
A new Plan Element made from another on the same plan and placed beside it: the same in every way, except that it has no name, Notes or Finished Sides of its own and no links to Utility Points or a Served Element. On the Proposed Plan it is an Add, even when made from a replacement. Walls, Countertops, Backsplashes, Flooring and Spaces can't be duplicated. A Project can be duplicated too: a separate Project holding everything the first one did, for trying another design. Nothing done to one afterwards reaches the other.
_Avoid_: Copy (the Proposed Plan starts as one), clone

**Stacked here**:
The Cabinets, Appliances, Fixtures, Countertops and Backsplashes that lie at one spot of a plan, listed from highest to lowest so that the Owner-Builder can select any of them. The spot is where they clicked, or else the center of what is selected. Walls, Openings, Flooring, Spaces and Utility Points are never among them.
_Avoid_: Layers, overlapping items

**Space**:
A named area of a plan, such as Kitchen, Dining or Pantry. A plan may extend beyond the kitchen into neighbouring Spaces that the Project touches. Each plan has its own Spaces: the Proposed Plan's start as a copy of the Existing Plan's and can be reshaped, e.g. Kitchen and Dining merged into one Space once the wall between them comes out. A Space is not a Plan Element: reshaping, renaming or merging Spaces never produces a Change; it only changes how Changes are grouped. The one exception is its Ceiling Height.
_Avoid_: Room, zone, area

**Ceiling Height**:
How high the ceiling of a Space is off the floor. A Space whose Ceiling Height differs between the Existing Plan and the Proposed Plan is a Modify, since raising or lowering a ceiling is real work. It counts only when both plans give one: until it is measured, a Ceiling Height is unknown, never assumed.
_Avoid_: Room height, headroom

**Plan Element**:
Any item placed on a plan: a wall, opening, cabinet, countertop, appliance, fixture, flooring area, Backsplash or Utility Point.
_Avoid_: Object, item, component, shape

**Palette**:
The list of kinds of Plan Element beside the Existing and Proposed Plans, in groups, from which the Owner-Builder picks one to place. Walls, Countertops, Flooring and Backsplashes are not in it.
_Avoid_: Toolbox, toolbar, sidebar

**Wall**:
A Plan Element with length and thickness, marked as load-bearing or not. Its Length is that of its own rectangle, from end to end, and never includes a Corner. It runs to the ceiling unless it is given a height of its own, as a half wall is; no height means "to the ceiling", never "unknown". Two Walls that carry straight on from each other can be joined into one on the Existing Plan: a correction, never a Change.

**Corner**:
The solid piece between two Walls whose ends meet at an angle, counted in neither one's Length. It is worked out from a plan, never entered, and never a Change. Walls that carry straight on from each other have none, nor does a Wall that ends against the face of another. A corner of an outline, such as a Countertop's, is only a point.
_Avoid_: Post, joint, corner square

**Opening**:
A door, window or cased opening that sits within a Wall.
_Avoid_: Hole, gap

**Door Type**:
How a door opens. Every door is exactly one of: **Swing** (one hinged leaf, opening to one side of its Wall), **Double Swing** (two hinged leaves meeting in the middle, both opening to the same side, such as French doors), **Saloon** (two hinged leaves that each swing to both sides), **Pocket** (slides into its Wall) or **Barn** (slides along the face of its Wall). A different Door Type is a Modify, never a Replace.
_Avoid_: Door style, double door (say Double Swing or Saloon)

**Cabinet**:
A box of casework: Base, Wall, Tall, or an Island. An End Panel or a Molding counts as one too, though it is no box.
_Avoid_: Unit, cupboard

**Island Group**:
The Cabinets, End Panels and floor-standing Appliances that stand away from the Walls and touch each other or share a Countertop, such as Base Cabinets back to back with a dishwasher among them, or a single Island. A peninsula is one too, without whatever is attached to the Wall it runs out from. It is worked out from a plan, never entered. An Island is only a kind of Cabinet.
_Avoid_: Island (for the whole group), run, assembly

**End Panel**:
A thin finished piece, bought separately, that covers the side of a Cabinet or a Fridge: a Base, Wall, Tall or Refrigerator end panel. It is a Cabinet with a place of its own on the plan, where it takes up room in the run. It is not a Finished Side, which is a Cabinet's own side and takes up none, and it has no Finished Sides itself. A Refrigerator end panel starts as high as its Wall, if that has a height of its own, or else the Ceiling Height, or else 84"; once placed, its height is only what the Owner-Builder makes it.
_Avoid_: Side panel (the plan editor's), decorative panel, skin, gable

**Molding**:
A long finished piece, bought by the Stock Length, that runs along the top of the Wall or Tall Cabinets. A **Riser** stands on the Cabinets, flush with their fronts; a **Crown** starts at the top of the riser, or of the Cabinets if there is none, and projects into the room. It is a Cabinet with a place of its own on the plan: a path of lines the Owner-Builder draws along the fronts, round as many corners as it needs, open or closed into a loop. Its room side is the side of the path away from the Cabinets. Its total length is that of its lines as they are cut, each by the board it takes, from the furthest tip of its miters at one end to the furthest at the other. It starts at the height of what is along it when drawn, and after that only the Owner-Builder changes it. Moving all of it is a Relocate; changing its shape, or flipping its room side, is a Modify. It has no Finished Sides.
_Avoid_: Trim, cornice, filler, light rail

**Stock Length**:
How long one piece of a Molding is as a company sells it, such as 96". It belongs to the SKU within its Cabinet Line, as its prices do. A Molding takes as many as its lines can be cut from: a line that fits is cut in one piece, offcuts are used for its other lines, and only a line longer than the Stock Length is joined. Offcuts are not shared between Moldings, and nothing is added for saw cuts or mistakes.
_Avoid_: Stick, piece size

**Cabinet Code**:
The industry catalog code for a Cabinet, such as B24 (Base, 24" wide), W3030 (Wall, 30" wide by 30" high) or SB36 (Sink Base, 36" wide). It is separate from the Owner-Builder's own name for the Cabinet, such as "Pantry left".
_Avoid_: Standard name, cabinet name, SKU, model number

**SKU**:
One company's own code for a Cabinet, such as "HH-W3030", as typed in a Cabinet Line. It is not the industry Cabinet Code, which is the same whoever makes the Cabinet. Its prices, and its link to the company's page for it, belong to the SKU within its Cabinet Line, so every Cabinet with that SKU there shares them.
_Avoid_: Company code, model number, part number

**Inside Finish**:
What the inside of a Cabinet looks like, such as "maple" in a Cabinet painted white: its shelves, Roll-out Trays and drawer boxes, and the inner faces of its box. Blank means not recorded, and the 3D Model then draws natural wood. It describes the Cabinet, so changing it on a kept Cabinet is a Modify. It is not the Cabinet's Finish, which is what its doors, drawer fronts and outside look like, nor a Finished Side, which is an outer side of the Cabinet that will be seen. End Panels and Moldings have none.
_Avoid_: Interior, interior color, box material, lining

**Finished Side**:
The left or right side of a Cabinet that is finished because it will be seen, such as at the end of a run. Left and right are as you stand facing the Cabinet's front, however it is turned on the plan. It describes the Cabinet, so changing one on a kept Cabinet is a Modify. It is not the Cabinet's Finish, which is what the Cabinet looks like, such as "oak", nor the finish Phase, when finishing work is done.
_Avoid_: Finished end, end panel (a separate piece: see End Panel), exposed side

**Front**:
The face of a Cabinet, as rows from top to bottom, each a drawer, a single door, a pair of doors, a false front, an open shelf or an oven opening, which is a plain frame round a hole for an oven; the oven itself is an Appliance. Doors may be glass, and may have Roll-out Trays behind them, or a number of shelves, from none to eight, but never both. Until that number is set, the 3D Model draws one or two. An open shelf is a row of its own, not one of these. Until the Owner-Builder sets one, a Cabinet has the usual Front for its kind and width, and for a sink or cooktop above it. It describes the Cabinet, so changing it on a kept Cabinet is a Modify. End Panels and Moldings have none.
_Avoid_: Face, elevation (a drawing of a Wall: see Elevation), door style

**Front Layout**:
A named set of rows, such as "Drawer over doors" or "3 drawers", that the Owner-Builder picks to fill in a Cabinet's Front and may then adjust.
_Avoid_: Template, preset, configuration

**Roll-out Tray**:
A low, open box on slides behind the doors of a Base Cabinet, an Island or a Tall Cabinet, pulled out once they are open. A row of doors in a Front has up to four, in place of shelves: giving it any drops its number of shelves. They are part of the Front, so changing how many there are on a kept Cabinet is a Modify. "ROT" is short for it, in names such as "Drawer + 2 ROT".
_Avoid_: Pull-out, roll-out shelf, inner drawer (a drawer is a row of the Front, with a face of its own)

**Notes**:
The Owner-Builder's own reminders about a Cabinet, such as "soft-close hinges" or "filler strip on left". Like its name, they are only a label: they never describe work to be done, so they never produce a Change or a warning. They belong to that one Cabinet: neither a Duplicate nor a replacement takes them. An Inspection's notes are something else: what was written down about its result.
_Avoid_: Comment, description, instructions

**Cabinet Line**:
One company's cabinets in one style, such as "RTA Wood Cabinets, Haven Harbor Shaker", with that company's SKU, list price and sale price for each Cabinet the Project needs. The Owner-Builder compares several; two styles from one company are two Cabinet Lines.
_Avoid_: Quote (a Subcontractor's offer to do Tasks), cabinet quote, brand, vendor

**Countertop**:
One continuous run of counter surface spanning one or more Cabinets, bought and installed as a single piece.
_Avoid_: Counter, slab

**Side**:
One straight edge of a Countertop's outline, numbered from its first corner in drawing order ("Side 1", "Side 2", …); the last runs back to the first corner. Typing a Side's length slides its far corner along it and swings the corner after it, so every other Side keeps its length; the corners' angles give way.
_Avoid_: Edge, segment

**Overhang**:
How far a Countertop reaches past the Cabinets and dishwashers it covers, wherever nothing stands in its way; one distance for the whole Project.
_Avoid_: Lip, projection

**Flooring**:
An area of the plan covered by one floor material.

**Backsplash**:
A single rectangle of wall covering, such as tile, on one side of one Wall, usually above a Countertop. A taller stretch, such as behind a range, is a second Backsplash. It is a Plan Element of its own and no part of the Countertop below it, so one can be added over a Countertop that is kept. It goes with its Wall as an Opening does: moved, deleted and restored with it.
_Avoid_: Splashback, wall tile

**Appliance**:
A range, cooktop, wall oven, fridge, dishwasher, microwave or hood.

**Fixture**:
A sink or faucet.

**Utility Point**:
A point where a utility service reaches the kitchen: a plumbing supply or drain, an electrical outlet, switch or light, a gas line, an HVAC register, or an exhaust vent, where a hood's duct leaves through a Wall or the ceiling. A register blows air in and an exhaust vent takes it out, so neither stands in for the other. An outlet, switch or light has the volts and amps of its circuit, each blank while it isn't known.
_Avoid_: MEP, rough-in point, connection

**Served Element**:
An Appliance or Fixture a Utility Point is linked to, such as the sink a drain serves. A Utility Point may have several, as when a dishwasher shares the sink's drain. It moves with the first one it was linked to, unless the Owner-Builder detaches it; the others only use it.

**Hookup**:
A utility service an Appliance or Fixture takes: a circuit of so many volts and amps, gas, a water supply, a drain or an exhaust vent. It says what the item requires, while a Utility Point is where the service reaches the kitchen. An item has none until the Owner-Builder gives them. They describe the item, not work to be done, so they never produce a Change.
_Avoid_: Need, requirement, spec, connection

**Cutout**:
The opening an Appliance or Fixture fits into: a width, height and depth, each blank until the Owner-Builder gives it. Only a cooktop, wall oven, microwave, dishwasher, fridge or sink has one. It is for the cabinet installer and countertop fabricator to work from: the item is still drawn at its overall size, and a cutout never produces a Change. It belongs to one model, so a replacement starts with none.
_Avoid_: Opening (a door or window), rough opening, hole

**Doors**:
How a fridge's or microwave's doors are hinged: on the left or right, as you stand facing it, or for a fridge a pair of doors. The handle of a single door is on the side opposite its hinges. Until the Owner-Builder sets them, they are the usual ones for its kind and width. They describe the item, not work to be done, so they never produce a Change.
_Avoid_: Swing, handing, French doors

**Hookup Warning**:
A note that an Appliance or Fixture on the Proposed Plan has a Hookup that no Utility Point linked to it provides, or whose circuit has other volts or too few amps. It is worked out from the plan, never entered, and refuses nothing. The Owner-Builder can accept one, which hides it until the Hookup or the circuit changes.
_Avoid_: Mismatch, error, code check

**Measurement**:
A distance between two points of one plan page, drawn as a tape on the line between them or off to one side of it, and kept with the Project. It is not a Plan Element and never produces a Change.
_Avoid_: Dimension, ruler (the tool that makes one), tape

**Moved length**:
The length displayed on a Wall or Opening, or the width on a Cabinet, Appliance or Fixture, once dragged away from its usual place on one plan page. It keeps its distance from its item, and never produces a Change.
_Avoid_: Moved label, dimension, offset

**Change**:
One difference between the Existing Plan and the Proposed Plan, such as a wall removed, a cabinet added or a sink moved. Changes are worked out from the two plans, never entered directly.
_Avoid_: Change order, modification, edit

**Change Plan**:
A view of the plan that overlays every Change on one drawing: removed items dashed, added items bold, relocated items with an arrow.
_Avoid_: Demo plan, diff view, overlay

**Ghost**:
A faded, dashed drawing of a Plan Element where it stands on the Existing Plan, once the Proposed Plan has removed, replaced or relocated it. The Change Plan always draws them. The Proposed Plan draws only that of a Remove the Owner-Builder points at in the Changes list, where Restore would put it, and it goes when they stop pointing. It is worked out from the plans, never entered, and nothing on the Proposed Plan can select or move it.
_Avoid_: Shadow, outline, placeholder

**3D Model**:
A view of the Proposed Plan in three dimensions, worked out from it and only to look at. What the plan doesn't record, such as a ceiling not yet measured, is drawn at a usual size and never saved.
_Avoid_: Render, 3D plan, walkthrough

**Elevation**:
A to-scale drawing of one side of one Wall, or of one Island Group, as you stand in the room facing it. A Wall's runs between the Walls that meet it there, and takes in the Corners it is on the outside of. It shows what belongs to that side, with widths and heights off the floor. It is worked out from a plan and only to read.
_Avoid_: Wall view, side view, front view, height (say height off the floor)

**Change Kind**:
Every Change is exactly one of: **Add** (in the Proposed Plan only), **Remove** (in the Existing Plan only), **Relocate** (the same item in a new position), **Replace** (the Owner-Builder swaps an existing item for a new one in the same role) or **Modify** (the same item in the same place with different properties, such as refaced cabinets or an upgraded circuit). An item keeps its identity across both plans, so a moved sink is a Relocate, not a Remove plus an Add. A kept item may have both a Relocate and a Modify, such as a Countertop both dragged and given a new Side length (a new Side length alone is only a Modify); Add, Remove and Replace always stand alone. A Wall is never replaced, only removed or modified.
_Avoid_: Demo (for Remove), move, swap

**Clearance Warning**:
A note that two things on the Proposed Plan, such as two items or an item and a Wall, are too close, too far apart or in each other's way, or that an item has too little counter near it, by a guideline for kitchens such as a 42" work aisle. It names what it is about and the distance. It is worked out from the plan, never entered, and refuses nothing. The Owner-Builder can accept one, which hides it until its distance changes.
_Avoid_: Violation, error, code check, clash

**Landing Area**:
Counter beside an Appliance or a sink to set things down on, such as 15" beside a range. For a fridge or wall oven it may be across from it instead, and for a microwave or wall oven above or below it. It is worked out from the plan, never entered, and beside an item runs along the front of the counter from it to the first thing that interrupts it.
_Avoid_: Landing zone, landing space, prep area

**Walkway**:
The widest way through the floor of the Proposed Plan from a door or cased opening to another one, or to the front of a sink, range, cooktop or fridge. It is worked out from the plan, never drawn. A work aisle is something else: the floor between two fronts that face each other.
_Avoid_: Path, passage, aisle, traffic lane

## Running the Project

**Overview**:
The screen that shows how a whole Project stands: Start here, the steps of a Project in order, then what Needs attention, the main figures of its Budget, Tasks, Purchases and Permits, and what is Coming up. Start here opens and closes, and is open at first only while the Project has no Changes, Tasks, Purchases, Quotes, Permits, Payments or Warranties. A Project opens on it. It is only to read, is worked out from the Project, and is not part of the Project Packet.
_Avoid_: Dashboard, home, summary

**Coming up**:
The Tasks that start, the Punch Items to fix by a date, the Purchases expected and the open Selections to decide by in the next 14 days, counting from today on the device, after anything **overdue**: a Task not done by its planned end (or its start, if it has no end), a Punch Item still open after its Fix by date, a Purchase ordered but not delivered by the date it was expected, or a Selection still open after its Decide-by date. A Selection whose Purchase is ordered or delivered is not listed. A Warranty is listed from 30 days before it ends through its last day, and is never overdue; one whose Purchase is returned or gone, or whose Quote is not accepted, is not listed.
_Avoid_: Schedule, agenda, late

**Project Packet**:
One read-only document holding the whole Project: its three plans, the Elevations of its Proposed Plan that have something on them (for a side of an Island Group: a Front, an Appliance's front, a Utility Point of its own, or a Countertop reaching further past it than the Overhang), the Hookups and cutouts of its Appliances and Fixtures, Cabinet Lines, Tasks and their Timeline, Subcontractors, Selections with their options, Purchases, Warranties, Permits and Budget, and a list of its Attachments, though not the files themselves. It is for the Owner-Builder's own use, so it is always complete, and it always shows the Project as it stands now.
_Avoid_: Report, binder, export, summary

**Task**:
One unit of work in the Project, done by one Trade in one Phase. Most Tasks are generated from a Change and stay linked to it; the Owner-Builder can also add Tasks by hand.
_Avoid_: Job, step, to-do, work item

**Punch Item**:
A Task for a small fix still owed near the end of the Project, such as a door that rubs or a missing filler. The Owner-Builder adds it by hand, and it never comes from a Change. It is always in the finish Phase, is either open or done, and may have a date to fix it by. It may name the Plan Elements and Spaces of the Proposed Plan it is about. It is owed under work already agreed, so no Quote covers it. The **punch list** is all of them.
_Avoid_: Snag, defect, touch-up, to-do

**Timeline**:
A drawing of the Project's Tasks by date, less its Punch Items: a bar for each Task from its planned start to its planned end, grouped by Phase, with today and the date each Purchase is expected marked. It is only to read, is worked out from the Tasks and Purchases, and is another way to see the Tasks screen. The Project Packet has one of all these Tasks, once any has a date.
_Avoid_: Gantt chart, schedule, calendar

**Orphaned Task**:
A Task whose Change no longer exists because the Owner-Builder edited the Proposed Plan. It is flagged for the Owner-Builder to keep or discard, never silently deleted.

**Waits on**:
What one Task does to another that should end before it starts, such as Close up waiting on Inspection. Generated Tasks start out waiting on the ones before them; the Owner-Builder can add or remove any of these links. A Task that starts too early for one it waits on gets a warning, never a refusal, and Tasks never wait on each other in a loop. It is about order only: a Task that is stuck is Blocked, which is a status.
_Avoid_: Blocked by, depends on, dependency, predecessor, after

**Trade**:
A kind of skilled work, such as plumber, electrician, HVAC, framer, drywall, cabinet installer, countertop fabricator, tile setter, flooring or engineer. The Owner-Builder can be the Trade for a Task they do themselves.
_Avoid_: Sub (for the kind of work), contractor

**Phase**:
A stage of the Project that Tasks are grouped into, in order, such as planning, demo, rough-in, inspection, close-up, install and finish.
_Avoid_: Stage, step, milestone

**Subcontractor**:
A person or company the Owner-Builder hires to do Tasks, working in one or more Trades.
_Avoid_: Sub, contractor, vendor, worker

**Quote**:
A Subcontractor's priced offer to do a specific set of Tasks. The Owner-Builder accepts at most one Quote for any given Task.
_Avoid_: Bid, estimate, proposal

**Purchase**:
A buyable item the Project needs, such as a cabinet, countertop, backsplash, appliance, fixture or flooring, tracked from needed through ordered to delivered. Each comes from a Change that adds or replaces something, or from a Selection tied to no Change, such as one for paint. It may be covered by a Quote when the Subcontractor supplies it. Small materials such as wire, pipe and drywall are not Purchases.
_Avoid_: Order, material, line item

**Warranty**:
A promise by a supplier, manufacturer or Subcontractor to put right a Purchase, or the work of an accepted Quote, for a set time or for its lifetime. A Purchase or Quote may have several, such as one for parts and a longer one for a compressor. It starts on the date the Owner-Builder gives, or else the day its Purchase was delivered; without either it has not started. It stays with the Project until the Owner-Builder deletes it, even if what it covers is returned or gone.
_Avoid_: Guarantee, coverage, service plan

**Selection**:
One decision about what to buy, such as "Faucet" or "Cabinet hardware", with the options the Owner-Builder is comparing and at most one of them chosen. It is for exactly one Purchase, and a Purchase has at most one: the Purchase of an added or replaced Plan Element, or else one of its own, for a finish that is on no plan, such as paint. Cabinets are compared by Cabinet Line instead. Choosing an option prices the Purchase and never touches a plan. A Selection whose Change is gone is kept, and marked as no longer on the plan, until the Owner-Builder deletes it. One with a Purchase of its own takes that Purchase with it when deleted, unless it is ordered or delivered.
_Avoid_: Choice, pick, finish (what a Cabinet looks like, or a Phase)

**Decide-by date**:
The last day to choose an option of an open Selection and still have any of them arrive in time: the day it is needed less the longest Lead Time among its options. It is needed when the first Task that installs it is planned to start, or on the date the Owner-Builder gives instead, which is the only one a Selection tied to no Change can have. Without a day needed or a Lead Time there is none.
_Avoid_: Deadline, due date, order-by date

**Lead Time**:
How long a Purchase takes to arrive once ordered.

**Permit**:
Approval from the local building authority to carry out a set of Changes: building, plumbing, electrical or mechanical. The app suggests which Changes likely need one; the Owner-Builder decides.

**Inspection**:
A Task in which the building authority checks work under a Permit, with a result of pending, passed or failed. An Inspection is a gate: close-up Tasks covering the same Changes should not start until it passes; the app warns but does not prevent it.
_Avoid_: Check, review, sign-off

**Attachment**:
A photo or PDF the Owner-Builder keeps with a Task, Permit, Inspection, Quote, Purchase, Payment or Warranty, such as an approval, a receipt or a photo of a wall before close-up. It stays with the Project until the Owner-Builder deletes it, even if what it was attached to is gone.
_Avoid_: Document, file, upload

**Needs attention**:
Anything in the Project with something wrong that the Owner-Builder should look at. The serious ones are a done Task, accepted Quote or ordered Purchase whose Change has since changed or gone, an ordered Purchase whose Selection was deleted, and a failed Inspection. The less serious are a Task scheduled too early (out of Phase order, before a Task it Waits on ends, before its Purchase is delivered, or before its rough-in Inspection has passed), an Orphaned Task, a Blocked Task, a Permit suggestion not decided on, and a Clearance Warning or Hookup Warning that is not accepted. It is worked out from the Project, never entered.
_Avoid_: Issue, alert, error

## Money

**Budget**:
The Project's expected cost (accepted Quotes, Purchase prices, quantity costs, Permit fees and Allowances, plus Contingency) set against its actual cost (Payments). It is derived, never typed in, and rolls up per Change.
_Avoid_: Estimate, cost sheet

**Comparison**:
Two Projects' Budgets set side by side, with what each Plan Element's Changes cost in both and the difference. Usually a Project and its Duplicate. It is only to read, and is worked out from the two Projects.
_Avoid_: Version, diff

**Allowance**:
A rough placeholder cost the Owner-Builder sets for a Change, or for a Selection that has a Purchase of its own, before any Quote or Purchase price exists. It is superseded once a real price arrives, an accepted Quote covers the Selection's Purchase, or the Change has a quantity cost, and counts again if that goes away.
_Avoid_: Placeholder, guess

**Not priced**:
Said of a Change that no accepted Quote covers and that has no Purchase price, quantity cost or Allowance, so the Budget counts nothing for its work. A Permit fee alone doesn't price it. An Allowance of 0 does: it says the Change is free. A SKU is not priced when its Cabinet Line gives it no price.
_Avoid_: Unpriced, missing cost, free

**Unit Price**:
What one square foot of a Countertop, Backsplash or Flooring material costs, such as $65 for quartz. It belongs to the material, so everything of that kind in the same material shares it; a Countertop's, a Backsplash's and a Flooring's are separate even if their materials have the same name. A Backsplash's area leaves out any part an Opening overlaps. An added or replaced Countertop's, Backsplash's or Flooring's area times its Unit Price is its **quantity cost**: part of the Budget's expected cost until its Purchase has a price or an accepted Quote covers it, and never a price itself.
_Avoid_: Rate, price list, square foot price

**Contingency**:
A percentage of the expected cost held back for surprises.
_Avoid_: Buffer, reserve

**Payment**:
Money actually paid to a Subcontractor, supplier or building authority against a Quote, Purchase or Permit, such as a deposit or progress payment.
_Avoid_: Expense, transaction, invoice
