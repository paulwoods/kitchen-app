import type { ComponentType } from 'react'
import { AttachmentsHelp, BudgetHelp, CabinetsHelp, PermitsHelp, PurchasesHelp, SelectionsHelp, SubcontractorsHelp, TasksHelp, WarrantiesHelp } from './HelpLists.tsx'
import { Note, STEPS_TITLE, Steps, To } from './helpParts.tsx'
import { ChangePlanHelp, ElevationsHelp, ExistingHelp, ModelHelp, ProposedHelp } from './HelpPlans.tsx'
import { SCREENS, SCREEN_TITLES, type Screen } from './router.ts'

// What the Help page says, apart from the page itself, so a test can read it. A Screen with no section here is a type error.
const SCREEN_HELP: Record<Screen, ComponentType> = {
  overview: OverviewHelp,
  existing: ExistingHelp,
  proposed: ProposedHelp,
  'change-plan': ChangePlanHelp,
  elevations: ElevationsHelp,
  '3d-model': ModelHelp,
  cabinets: CabinetsHelp,
  tasks: TasksHelp,
  subcontractors: SubcontractorsHelp,
  selections: SelectionsHelp,
  purchases: PurchasesHelp,
  warranties: WarrantiesHelp,
  permits: PermitsHelp,
  attachments: AttachmentsHelp,
  budget: BudgetHelp,
  packet: PacketHelp,
}
export const HELP: { id: string; title: string; Body: ComponentType }[] = [
  { id: 'start', title: 'Getting started', Body: StartHelp },
  { id: 'projects', title: 'Project list', Body: ProjectsHelp },
  ...SCREENS.map((id) => ({ id, title: SCREEN_TITLES[id], Body: SCREEN_HELP[id] })),
]

export const HelpSections = () =>
  HELP.map(({ id, title, Body }) => (
    <section key={id} id={id}>
      <h2>{title}</h2>
      <Body />
    </section>
  ))

