import { Note, To } from './helpParts.tsx'
import { Link } from './router.ts'

// Help for the screens that list rather than draw.

export const CabinetsHelp = () => (
  <>
    <p>
      Cabinets is where you compare what your new Cabinets cost from different companies. Each Cabinet you add or replace on the <To screen="proposed" /> has a row.
    </p>
    <p>
      A row starts with the Cabinet's name, <Link href="/help/existing#cabinet-code">Cabinet Code</Link>, width and height. <b>Finish</b> is blank if you haven't typed one. Small text under it, such as “inside: maple”, is the <Link href="/help/existing#inside-finish">Inside finish</Link>, if you typed that. <b>Finished sides</b> says “Left”, “Right” or “Left and
      right”, <Link href="/help/existing#finished-sides">as you face its front</Link>, or is blank for neither. To correct one of those, edit the Cabinet on the plan.
    </p>
    <p>
      If you set a number of <Link href="/help/existing#shelves">shelves</Link> behind a Cabinet's doors, or it has <Link href="/help/existing#roll-out-trays">roll-out trays</Link>, small text under its name says how many in all, such as “3 shelves, 4 roll-out trays”. Shelves you set no number for aren't counted. Once you've added a Cabinet Line, the <To screen="packet" /> says so too.
    </p>
    <p>
      To find a Cabinet in a long list, <Link href="/help/start#filters">search</Link> for its name, its Finish, its Inside finish, its Finished Sides, its Cabinet Code, a SKU or a word in its Notes.
    </p>

    <h2 id="write-notes-while-you-compare">Write Notes while you compare</h2>
    <p>
      Type a reminder under <b>Notes</b>, such as “ask about soft-close”. <kbd>Enter</kbd> starts a new line, and the note is saved when you press <kbd>Tab</kbd> or click elsewhere.
    </p>
    <p>
      These are the same <Link href="/help/existing#cabinet-notes">Notes</Link> as in the Cabinet's panel on the <To screen="proposed" />, so if you change them in one place, they change in the other. Once you've added a Cabinet Line,
      the <To screen="packet" /> has them too, in small print under the Cabinet's name in each one. Notes on a Cabinet you're keeping are only on the plan.
    </p>

    <h2 id="add-a-cabinet-line">Add a Cabinet Line</h2>
    <p>A Cabinet Line is one company's cabinets in one style. Two styles from the same company are two Cabinet Lines.</p>
    <ol>
      <li>At the foot of the page, type the <b>Company</b> and the <b>Style</b>.</li>
      <li>Press <b>Add Cabinet Line</b>. It gets columns of its own, beside any others. If they don't all fit, the table scrolls sideways.</li>
    </ol>
    <p>To correct a company or style, type over it at the top of its columns. You can't leave either one empty.</p>

    <h2 id="fill-in-the-prices">Fill in the prices</h2>
    <ol>
      <li>Type the <b>SKU</b>, the company's own code for the Cabinet, such as “HH-W3030”. You can't fill in the link and price fields before it.</li>
      <li>If you like, paste the address of the company's page for it under <b>Link</b>. See <Link href="/help/cabinets#sku-link">below</Link>.</li>
      <li>Type its <b>List price ($)</b> and, if there is one, its <b>Sale price ($)</b>.</li>
      <li>If the company doesn't make that Cabinet, tick <b>Not supplied</b> instead.</li>
    </ol>
    <p>A SKU isn't the same as a <Link href="/help/existing#cabinet-code">Cabinet Code</Link>, which stays the same whoever makes the Cabinet.</p>
    <Note>
      Prices and links belong to the SKU. If you type the same SKU for another Cabinet in that Cabinet Line, they fill in by themselves. If you change one, it changes for every Cabinet with that SKU.
    </Note>

    <h2 id="stock-length">Price molding by the stock length</h2>
    <p>
      <Link href="/help/existing#moldings">Molding</Link> is sold in stock lengths, so its prices are for one length.
    </p>
    <ol>
      <li>Type the <b>SKU</b> first.</li>
      <li>If the company doesn't sell it 96" long, type over the 96" and press <kbd>Enter</kbd>. The stock length belongs to the SKU, as its prices do. If you type something that isn't a length, the old one comes back.</li>
    </ol>
    <p>
      Under the SKU you'll see the molding's total length with miters and how many stock lengths that takes, such as “126" · 2 × 96"”. Its <b>Width</b> is that total too.
    </p>
    <p>
      The app works out the count from how the lines can be cut. A line that fits is cut in one piece, and what's left over is used for the molding's other lines. Only a line longer than the stock length is joined. So with 96" lengths,
      three 60" lines take 3, but 72", 12" and 12" take 1.
    </p>
    <p>The count doesn't share offcuts between moldings or add anything for saw cuts and mistakes, so buy extra if you need it.</p>
    <p>
      The totals use the price times the count, and so does the price on <To screen="purchases" /> if you choose the Cabinet Line. If you type a price on <To screen="purchases" /> yourself, it's for all of the molding.
    </p>

    <h2 id="sku-link">Link a SKU to the company's page</h2>
    <ol>
      <li>Type or paste the page's address under <b>Link</b>. You can leave out “https://”.</li>
      <li>Press <kbd>Enter</kbd> or click elsewhere. In place of the field you get <b>Open</b>, which opens the page in a new tab, and <b>Edit</b>.</li>
      <li>To change the address, press <b>Edit</b> and type over it. To take the link away, empty the field.</li>
    </ol>
    <p>
      You can use only web addresses, which start with http or https. For anything else the link stays as it was, and you'll see a message such as <b>“Link not changed: “abc” can't be used here. Type an http or https address.”</b>
    </p>
    <p>
      If you choose the Cabinet Line, the link is on <To screen="purchases" /> too. In the <To screen="packet" /> the SKU itself is the link. When you print this page, the links are left out. A Cabinet marked <b>Not supplied</b> shows no
      link, but it comes back if you take the tick away.
    </p>

    <h2 id="compare-the-totals">Compare the totals</h2>
    <p>The last row adds up each Cabinet Line in two ways:</p>
    <ul>
      <li><b>“list”</b> is the total at list prices.</li>
      <li><b>“to pay”</b> is what you would pay: the sale price or, without one, the list price.</li>
    </ul>
    <p>A Cabinet with only a sale price counts at that in both.</p>
    <p>
      If a total leaves something out, it says so, such as “2 Cabinets not priced, 1 not supplied”. Check that before you compare.
    </p>
    <p>
      Totals are before tax and shipping. They cover Cabinets only, including the <Link href="/help/existing#end-panels">End Panels</Link> and <Link href="/help/existing#moldings">moldings</Link> on the plan. Fillers and anything else not on the plan are not in them.
    </p>

    <h2 id="choose-a-cabinet-line">Choose a Cabinet Line</h2>
    <p>
      Press <b>Choose</b> above its columns. It's then marked <b>Chosen</b> and is the one for the whole kitchen, in place of any other.
    </p>
    <p>
      On <To screen="purchases" />, each Cabinet you gave a SKU takes that SKU, with the company, style and price to pay. The <To screen="budget" /> counts that price. If you change a price here, they follow.
    </p>
    <p>Press <b>Un-choose</b> to go back to none.</p>
    <Note>An item you have already ordered keeps the values it was ordered with, whatever you change or choose here.</Note>

    <h2 id="delete-a-cabinet-line">Delete a Cabinet Line</h2>
    <p>Press <b>Delete</b> above its columns. Its SKUs, links and prices go with it. You aren't asked to confirm, but you can press <b>Undo</b>.</p>
  </>
)