function StartHelp() {
  return (
    <>
      <p>
        This app helps you, the Owner-Builder, plan a kitchen remodel and run it as your own general contractor. You draw the kitchen twice, as it is and as you
        want it, and the app works out the rest from the differences.
      </p>
      <h3>{STEPS_TITLE}</h3>
      <Steps link={(id, name) => <a href={`#${id}`}>{name}</a>} />
      <Note>You can go back and edit the plans at any time. The Tasks, Purchases and Permit suggestions follow, and work already done or ordered that no longer matches is flagged in red.</Note>

      <h3 id="sidebar">Going from screen to screen</h3>
      <p>
        The sidebar at the left links to every screen of the Project you are in: the <To screen="overview" /> first, then the rest under <b>Plans</b>, <b>Work</b> and <b>Money</b>, with the <To screen="packet" /> last. The screen
        you are on is highlighted. <b>Projects</b>, at the top, goes back to the <a href="#projects">Project list</a>. This Help, the light and dark button and the version number are at the bottom.
      </p>
      <p>
        Press <b>Collapse sidebar</b>, at the very bottom, to shrink it to a strip of icons; point at an icon, or reach it with <kbd>Tab</kbd>, to see its name. The same button, now <b>Expand sidebar</b>, brings the names back. It starts
        collapsed on the Existing and Proposed Plans, to leave room to draw, and full width everywhere else. The app remembers your choice on this device, once for those two plans and once for all the other screens.
      </p>
      <p>On a phone, press <b>☰</b> at the top left to open the sidebar. It closes when you choose a screen, tap outside it or press <kbd>Esc</kbd>.</p>

      <h3>Saving</h3>
      <p>There is no Save button: every edit is saved to the server as you make it. If a save goes wrong, a red message appears at the top of the page.</p>
      <ul>
        <li><b>“Not saved yet — retrying…”</b> The app can't reach the server and keeps trying. Leave the page open until the message goes; closing it loses the unsaved edits.</li>
        <li>
          <b>“Not saved: this Project was changed on another device.”</b> The Project was also edited somewhere else, perhaps in another tab. Press <b>Reload</b> to see
          the latest, then make your last edit again. Nothing more is saved until you reload.
        </li>
        <li><b>“Not saved: the server refused this Project”</b>, with the reason in brackets. Press <b>Reload</b> to see what is saved, and make your last edit again.</li>
        <li><b>“Could not open saved Projects”</b>, with the reason. The server can't be reached. Your Projects are still there: reload the page in a while. Until then, the address of a Project says “Project not found” below the message.</li>
      </ul>

      <h3>Undo and Redo</h3>
      <p>
        Every Project screen you can edit has <b>Undo</b> and <b>Redo</b> buttons. You can also press <kbd>Ctrl</kbd>+<kbd>Z</kbd> to undo and <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> or <kbd>Ctrl</kbd>+<kbd>Y</kbd> to
        redo (<kbd>⌘</kbd> in place of <kbd>Ctrl</kbd> on a Mac). While you are typing in a field, those keys undo your typing instead. If they do nothing after you
        choose from a list or tick a box, click an empty part of the page first.
      </p>
      <Note>Undo goes back only to when you opened the screen. Going to another screen, or reloading, starts it afresh. It never adds or removes an <a href="#attachments">Attachment</a>.</Note>

      <h3>Typing in a field</h3>
      <p>A field on a plan or in a list takes effect when you press <kbd>Enter</kbd> or click elsewhere. In a Cabinet's Notes, <kbd>Enter</kbd> starts a new line instead. On a plan, a red outline means the value can't be used, and the old one still stands.</p>

      <h3 id="filters">Finding something in a list</h3>
      <p>
        Above each list from Tasks to Budget is a box to search it and, on most, filters such as <b>Any Trade</b>. Beside them is how many of the list you are seeing, such as “7 of 43 Tasks”.
      </p>
      <ul>
        <li><b>Search</b> looks through a row's name and everything else it says in words, such as its supplier, status or warnings. The date and amount columns aren't searched, nor what a Task waits on. Capitals don't matter. Type several words to find the rows that have them all.</li>
        <li>Filters add up: with <b>Plumber</b> and <b>Blocked</b> chosen, you see only the plumber's blocked Tasks.</li>
        <li>
          Tick <b>Needs attention</b>, on <To screen="tasks" /> and <To screen="purchases" />, to see only what has something wrong. For a Task that is a warning about its dates or about work already done, a failed Inspection, a
          status of Blocked, or a Change that is gone. For a Purchase it is a red note.
        </li>
        <li>Press <b>Clear</b> to see everything again, or your browser's Back button to undo the last filter you chose, along with anything you have typed in the search box since. If nothing matches, the page says so.</li>
      </ul>
      <p>
        The page's address keeps your search and filters, so they are still there after you reload, and you can bookmark them. The links in the sidebar always open the whole list.
      </p>
      <p>
        If you edit a row so that it no longer matches, it stays where it is until you next change the search or a filter. If you add something they would hide, they are cleared so you can see it. Totals always count everything, and say so. Print
        prints only the rows you see, with your filters named at the top; the <To screen="packet" /> always has everything.
      </p>

      <h3>Typing lengths</h3>
      <p>Type lengths in feet and inches or in inches alone. The app shows them all in inches, to the nearest 1/16".</p>
      <table>
        <thead>
          <tr><th scope="col">You type</th><th scope="col">You get</th></tr>
        </thead>
        <tbody>
          <tr><th scope="row">10' 4 1/2"</th><td>124 1/2"</td></tr>
          <tr><th scope="row">16'</th><td>192"</td></tr>
          <tr><th scope="row">124.5</th><td>124 1/2" (a plain number is inches)</td></tr>
          <tr><th scope="row">3/16"</th><td>3/16"</td></tr>
        </tbody>
      </table>
      <p>Metric lengths, such as 2 m, are not understood.</p>

      <h3>Printing</h3>
      <p>
        Every Project screen has a <b>Print</b> button. It prints the page without its buttons, always in light colours, and a list <a href="#filters">as you have filtered it</a>. Choose “Save as PDF” in your browser's print window to keep
        a copy instead. Plans and Elevations print to scale: see <a href="#print-plan">printing a plan</a> and <a href="#print-elevation">printing an Elevation</a>.
      </p>

      <h3>Light and dark</h3>
      <p>Press <b>Switch to dark mode</b> or <b>Switch to light mode</b>, the moon or sun near the bottom of <a href="#sidebar">the sidebar</a>. Until you press it, the app follows your device.</p>
    </>
  )
}