export const TasksHelp = () => (
  <>
    <p>
      Tasks is your list of the work to be done, in order. Each Task is one piece of work for one Trade. A Trade is a kind of skilled work, such as Plumber or Drywall.
    </p>
    <p>
      Tasks are grouped by Phase, the part of the Project they belong to: Planning, Demo, Rough-in, Inspection, Close-up, Install and Finish. You can <Link href="/help/start#filters">search and filter</Link> them by Trade, status or Subcontractor, or see only those
      that need attention.
    </p>

    <h2 id="where-tasks-come-from">Where Tasks come from</h2>
    <p>Each Change on the <To screen="proposed" /> makes the Tasks it needs. For example:</p>
    <ul>
      <li><b>Remove a Wall</b>, and you get “Remove Wall”, “Close up” and “Finish”. If it's load-bearing, you also get a structural engineer, a Permit and new framing.</li>
      <li><b>Modify a Wall</b>, such as by cutting it down, and you get “Change Wall”, “Close up” and “Finish”. If it's load-bearing, you also get a structural engineer, a Permit and an Inspection.</li>
    </ul>
    <p>Each Permit you record adds its three Inspections. Until you have a Change, the page says “No Tasks yet”.</p>

    <h2 id="schedule">Schedule a Task and track it</h2>
    <p>
      You can change everything in a Task's row except its name, right where it is. The row looks like plain text until you point at it, and then a box appears around each field. On a touch screen, look for a light line under each field instead. On
      a phone or in a narrow window, each Task is a card with its fields labelled.
    </p>
    <ul>
      <li><b>Phase and Trade:</b> if the app chose the wrong one, choose another. If you change the Phase, the Task moves to that Phase's group.</li>
      <li><b>Status:</b> change it as the work goes on. It can be <b>Not started</b>, <b>In progress</b>, <b>Blocked</b> (something is holding it up) or <b>Done</b>.</li>
      <li><b>Start</b> and <b>End:</b> choose the Task's dates. One you haven't chosen reads <b>Set date</b>. Within a Phase, Tasks are listed by start date.</li>
    </ul>
    <p>
      If a Task has both dates and you change its start, its end moves by as many days, so the Task takes as long as before. To make it longer or shorter, change its end.
    </p>

    <h2 id="waits">Say what a Task waits on</h2>
    <p>
      Under each Task's name is what it <b>Waits on</b>: the Tasks that should end before it starts. The app fills in the obvious ones. Each Task of a Change waits on the one before it. Once a <To screen="permits" /> entry covers a Change, its
      rough-in Inspection waits on that Change's rough-in, and the close-up waits on that Inspection.
    </p>
    <ul>
      <li>
        <b>To add one</b>, press <b>Add</b> under the Task's name and choose the other Task. One from another Change is listed with its Change, such as “Close up for Remove Wall (Kitchen)”. If a Task already waits on this one, even through
        others, it isn't listed, because then neither could start.
      </li>
      <li><b>To remove one</b>, press the <b>×</b> beside it. If the app filled it in, it won't come back.</li>
    </ul>
    <p>
      If you delete a Task, those that waited on it now wait on whatever it waited on. <Link href="/help/tasks#punch-items">Punch Items</Link> wait on nothing, and nothing waits on them.
    </p>

    <h2 id="move-waiting">Move the Tasks that wait on one</h2>
    <p>
      When you move a Task's end, a box at the foot of the window offers to move the Tasks that wait on it: “2 Tasks wait on this. Move them 5 days later too?” If the Task has no end, moving its start does the same. Your own change is already saved.
    </p>
    <ul>
      <li>
        <b>Move them</b> moves each one by that many days, earlier or later, then the Tasks that wait on those, and so on down the line. Weekends count as days. One press of <b>Undo</b> puts them all back.
      </li>
      <li><b>Leave them</b> changes nothing else. The box also goes if you make another change instead.</li>
    </ul>
    <p>A Task that is In progress or Done stays where it is, but those that wait on it still move. The dates of your <To screen="purchases" /> never move.</p>
    <p>You won't get the offer when you set a date for the first time or clear one, or when none of the waiting Tasks has dates to move.</p>

    <h2 id="timeline">See the Tasks on a Timeline</h2>
    <p>
      Press <b>Timeline</b> at the top of the page to see the same Tasks by date, and <b>Table</b> to go back. Each Task has a bar from its start to its end, under its Phase, with its status in words beside its name.
    </p>
    <ul>
      <li><b>Colours</b> show the Task's status: grey for Not started, blue for In progress, red for Blocked and green for Done.</li>
      <li><b>A striped bar</b> is an Inspection of one of your <To screen="permits" />. Its result is beside its status, such as “Result: passed”.</li>
      <li><b>A diamond</b>, under <b>Purchases expected</b>, marks the day one of your <To screen="purchases" /> should arrive, if that is known.</li>
      <li><b>Lines</b> mark each Monday. A red one marked <b>Today</b> appears if today is among the dates shown.</li>
    </ul>
    <p>Point at a bar or a diamond to read its dates. On a phone, or if the work takes many months, scroll the chart sideways.</p>
    <p>
      A Task with only one date has a bar one day long. Those with neither are listed under <b>No dates</b>. If none has a date, it says “None of these Tasks has a date yet.” <Link href="/help/tasks#punch-items">Punch Items</Link> are never on the Timeline.
    </p>
    <p>
      You can't edit on the Timeline itself. To change a Task, click its bar, or move to it with <kbd>Tab</kbd> and press <kbd>Enter</kbd>, and the table opens at that Task. <Link href="/help/start#filters">Search and filters</Link> work on the Timeline's Tasks as they
      do in the table, but the Purchases always show.
    </p>
    <p>
      <b>Print</b> prints whichever one you're looking at. The Timeline takes one page on its side, however many Tasks there are. The <To screen="packet" /> has a Timeline of them all.
    </p>

    <h2 id="assign-a-subcontractor">Assign a Subcontractor</h2>
    <p>
      Under <b>Subcontractor</b>, where it says <b>Unassigned</b>, choose who does the Task. You're offered only Subcontractors who work in the Task's Trade, so record them on <To screen="subcontractors" /> first. When you accept a Quote there, its
      Tasks are assigned for you.
    </p>
    <p>Doing the work yourself? Choose the Trade Owner-Builder and leave the Task unassigned.</p>

    <h2 id="add-a-task-by-hand">Add a Task by hand</h2>
    <ol>
      <li>In the box below the Phases, type what is to be done, such as “Order dumpster”.</li>
      <li>Choose its Phase and Trade.</li>
      <li>Press <b>Add Task</b>.</li>
    </ol>

    <h2 id="punch-items">Keep a punch list</h2>
    <p>
      Near the end there are always small fixes still owed: a door that rubs, a missing filler, caulk. Record each one as a Punch Item under <b>Punch list</b>, at the foot of the page. A Punch Item is its own kind of Task. It's about work already
      agreed, so no Quote covers it.
    </p>
    <ol>
      <li>In the box under Punch list, describe the fix, and choose the Trade that owes it.</li>
      <li>If you like, choose the Subcontractor and a <b>Fix by</b> date. You're offered only Subcontractors of that Trade.</li>
      <li>To say where it is, press <b>About…</b> and tick each Space or item of the <To screen="proposed" /> it's about.</li>
      <li>Press <b>Add Punch Item</b>.</li>
    </ol>
    <p>
      In the <b>About…</b> list, something with no name or code of its own is listed by its kind and its Space, such as “Window 36" (Kitchen)”. A Cabinet, door or window also has its width, and a Wall its length. Any that are still alike are
      numbered, such as “Outlet (Kitchen) #2”.
    </p>
    <p>Once it's on the list:</p>
    <ul>
      <li>You can change everything in its row where it is, even the description. Press what it's about to tick or untick more.</li>
      <li>Tick <b>Done</b> once it's fixed, and untick it if it wasn't after all.</li>
      <li>Open ones come first, by Fix by date, then those that are done. The status filter counts an open one as Not started.</li>
      <li>If you remove an item from the Proposed Plan, the Punch Item stays but no longer lists that item. Bring the item back and it's listed again.</li>
    </ul>
    <p>
      A Subcontractor's open Punch Items are on the sheet you <Link href="/help/subcontractors#print-tasks">print for them</Link>. The <To screen="budget" /> also reminds you of them when you record a Payment to that Subcontractor.
    </p>

    <h2 id="delete-a-task">Delete a Task</h2>
    <p>Press <b>Delete</b>. You aren't asked to confirm, but <b>Undo</b> brings the Task back until you leave the screen.</p>
    <Note>If you delete a Task that was made from a Change, the app doesn't make it again. To get it back later, add it by hand.</Note>

    <h2 id="orphaned">When a Task's Change is gone</h2>
    <p>
      If you undo a Change on the Proposed Plan, its Tasks go too. But if you'd already edited one, it stays, so you don't lose what you recorded. It says <b>“Orphaned: its Change is gone.”</b> and you decide what happens to it:
    </p>
    <ul>
      <li><b>Keep</b> makes it a Task in its own right, with whatever it waits on and whatever waits on it.</li>
      <li><b>Discard</b> deletes it.</li>
    </ul>

    <h2 id="warnings">What the warnings mean</h2>
    <p>A warning never stops you. It stays under the Task's name until you put right what it points out.</p>
    <ul>
      <li>
        <b>“Starts before Plumber rough-in ends, which it waits on.”</b> (It says “starts” if that Task has no end.) Start this Task later. If it doesn't need to <Link href="/help/tasks#waits">wait</Link>, press the <b>×</b> beside the other Task under its name.
        Starting on the day the other ends is fine.
      </li>
      <li><b>“Starts before Remove Wall (Demo).”</b> An earlier Phase of the same Change starts later than this Task, though this Task doesn't wait on it directly. Change one of the two dates.</li>
      <li>
        <b>“Starts before its Sink is expected (2027-03-21).”</b> The item won't be here in time. Start later, or correct its dates on <To screen="purchases" />. Once it arrives, set it to Delivered there.
      </li>
      <li>
        <b>“Starts before the rough-in inspection of its Building Permit has passed.”</b> Walls must stay open until the inspector has seen what's inside them. Schedule this Task after the rough-in inspection. Once that passes, record it on{' '}
        <To screen="permits" />. If you deleted the Inspection's Task, this warning stays, so bring the Task back with Undo.
      </li>
      <li>
        <b>“Its accepted Quote is from Ann.”</b> You accepted one Subcontractor's Quote for this Task, but the Task is assigned to someone else or to nobody. Assign the one named, or withdraw the Quote on <To screen="subcontractors" />.
      </li>
      <li>
        <b>“Done, but its Change has changed since: this work may be wrong now.”</b> (Or “has gone since”.) After the work was done, you edited the Proposed Plan or changed a Cabinet's Cabinet Code. Check the work. If it's fine, set the status to
        something else and then back to Done. If it isn't, set it to Not started. If its Change is gone, press Keep or Discard.
      </li>
    </ul>
    <p>An Inspection's Task also shows its result and notes, which you record on <To screen="permits" />.</p>
    <p>To keep a photo or PDF with a Task, press the paperclip beside its name. See <Link href="/help/attachments#attach">attaching a photo or PDF</Link>.</p>
  </>
)

export const SubcontractorsHelp = () => (
  <>
    <p>
      Subcontractors is where you keep the people and companies you might hire, compare what they would charge, and settle who gets the work. You can <Link href="/help/start#filters">search</Link> them by name or contact, or show only one Trade. The Quotes
      below stay as they are.
    </p>

    <h2 id="record-a-subcontractor">Record a Subcontractor</h2>
    <ol>
      <li>Type their name, and their phone number or email if you have it.</li>
      <li>Tick every Trade they work in. This decides which <To screen="tasks" /> you can assign to them.</li>
      <li>Press <b>Add Subcontractor</b>. The button works once there is a name and at least one Trade.</li>
    </ol>
    <Note>You can't edit or delete a Subcontractor or a Quote later. If you make a mistake, press Undo before you leave the screen.</Note>

    <h2 id="record-a-quote">Record a Quote</h2>
    <p>A Quote is a Subcontractor's price for a set of Tasks.</p>
    <ol>
      <li>Under Quotes, choose who the <b>Quote is from</b> and type the <b>Price ($)</b>.</li>
      <li>Under <b>Tasks covered</b>, tick each Task the price includes. If two Tasks have the same name, the Phase in brackets tells them apart.</li>
      <li>Press <b>Add Quote</b>. The button works once all three are filled in.</li>
    </ol>
    <p>You won't find <Link href="/help/tasks#punch-items">Punch Items</Link> among the Tasks, because they're fixes to work already agreed.</p>

    <h2 id="compare-quotes-and-accept-one">Compare Quotes and accept one</h2>
    <p>
      Quotes for exactly the same Tasks stand side by side under one heading, “Covers…”. Tick the same Tasks for each rival, or they won't line up. If there are too many to fit, they scroll sideways.
    </p>
    <p>
      Press <b>Accept</b> on the one you choose. It's marked <b>Accepted</b>, its Subcontractor is assigned to all its Tasks, and its price goes into the <To screen="budget" />.
    </p>
    <ul>
      <li>
        <b>“Bob's accepted Quote already covers Close up.”</b> Another accepted Quote includes one of these Tasks, and you can't pay twice for the same work. Withdraw that Quote first.
      </li>
      <li><b>“a Task that no longer exists”</b>, in a heading, is one whose Change went, or that you deleted, after you recorded the Quote.</li>
    </ul>

    <h2 id="change-your-mind">Change your mind</h2>
    <p>Press <b>Withdraw</b> on an accepted Quote. Its price leaves the Budget. Its Tasks stay assigned as they are, so change that on <To screen="tasks" /> if you need to.</p>

    <h2 id="when-a-quote-needs-another-look">When a Quote needs another look</h2>
    <p>
      <b>“Covers done work the Proposed Plan has since changed: renegotiate?”</b> means a Task in this accepted Quote was done, and then you edited its Change. Talk to the Subcontractor about the extra work. The note goes when you settle
      that Task on <To screen="tasks" />, as <Link href="/help/tasks#warnings">explained there</Link>.
    </p>

    <h2 id="print-tasks">Print one Subcontractor's Tasks</h2>
    <p>
      Press <b>Print Tasks</b> in their row. The sheet lists the Tasks assigned to them with dates and status, and no prices. If it says “No Tasks assigned.”, you haven't given them any yet.
    </p>
    <p>
      Below the Tasks is a <b>Punch list</b> of the <Link href="/help/tasks#punch-items">Punch Items</Link> they still owe. Each has a box to tick on paper, what it is about and when to fix it by.
    </p>
    <p>The <b>Print</b> button at the top prints this whole screen instead, Quotes included, with only the Subcontractors your filter shows.</p>

    <p>To keep the Subcontractor's own paperwork with a Quote, press the paperclip beside its name. See <Link href="/help/attachments#attach">attaching a photo or PDF</Link>.</p>
  </>
)