function ProjectsHelp() {
  return (
    <>
      <p>The Project list is the first page of the app. It holds all your Projects. A Project is one kitchen remodel. To come back here from a Project, press <b>Projects</b> at the top of <a href="#sidebar">the sidebar</a>.</p>
      <h3>Create a Project</h3>
      <ol>
        <li>Type a name in <b>Project name</b>.</li>
        <li>Press <b>New Project</b>. The new Project opens on its <To screen="overview" />, which shows you where to start.</li>
      </ol>
      <h3>Open a Project</h3>
      <p>Press its name. It opens on its <To screen="overview" />; <a href="#sidebar">the sidebar</a> goes to its other screens. You can bookmark any of them.</p>
      <h3>Rename a Project</h3>
      <ol>
        <li>Press <b>Rename</b>. Its name becomes a field, with the old name selected.</li>
        <li>Type the new name.</li>
        <li>Press <kbd>Enter</kbd>, or click elsewhere, to save it. Press <kbd>Esc</kbd> to keep the old name.</li>
      </ol>
      <p>A Project must have a name: if you empty the field, it keeps the old one.</p>
      <h3>Try another design</h3>
      <p>
        Press <b>Duplicate</b>. A complete copy appears in the list, with “(copy)” after its name. The two are separate from then on, so you can change one freely and <a href="#compare">compare what they cost</a>. The copy gets its own copies of the <a href="#attachments">Attachments</a> too.
      </p>
      <h3 id="compare">Compare what two Projects cost</h3>
      <ol>
        <li>Tick the box beside a Project. It goes on the left of the Comparison.</li>
        <li>Tick a second one, which goes on the right.</li>
        <li>Press <b>Compare</b>. It works only while exactly two are ticked.</li>
      </ol>
      <p>
        The Comparison is only to read. At the top are what each Project is <b>Expected</b> to cost, its <b>Contingency</b> and what you have <b>Paid</b>, as on its <To screen="budget" />. Every <b>Difference</b> is the right one less the left, so “+$500.00” means the
        one on the right costs $500.00 more.
      </p>
      <p>Under <b>Changes</b> is a row for each thing the plans change, such as an Island or a fridge, with the largest difference first and those that cost the same last.</p>
      <ul>
        <li>Each side names the Changes that Project makes to it and what they are expected to cost together, Contingency included. <b>None</b> means that Project makes no Change to it; $0.00 means it does, but you have no cost for it yet.</li>
        <li>Something you moved in one Project and replaced in the other is still one row.</li>
        <li><b>Not tied to a Change</b> is money for something no Change calls for. If you remove an Island that only an accepted Quote pays for, its cost moves here, as you still have the Quote.</li>
        <li>The differences in the rows add up to the difference in Expected at the top.</li>
      </ul>
      <Note>
        Things are matched because one Project is a Duplicate of the other, not by their names. An Island you add to each one separately is two rows, each with <b>None</b> on one side. If nothing matches, the page says “These Projects share no Changes.”
      </Note>
      <p>Press <b>Print</b> to print it as it is on the screen. You can bookmark its address, which keeps the two Projects in the same order. If you delete either one, the address says “Project not found”.</p>
      <h3>Keep a backup, or move a Project elsewhere</h3>
      <ol>
        <li>Press <b>Export</b>. Your browser downloads the whole Project as a file named after it, ending in .json.</li>
        <li>
          If the Project has <a href="#attachments">Attachments</a>, you are asked first, with how many there are and their size. Press <b>Include Attachments</b> to put them in the same file, which can then take a while and be large, or{' '}
          <b>Leave them out</b> for a small file with the Project only.
        </li>
        <li>To bring it back, press <b>Import JSON…</b> and choose the file. If it holds Attachments, a message at the top counts them as they are added: keep the page open until it goes. You can't export, or import another file, until then.</li>
      </ol>
      <p>An import never overwrites anything: if the Project is still in the list, the imported one is added beside it. “Could not import…” means the file is not a Project from this app, or is damaged. Export it again, or choose another file.</p>
      <ul>
        <li>The Attachments come back on what they were attached to, with their names and dates.</li>
        <li><b>“…was imported without this Attachment”</b> names each one that could not be added, and why. The Project and its other Attachments are there. If the server could not be reached, delete the imported Project and import the file again.</li>
        <li><b>“…this Project is too large for one file”</b> means it has more Attachments than a browser can put in a file, which is about 390 MB. Press <b>Leave them out</b>, and open and save the Attachments themselves.</li>
        <li><b>“The Attachments could not be read from the server”</b> means nothing was exported. Press <b>Leave them out</b>, or press <b>Cancel</b> and export again.</li>
        <li><b>“Waiting for the Attachments still being added…”</b> means you pressed Export before the ones you just chose were on the server. The export goes on when they are.</li>
        <li><b>“If it has Attachments, they aren't in the file”</b> means the server could not be reached, so only the Project was exported. Export it again later.</li>
      </ul>
      <h3>Delete a Project</h3>
      <ol>
        <li>Press <b>Delete</b>.</li>
        <li>Press <b>Delete for good</b> to go ahead, or <b>Keep</b> to change your mind.</li>
      </ol>
      <Note>There is no Undo on this page. A deleted Project is gone, so export it first if you might want it again. Its Attachments go with it, so press <b>Include Attachments</b> when you export it if you want to keep them.</Note>
    </>
  )
}