export const SelectionsHelp = () => (
  <>
    <p>
      Selections is where you compare the options for one thing you're buying, such as three faucets, side by side. The one you choose fills in its Purchase and its price in the <To screen="budget" />. Choosing never changes your plans.
    </p>
    <p>
      You can <Link href="/help/start#filters">search and filter</Link> Selections by status. One is <b>Open</b> until you choose an option, then <b>Chosen</b>.
    </p>

    <h2 id="add-a-selection-and-its-options">Add a Selection and its options</h2>
    <ol>
      <li>At the foot of the page, choose what it is for from the list. You'll see each Countertop, Backsplash, Appliance, Fixture or Flooring you add or replace on the <To screen="proposed" />.</li>
      <li>Press <b>Add Selection</b>.</li>
      <li>Type an option's name, such as a model, in the box under it and press <b>Add option</b>. Do the same for each of the others.</li>
      <li>Fill in what you know of each: its <b>Maker</b>, <b>Link</b>, <b>Price ($)</b>, <b>Lead Time (days)</b> and <b>Notes</b>. The price is for all of it, so for Flooring type the whole floor's.</li>
    </ol>
    <p>
      Each thing can have one Selection. Compare Cabinets on <To screen="cabinets" /> instead. For something you don't draw, see <Link href="/help/selections#off-plan">below</Link>.
    </p>
    <p>
      A Link must be a web address. Once there is one, <b>Open</b> shows the page in a new tab, and <b>Edit</b> changes the address. If it can't be used, a message says “Type an http or https address.” In the <To screen="packet" /> the
      option's name is the link. When you print this page, the links are left out.
    </p>

    <h2 id="off-plan">Add one for paint, hardware or light fittings</h2>
    <ol>
      <li>In the list at the foot of the page, choose <b>Something on no plan</b>.</li>
      <li>Type a name, such as “Cabinet hardware”.</li>
      <li>Press <b>Add Selection</b>, then add and choose options as for any other.</li>
    </ol>
    <p>It has one Purchase of its own on <To screen="purchases" />, for the whole lot, which is Needed from the start. A few things work differently from a Selection for something on the plan:</p>
    <ul>
      <li>
        <b>Allowance ($)</b> is a rough cost you can type here. It counts as Expected in the <To screen="budget" /> until the Purchase has a price, or an accepted Quote covers it. Only these Selections have an Allowance here. For anything
        on the plan, type it on the Budget.
      </li>
      <li><b>Needed by</b> is a date you set yourself, because no Task installs it. You need it to get a Decide-by date.</li>
      <li>In the Budget, its cost and Payments are under <b>Not tied to a Change</b>.</li>
    </ul>

    <h2 id="choose-one">Choose one</h2>
    <p>
      Press <b>Choose</b> beside an option. It takes the place of any other.
    </p>
    <p>
      On <To screen="purchases" />, its name, maker, price, link and Lead Time show in grey as the Item, Supplier, Price, link and Lead Time. Anything you typed there yourself stays. <b>Un-choose</b> goes back to none.
    </p>
    <ul>
      <li>If you typed a price on <To screen="purchases" />, it counts instead, and the Selection says so: “The price typed on its Purchase, $300.00, counts instead of the chosen option's, $320.00.”</li>
      <li>Once the Purchase is ordered, it keeps the values it was ordered with, whatever you choose here. The Selection says that too.</li>
      <li>If the option you choose has no price yet, an Allowance or a <Link href="/help/purchases#unit-prices">Unit Price</Link> still counts until it does.</li>
    </ul>

    <h2 id="decide-by">Know when to decide by</h2>
    <p>
      <b>Decide by</b> is the last day to choose and still have any of the options arrive in time. It's the day the thing is needed, less the longest Lead Time among the options. If it's needed March 30, with Lead Times of 5, 14 and 42
      days, decide by February 16.
    </p>
    <p>
      The day it's needed is the day the first of the <To screen="tasks" /> that install it starts, which shows under <b>Needed by</b>. Set a date there to use your own, and clear it to go back.
    </p>
    <p>
      If there's no Decide-by date, it says what is missing: “no needed-by date”, “no option has a Lead Time”, or both.
    </p>
    <p>
      From 14 days before, an open Selection is under <b>Coming up</b> on the <To screen="overview" />, and in red once the day has passed. It goes when you choose an option or order the Purchase.
    </p>

    <h2 id="remove-a-selection-or-an-option">Remove a Selection or an option</h2>
    <p>
      To remove an option, press <b>Delete</b> beside it. If it was the chosen one, no option is chosen any more. To remove the whole Selection, press <b>Delete</b> in the row with the Decide-by date. <b>Undo</b> brings either back.
    </p>
    <p>What happens to the Purchase depends on what the Selection was for:</p>
    <ul>
      <li><b>Something on the plan:</b> the Purchase stays, without the grey values unless it is already ordered.</li>
      <li>
        <b>Something on no plan:</b> the Purchase goes too. But if it's Ordered or Delivered, it stays on <To screen="purchases" />, marked “Its Selection was deleted since it was ordered: cancel or return it?” Payments you recorded for it
        still count as paid.
      </li>
    </ul>

    <h2 id="when-the-thing-itself-leaves-the-plan">When the thing itself leaves the plan</h2>
    <p>
      If you take the thing off the <To screen="proposed" />, its Selection stays here, marked “No longer on the plan: its Change is gone.” It adds nothing to the Budget. Delete it if you don't need it.
    </p>
    <p>
      The Selection works again if you press <b>Undo</b> on the plan before you leave it. It also works again if you had replaced something, and replace the same thing again. Anything you add afresh needs a Selection of its own.
    </p>
  </>
)

export const PurchasesHelp = () => (
  <>
    <p>
      Purchases is everything you need to buy, with its price and where it has got to, so that each item is there when it's time to install it. You can <Link href="/help/start#filters">search and filter</Link> them by status, or see only those that need
      attention.
    </p>

    <h2 id="where-purchases-come-from">Where Purchases come from</h2>
    <p>
      Each Cabinet, Countertop, Backsplash, Appliance, Fixture or Flooring you add or replace on the <To screen="proposed" /> makes a Purchase. So does a <Link href="/help/selections#off-plan">Selection for something on no plan</Link>, such as paint. Until there
      is something to buy, the page says so.
    </p>
    <p>You can't add a Purchase here by hand. Small materials, such as pipe, wire and drywall, are not listed.</p>
    <p>
      A Cabinet with a <Link href="/help/existing#cabinet-code">Cabinet Code</Link> is listed with it, such as “Base B24”. An Appliance or sink with a <Link href="/help/existing#cutout">cutout</Link> has it under its name, such as “Cutout: 28 1/2" wide, 20 1/2" deep”.
    </p>

    <h2 id="follow-an-item-from-needed-to-delivered">Follow an item from needed to delivered</h2>
    <ol>
      <li>When you have chosen it, fill in <b>Item (model/SKU)</b>, <b>Supplier</b> and <b>Price ($)</b>. The price goes into the <To screen="budget" />. To compare a few first, use <To screen="selections" />.</li>
      <li>When you order it, change its Status from <b>Needed</b> to <b>Ordered</b> and fill in the order date under <b>Ordered</b>.</li>
      <li>
        Type its <b>Lead Time (days)</b>: how long the supplier needs from order to delivery. The app adds it to the order date and shows “due” with the day. If the supplier gives you a date, put it under <b>Expected</b>, and the app uses
        that instead.
      </li>
      <li>When it arrives, set its Status to <b>Delivered</b> and fill in the date under <b>Delivered</b>.</li>
      <li>If you send it back, set its Status to <b>Returned</b>.</li>
    </ol>
    <p>
      You type straight into an item's row. A box appears around each field when you point at it. On a touch screen, look for a light line under it instead. A field you haven't filled in shows a dash, or <b>Set date</b>. On a phone or in a
      narrow window, each item is a card with its fields labelled.
    </p>
    <p>The app checks the expected date against your <To screen="tasks" />. A Task that installs the item too early gets a warning.</p>
    <Note>
      The dates don't change the Status, and the Status doesn't fill in the dates. A returned item's price still counts in the Budget while its Change or Selection is there. If you got your money back, clear the price, or type 0 over a grey
      one.
    </Note>

    <h2 id="when-you-have-chosen-a-cabinet-line">When you have chosen a Cabinet Line</h2>
    <p>
      A Cabinet's Item, Supplier and Price show in grey what the Cabinet Line chosen on <To screen="cabinets" /> says, and the Budget counts that price. Type over one to use your own. Empty the field to go back to the grey one.
    </p>
    <p>
      Once the item is no longer Needed, the grey values stay as they were when you ordered it. Set it back to Needed and they follow the chosen Cabinet Line again.
    </p>
    <p>
      If you gave the SKU a <Link href="/help/cabinets#sku-link">link</Link> on <To screen="cabinets" />, you'll see <b>Open</b> beside or under the grey Item. It opens the company's page in a new tab, so you can go straight there to order.
    </p>
    <ul>
      <li>You can't type or change the link here. Like the grey values, it stays as it was when you ordered.</li>
      <li>An Item you typed yourself has no link. Empty the field to have it back.</li>
      <li>In the <To screen="packet" /> the Item itself is the link. When you print this page, the links are left out.</li>
    </ul>

    <h2 id="when-you-have-chosen-an-option-on-selections">When you have chosen an option on Selections</h2>
    <p>
      The Purchase of anything but a Cabinet can have a <Link href="/help/selections">Selection</Link>. The option you choose there fills in the Item, Supplier, Price, link and Lead Time in grey. They work as a Cabinet Line's do: type over one to use
      your own, and they stay as they were once you order.
    </p>

    <h2 id="unit-prices">Price a Countertop, Backsplash or Flooring by the square foot</h2>
    <p>
      <b>Unit Prices</b>, below the list, has a row for each material among the Countertops, Backsplashes and Flooring you are buying, with its <b>Total area</b> on the <To screen="proposed" />.
    </p>
    <ol>
      <li>Give each Countertop and Backsplash its Material on the <To screen="proposed" />. Those without one are listed as “no material set” and can't be priced this way.</li>
      <li>Type what a square foot costs under <b>Unit Price ($ / sq ft)</b>. The cost shows in grey under <b>Price ($)</b>, with the sum below it, such as “42.5 sq ft × $65.00”.</li>
      <li>When you know the real price, type it over the grey one. Empty the field to go back to the grey one.</li>
    </ol>
    <p>The grey cost counts as Expected in the <To screen="budget" />. It follows the plan and the Unit Price, even after you order.</p>
    <ul>
      <li>
        <b>What shares a Unit Price:</b> everything of that kind in the same material, whatever its capitals. A Countertop's, a Backsplash's and a Flooring's are separate.
      </li>
      <li>
        <b>What the area is:</b> the whole outline, a Countertop's Overhang included. Nothing is taken off for sinks, cooktops or Cabinets, and nothing is added for waste. A Backsplash's is its width times its height, less any part a door
        or window in its Wall overlaps.
      </li>
      <li>
        <b>To remove a Unit Price,</b> empty it. If you stop using a material its row goes, but its Unit Price is there again when the material is.
      </li>
    </ul>
    <Note>
      Only a Countertop, Backsplash or Flooring you add or replace gets a cost. Giving a new material to one you are keeping is a Modify, which buys nothing. If you're buying a new one, such as new tile, use <b>Replace</b> on
      the <To screen="proposed" /> instead.
    </Note>

    <h2 id="when-a-quote-includes-the-item">When a Quote includes the item</h2>
    <p>
      If a Subcontractor supplies the item within their price, choose that Quote under <b>Covered by Quote</b>. Once you accept the Quote on <To screen="subcontractors" />, the item's own price is left out of the Budget, so you don't count
      it twice. So is a cost from a <Link href="/help/purchases#unit-prices">Unit Price</Link>.
    </p>
    <p>A Quote you don't choose here, such as one only to install a Countertop, counts as well as the item's price.</p>

    <h2 id="when-you-edit-the-plan-after-ordering">When you edit the plan after ordering</h2>
    <p>If something you ordered may no longer be right, a red note under it asks you to cancel or return it. There are three:</p>
    <ul>
      <li><b>“Its Change has changed since it was ordered: cancel or return it?”</b> Check that the item still fits, then follow the steps under this list.</li>
      <li><b>“Its Change is gone since it was ordered: cancel or return it?”</b> You no longer need it. Once you have cancelled it or sent it back, set it to Returned, and it leaves the list.</li>
      <li><b>“Its Selection was deleted since it was ordered: cancel or return it?”</b> The same goes for something on no plan whose <Link href="/help/selections#off-plan">Selection</Link> you deleted.</li>
    </ul>
    <p>When the Change has changed:</p>
    <ul>
      <li>
        <b>If the item fits,</b> set its Status to Needed and then back to what it was. That also takes the grey values from the Cabinet Line chosen now. So if you have changed or chosen another since, type over them what you ordered.
      </li>
      <li><b>If it doesn't fit,</b> cancel the order and set it to Needed, or send the item back and set it to Returned.</li>
    </ul>
    <p>
      A Cabinet whose Cabinet Code you changed or cleared since may be the wrong one, so it gets this note too. Filling in a code that was blank gives no warning.
    </p>

    <p>To keep a receipt or photo with a Purchase, press the paperclip beside its name. See <Link href="/help/attachments#attach">attaching a photo or PDF</Link>.</p>
  </>
)