function OverviewHelp() {
  return (
    <>
      <p>The Overview shows how the whole Project stands on one page. It is only to read: it works itself out from the other screens, and links to the screens where you can change things. Every Project opens on it.</p>
      <h3>Start here</h3>
      <p>
        A new Project's Overview shows only <b>Start here</b>: the steps <a href="#start">from plans to a finished kitchen</a>, with a link to the screen for each. Everything described below takes its place once the Project has a Change, or a Task, Purchase,
        Quote, Permit, Payment or Warranty. If you undo every Change later on, Start here comes back only when none of those is left, so anything already ordered still shows.
      </p>
      <h3>See what needs attention</h3>
      <p>
        <b>Needs attention</b> has a line for each thing that is wrong, in the words its own screen uses, with that screen's name at the end. Press a line to go there. Where that screen has a filter that fits, it is already set; press <b>Clear</b> there to see
        the whole list. When there is nothing to put right, it says “Nothing needs attention.”
      </p>
      <ul>
        <li><b>Red</b> lines come first and are serious: a Task done or a Purchase ordered for a Change you have since edited or undone, an accepted Quote that covers such a Task, a Purchase ordered for a <a href="#off-plan">Selection</a> you have since deleted, or a failed Inspection.</li>
        <li><b>Amber</b> lines come after: a Task that starts too early, such as before one it <a href="#waits">waits on</a> ends, is Blocked or has lost its Change, a Permit suggestion you haven't decided on, or a <a href="#clearance">Clearance Warning</a> or <a href="#hookup-warnings">Hookup Warning</a> on the Proposed Plan that you haven't accepted.</li>
      </ul>
      <p>A line goes once you put right what it points out. For a Task, see <a href="#warnings">what the warnings mean</a> and <a href="#orphaned">when its Change is gone</a>; one that is Blocked needs only another status.</p>
      <h3>Read the cards</h3>
      <p>Press a card's title to open its screen.</p>
      <ul>
        <li><b>Budget</b>: what the Project is <b>Expected</b> to cost, and what is <b>Committed</b>, <b>Paid</b> and <b>Still owed</b>: the totals of the <To screen="budget" />.</li>
        <li><b>Tasks</b>: how many are done, such as “12 of 40 done”, and how many have each status. Press a status to see only those <To screen="tasks" />.</li>
        <li><b>Purchases</b>: how many are <b>Needed</b>, <b>Ordered</b> and <b>Delivered</b>. One you returned is not counted.</li>
        <li><b>Permits</b>: how many Inspections have <b>Passed</b>, are <b>Pending</b> or have <b>Failed</b>.</li>
      </ul>
      <h3>See what is coming up</h3>
      <p>
        <b>Coming up</b> lists the <To screen="tasks" /> that start, the <a href="#punch-items">Punch Items</a> to fix by a date, the <To screen="purchases" /> expected and the <To screen="selections" /> to <a href="#decide-by">decide by</a> today or in the next 14 days, by date. A <To screen="warranties">Warranty</To> is there too, from 30 days before its last day. Press a line to find it on its screen. Today is the date on your device. With nothing to show, it says
        “Nothing is overdue, starts or is expected in the next 14 days.”
      </p>
      <ul>
        <li><b>Red</b> lines come first and are <b>Overdue</b>: a Task that isn't Done though its end has passed, or its start if you gave it no end; a Punch Item still open after its Fix by date; a Purchase that is Ordered but hasn't been Delivered by the date it was expected; or a Selection with nothing chosen by its Decide-by date.</li>
        <li>To clear a red line, set the Task to Done, tick the Punch Item or set the Purchase to Delivered, choose an option for the Selection, or give it a new date.</li>
        <li>A line that says <b>Warranty ends</b> is never red: it goes after the Warranty's last day.</li>
        <li>Only what has a date is listed. A Task already under way, with its end still to come, is not.</li>
      </ul>
      <p><b>Print</b> prints the whole page, always in light colours. The <To screen="packet" /> does not include it.</p>
    </>
  )
}