export const WarrantiesHelp = () => (
  <>
    <p>
      Warranties keeps the promises that came with what you bought and with your Subcontractors' work: who gave each one, what it covers and when it ends. One that is about to end shows on the <To screen="overview" />, so that you can claim
      in time.
    </p>
    <p>
      <Link href="/help/start#filters">Search</Link> finds one by what it is for, who gave it, its terms, or a mark such as “Returned”.
    </p>

    <h2 id="add-a-warranty">Add a Warranty</h2>
    <ol>
      <li>
        At the foot of the page, choose what it is for under <b>For…</b>. That can be any of your <To screen="purchases" /> that isn't returned, delivered or not. For work, it's a Quote you have accepted on <To screen="subcontractors" />.
      </li>
      <li>Set how long it lasts: a whole number of <b>Months</b> or <b>Years</b>, or <b>Lifetime</b>, which has no number.</li>
      <li>If you like, set its <b>Start</b> and type who it is <b>Given by</b> and its <b>Terms</b>, such as “parts only”. You can also fill these in later.</li>
      <li>Press <b>Add Warranty</b>.</li>
    </ol>
    <p>One item can have several, such as one year for parts and ten for the compressor. Add each by itself.</p>
    <p>
      To correct a Warranty, type over it in its row. The only thing you can't change is what it is for, so press <b>Delete</b> and add it again. You aren't asked to confirm, but you can press <b>Undo</b>.
    </p>

    <h2 id="when-it-starts">When it starts</h2>
    <ul>
      <li>
        <b>On a Purchase,</b> it starts on the <b>Delivered</b> date unless you set a Start. That date shows under the empty field as “from” and the day, and the Warranty follows it if you change it. Set a Start to use your own date
        instead, and clear it to go back.
      </li>
      <li><b>On a Quote,</b> it has no start until you set one, such as the day the work was finished.</li>
    </ul>

    <h2 id="when-it-ends">When it ends</h2>
    <p>
      <b>Ends</b> is the last day it covers: the same day of the month, that many months or years later. If that month is too short, it's the month's last day. So one month from January 31 ends on February 28, or 29 in a leap year. You may
      also see:
    </p>
    <ul>
      <li><b>Not started</b>: it has no start date yet.</li>
      <li><b>Lifetime</b>: it never ends.</li>
      <li><b>Ended</b>, below the date: its last day has passed.</li>
    </ul>
    <p>
      The soonest to end is first in the list, then those for a lifetime, those not started, and last those that have ended or have a mark. From 30 days before its last day, a Warranty is under <b>Coming up</b> on
      the <To screen="overview" />.
    </p>

    <h2 id="what-is-in-grey-and-the-marks">What is in grey, and the marks</h2>
    <p>Under <b>Given by</b>, the Purchase's Supplier or the Quote's Subcontractor shows in grey until you type someone else, such as the maker.</p>
    <p>A Warranty stays until you delete it, even if what it is for doesn't. Under its name it can then say:</p>
    <ul>
      <li><b>“Returned”</b>: its Purchase is set to Returned.</li>
      <li><b>“Quote not accepted”</b>: you withdrew the Quote.</li>
      <li><b>“No longer in the Project”</b>: its Purchase is gone, because you took the item off the plans or deleted its Selection.</li>
    </ul>
    <p>While it has one of these, it isn't under Coming up. The mark goes when the Purchase or Quote is back as it was.</p>
    <Note>This is only a record. What you pay for a Warranty doesn't go into the <To screen="budget" />.</Note>

    <p>To keep the warranty card or a receipt with a Warranty, press the paperclip beside its name. See <Link href="/help/attachments#attach">attaching a photo or PDF</Link>.</p>
  </>
)