function PacketHelp() {
  return (
    <>
      <p>The Project Packet is the whole Project in one document to read or print: a cover with the main figures, the three plans, the Elevations of the Proposed Plan's Walls and Island Groups, the Changes, the <a href="#cutout">cutouts</a> and <a href="#hookups">Hookups</a> of the Proposed Plan's Appliances and Fixtures if you have given any, with the Utility Points that serve each and its Hookup Warnings, accepted or not, every list from Cabinets to Budget (<To screen="warranties" /> only if you have any, ended ones included), with the whole punch list, done or not, after the Tasks, then a <a href="#timeline">Timeline</a> if any Task on it has a date, and a list of your <a href="#attachments">Attachments</a>: their names, the dates you added them and what they are attached to, not the photos and PDFs themselves. Under each Task that <a href="#waits">waits on</a> others, it names them.</p>
      <h3>Read it</h3>
      <p>Press a line of its <b>Contents</b> to jump to that part. The packet is only to read: to correct something, go to its own screen. It always shows the Project as it stands now.</p>
      <h3 id="packet-elevations">Which Elevations it has</h3>
      <p>These sides on the Proposed Plan have their <a href="#elevations">Elevation</a> here, a page each:</p>
      <ul>
        <li>A side of a Wall with a Cabinet, Appliance, Opening, Backsplash or Utility Point on it.</li>
        <li>
          A side of an <a href="#island-elevations">Island Group</a> with a Front, the front of an Appliance or a Utility Point on it, or where the Countertop reaches further past it than the Project's <b>Overhang</b>, as it does for seating. A light or exhaust vent over the group
          doesn't count, since it shows on every side, nor does a hood or cooktop.
        </li>
      </ul>
      <p>
        A line under the Contents names the others, such as <b>“Nothing on Kitchen B, Kitchen Island D”</b>. You can still see and print those on the <To screen="elevations" /> page. Press a letter on an Elevation's key plan to open that one on the <To screen="elevations" /> page.
      </p>
      <h3>Print it or save it</h3>
      <ol>
        <li>Press <b>Print</b>.</li>
        <li>Choose your printer, or “Save as PDF”.</li>
        <li>Print at 100% (actual size), so the plans and Elevations come out to scale.</li>
      </ol>
      <Note>It holds everything, including your Quotes and Budget. To give a Subcontractor only their own work, <a href="#print-tasks">print their Tasks</a>.</Note>
    </>
  )
}