export const PermitsHelp = () => (
  <>
    <p>
      A Permit is your building authority's permission to do certain work. This screen suggests where you may need one, and keeps each Permit you get with its dates, fee and Inspections. You can <Link href="/help/start#filters">search</Link> both together,
      or show only one type.
    </p>

    <h2 id="decide-on-the-suggestions">Decide on the suggestions</h2>
    <p>The app suggests a Permit when you do one of these:</p>
    <ul>
      <li>remove a Wall (Building)</li>
      <li>add or move a Utility Point (Plumbing, which includes gas, Electrical or Mechanical)</li>
      <li>change an outlet's, switch's or light's Volts or Amps (Electrical)</li>
    </ul>
    <p>For each one:</p>
    <ol>
      <li>Ask your building authority. The app doesn't know the local rules, so its suggestions are only a guide.</li>
      <li>Press <b>Needs one</b> or <b>Dismiss</b>. <b>Undecided</b> under Decision then becomes <b>Needs one</b> or <b>Dismissed</b>. Press the same button again to undo your choice.</li>
    </ol>

    <h2 id="record-a-permit">Record a Permit</h2>
    <ol>
      <li>At the foot of the page, choose the type and press <b>Add Permit</b>. It already covers the Changes of that type you marked “Needs one”, unless another Permit covers them.</li>
      <li>Under <b>Covers</b>, tick or untick Changes until it matches the real Permit. Only those you tick are printed.</li>
      <li>Fill in <b>Number</b>, the dates it was <b>Applied</b> for and <b>Issued</b>, when it <b>Expires</b>, and the <b>Fee ($)</b>. The fee goes into the <To screen="budget" />.</li>
    </ol>
    <p>If you picked the wrong <b>Type</b>, choose another. If a Change under Covers is marked <b>“(gone)”</b>, it's no longer on the Proposed Plan, so untick it.</p>

    <h2 id="schedule-inspections-and-record-the-results">Schedule Inspections and record the results</h2>
    <p>Every Permit has three Inspections: <b>Rough-in</b> (pipes and wires before the Walls are closed), <b>Framing</b> and <b>Final</b>.</p>
    <ol>
      <li>Each one is also a Task, so give it a date on <To screen="tasks" />. Until then it says <b>“Not scheduled: see Tasks”</b> here.</li>
      <li>After the visit, change the Result from <b>Pending</b> to <b>Passed</b> or <b>Failed</b>, and type what the inspector said under <b>Notes</b>.</li>
    </ol>
    <p>
      Until the rough-in inspection has passed, or is at least scheduled first, the “Close up” Task of a Change this Permit covers gets a warning on Tasks. If the inspection fails, the warning stays until you record a pass.
    </p>
    <p><b>“Task deleted”</b> means you deleted the Inspection's Task. Only Undo on the Tasks screen can bring it back.</p>

    <h2 id="delete-a-permit">Delete a Permit</h2>
    <p>Press <b>Delete</b> at the end of its details. Its three Inspections go from Tasks too. You aren't asked to confirm, but you can press <b>Undo</b>.</p>

    <p>To keep a photo or PDF with a Permit or an Inspection, press the paperclip beside its name. See <Link href="/help/attachments#attach">attaching a photo or PDF</Link>.</p>
  </>
)

export const AttachmentsHelp = () => (
  <>
    <p>
      An Attachment is a photo or PDF you keep with a Task, Permit, Inspection, Quote, Purchase, Payment or Warranty. It might be a receipt, a signed Permit or a photo of the pipes before the Walls are closed.
    </p>
    <p>
      This screen lists every one in the Project, with a small picture of each photo, the date you added it and what it is attached to. To find one, <Link href="/help/start#filters">search</Link> for its name or what it is attached to.
    </p>

    <h2 id="attach">Attach a photo or PDF</h2>
    <p>You add an Attachment on the screen of what it belongs to:</p>
    <ol>
      <li>
        Go to <To screen="tasks" />, <To screen="permits" /> (for a Permit or an Inspection), <To screen="subcontractors" /> (for a Quote), <To screen="purchases" />, <To screen="warranties" /> or <To screen="budget" /> (for a Payment).
      </li>
      <li>Press the paperclip beside its name. A number on the paperclip is how many Attachments it already has.</li>
      <li>Press <b>Add photos or PDFs…</b> and choose one file or several. On a phone or tablet you can press <b>Take a photo…</b> instead, to use the camera.</li>
      <li>Wait until each is in the list. You can press <b>Close</b> sooner, and go to other screens, but don't close or reload the page until they are all added.</li>
    </ol>
    <p>An Inspection is on both Permits and Tasks, and has the same Attachments on each.</p>
    <p>
      A large photo is made smaller to save space: at most 2,560 pixels on its long side, saved as a JPEG. A PDF is kept as it is. After that, each can be up to 10 MB. There is no limit on how many you add.
    </p>
    <p>If a file can't be added, a message says why. The others you chose are still added.</p>
    <ul>
      <li>A PDF over the limit is refused with its size, such as <b>“it is 12.4 MB, and the limit is 10 MB”</b>.</li>
      <li><b>“It is not a PDF, or a photo this browser can read”</b> means the file is of another kind, such as a Word document, or is damaged. Save it as a PDF or a JPEG and add that.</li>
      <li>If the server can't be reached, press <b>Retry</b> beside the message. <b>Dismiss</b> gives up on that file.</li>
    </ul>

    <h2 id="open-or-rename-one">Open or rename one</h2>
    <p>Press its picture, or <b>PDF</b>, to open it in a new tab.</p>
    <p>
      An Attachment starts with the name of its file. To rename it, type over that, here or in the paperclip's list, and press <kbd>Enter</kbd>. You can't change the date.
    </p>

    <h2 id="delete-one">Delete one</h2>
    <p>Press <b>Delete</b>, then <b>Delete for good</b>, or <b>Keep</b> to change your mind. Undo can't bring an Attachment back.</p>

    <h2 id="when-what-it-was-attached-to-is-gone">When what it was attached to is gone</h2>
    <p>
      Say you delete a Task, Permit, Quote, Purchase, Payment or Warranty, or lose it by editing the plans. Its Attachments are never deleted with it. They move to the top of this screen, marked in words such as <b>“Its Permit is
      gone.”</b> If you undo the deletion, they are back on it.
    </p>
    <Note>Deleting a whole Project does delete its Attachments. To keep them, <b>Export</b> it from the <Link href="/help/projects">Project list</Link> first, which asks whether to put them in its file.</Note>
  </>
)

export const BudgetHelp = () => (
  <>
    <p>
      The Budget is what the Project should cost against what you have paid, for each Change and overall. It adds itself up from accepted Quotes on <To screen="subcontractors" />, prices and <Link href="/help/purchases#unit-prices">Unit
      Prices</Link> on <To screen="purchases" /> and fees on <To screen="permits" />. You type only Allowances, the Contingency and your Payments here.
    </p>
    <p><Link href="/help/start#filters">Search</Link> finds a Change or a Payment. The totals still count everything.</p>

    <h2 id="set-aside-money-before-you-have-prices">Set aside money before you have prices</h2>
    <ol>
      <li>For each Change you have no price for yet, type a rough cost under <b>Allowance ($)</b>. If a Change is free, type 0, so the plans no longer count it as <b>not priced</b>.</li>
      <li>Type a <b>Contingency (%)</b>, such as 10. It's something extra for surprises, added to everything you expect to spend.</li>
    </ol>
    <p>For paint, hardware or anything else on no plan, type the Allowance on its <Link href="/help/selections#off-plan">Selection</Link> instead.</p>
    <p>
      An Allowance stands in only until you know better. It no longer counts once you accept a Quote for one of the Change's Tasks, or its Purchase has a price or a cost from a <Link href="/help/purchases#unit-prices">Unit Price</Link>. It stays in its field,
      though. A Permit fee doesn't replace the Allowance but is added to it.
    </p>

    <h2 id="read-the-columns">Read the columns</h2>
    <table>
      <thead>
        <tr><th scope="col">Column</th><th scope="col">What it adds up</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Expected</th><td>What it should cost in the end: everything committed, the costs worked out from Unit Prices, the Allowances still in use, and the Contingency.</td></tr>
        <tr><th scope="row">Committed</th><td>The real prices so far: accepted Quotes, Purchases and Permit fees.</td></tr>
        <tr><th scope="row">Paid</th><td>The Payments you recorded.</td></tr>
        <tr><th scope="row">Still owed</th><td>Committed less Paid. Below zero, you have paid more than the prices you recorded.</td></tr>
      </tbody>
    </table>
    <p>
      Some Changes have a sum under their name, such as “42.5 sq ft × $65.00 = $2,762.50”. That's the cost from a <Link href="/help/purchases#unit-prices">Unit Price</Link>. It's Expected but never Committed, because it isn't a real price yet.
    </p>
    <p>
      If a Quote covers several Changes, it's shared between them by how many of its Tasks each one has. A Permit fee is shared equally.
    </p>
    <p>
      <b>Not tied to a Change</b> is money for something no Change calls for, such as a Task you added by hand or a <Link href="/help/selections#off-plan">Selection for something on no plan</Link>.
    </p>

    <h2 id="record-a-payment">Record a Payment</h2>
    <ol>
      <li>Under Payments, fill in the date and the amount and, if you like, who you paid.</li>
      <li>Under <b>For…</b>, choose the Quote, Purchase or Permit it was for.</li>
      <li>Press <b>Record Payment</b>.</li>
    </ol>
    <p>You may see one of these:</p>
    <ul>
      <li>
        <b>“Ace Cabinets still owes 3 Punch Items.”</b> You chose a Quote from a Subcontractor with open <Link href="/help/tasks#punch-items">Punch Items</Link>, and you might want them fixed before you pay. You can record the Payment all the same.
      </li>
      <li><b>“Record a Quote, Purchase or Permit first”</b> There is nothing to pay for yet.</li>
      <li><b>“?”</b> under Payee: you left out who you paid.</li>
      <li><b>“something since deleted”</b> What the Payment was for is gone. The money is still counted as paid.</li>
    </ul>

    <h2 id="correct-a-payment">Correct a Payment</h2>
    <p>Press <b>Delete</b> in its row and record it again. You aren't asked to confirm, but you can press <b>Undo</b>.</p>

    <p>To keep a receipt with a Payment, press the paperclip beside its name. See <Link href="/help/attachments#attach">attaching a photo or PDF</Link>.</p>
  </>
)
