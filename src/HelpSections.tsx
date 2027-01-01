import type { ComponentType } from 'react'
import { AttachmentsHelp, BudgetHelp, CabinetsHelp, PermitsHelp, PurchasesHelp, SelectionsHelp, SubcontractorsHelp, TasksHelp, WarrantiesHelp } from './HelpLists.tsx'
import { Note, STEPS_TITLE, Steps, To } from './helpParts.tsx'
import { ChangePlanHelp, ElevationsHelp, ExistingHelp, ModelHelp, ProposedHelp } from './HelpPlans.tsx'
import { HELP_SECTIONS, Link, SCREEN_TITLES, helpPath, type HelpSection } from './router.ts'

// What Help says, a page for each section, apart from the pages themselves, so a test can read it. A section with nothing here is a type error.
const BODIES: Record<HelpSection, ComponentType> = {
  start: StartHelp,
  projects: ProjectsHelp,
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
export const helpTitle = (section: HelpSection) => (section === 'start' ? 'Getting started' : section === 'projects' ? 'Project list' : SCREEN_TITLES[section])
export const HELP = HELP_SECTIONS.map((id) => ({ id, title: helpTitle(id), Body: BODIES[id] }))

function StartHelp() {
  return (
    <>
      <p>
        This app is for you, the Owner-Builder: someone remodeling a kitchen and acting as their own general contractor. You draw the kitchen twice, once as it is and once as you want it. The app compares the two and works out what has to be
        done, bought and paid for.
      </p>

      <h2 id="start-steps">{STEPS_TITLE}</h2>
      <Steps link={(id, name) => <Link href={helpPath(id)}>{name}</Link>} />
      <Note>You can go back and edit the plans at any time. Your Tasks, Purchases and Permit suggestions update to match. If something you already did or ordered no longer fits the plan, it's flagged in red.</Note>

      <h2 id="sidebar">Going from screen to screen</h2>
      <p>
        Use the sidebar at the left. The <To screen="overview" /> comes first, then the other screens under <b>Plans</b>, <b>Work</b> and <b>Money</b>, and the <To screen="packet" /> is last. The screen you're on is highlighted.
      </p>
      <p>
        <b>Projects</b>, at the top, takes you back to the <Link href="/help/projects">Project list</Link>. At the bottom are this Help, the light and dark button and the version number.
      </p>
      <p>
        To make more room, press <b>Collapse sidebar</b> at the very bottom. The sidebar shrinks to a strip of icons. Point at an icon, or reach it with <kbd>Tab</kbd>, to see its name. Press the same button, now called <b>Expand sidebar</b>, to
        bring the names back.
      </p>
      <p>
        The sidebar starts out collapsed on the Existing and Proposed Plans, where you need the room to draw, and full width everywhere else. The app remembers what you choose on this device: one choice for those two plans, and another for all the
        other screens.
      </p>
      <p>On a phone, press <b>☰</b> at the top left to open the sidebar. It closes when you choose a screen, tap outside it or press <kbd>Esc</kbd>.</p>

      <h2 id="using-help">Finding your way around Help</h2>
      <p>Each screen has its own page of Help, and <b>Help</b> in the sidebar opens the one for the screen you're on. The links at the top and bottom of each page take you to the page before, the page after, or <b>Contents</b>, which lists them all.</p>
      <p>
        To look something up, type in the search box on <b>Contents</b>. You get the pages that have all of your words, and under each one the headings to go to. Press a heading to go straight to it. Capitals don't matter.
      </p>
      <p>If you print Help, you get only the page you have open.</p>

      <h2 id="start-saving">Saving</h2>
      <p>There's no Save button, because every edit is saved to the server as you make it. If something goes wrong, a red message at the top of the page tells you:</p>
      <ul>
        <li><b>“Not saved yet — retrying…”</b> The app can't reach the server and is still trying. Keep the page open until the message goes. If you close it, you lose the unsaved edits.</li>
        <li>
          <b>“Not saved: this Project was changed on another device.”</b> Someone edited the Project somewhere else, or you did in another tab. Press <b>Reload</b> to get the latest version, then make your last edit again. Nothing more is saved
          until you reload.
        </li>
        <li><b>“Not saved: the server refused this Project”</b>, with the reason in brackets. Press <b>Reload</b> to see what was saved, then make your last edit again.</li>
        <li>
          <b>“Could not open saved Projects”</b>, with the reason. The app can't reach the server, but your Projects are still there. Wait a while and reload the page. Until then, if you open a Project by its address, you'll see “Project not
          found” below the message.
        </li>
      </ul>

      <h2 id="undo-and-redo">Undo and Redo</h2>
      <p>Every Project screen you can edit has <b>Undo</b> and <b>Redo</b> buttons. There are keys for them too:</p>
      <ul>
        <li>Undo: <kbd>Ctrl</kbd>+<kbd>Z</kbd></li>
        <li>Redo: <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> or <kbd>Ctrl</kbd>+<kbd>Y</kbd></li>
      </ul>
      <p>
        On a Mac, use <kbd>⌘</kbd> in place of <kbd>Ctrl</kbd>. While you're typing in a field, the keys undo your typing instead. If they do nothing after you choose from a list or tick a box, click an empty part of the page and try again.
      </p>
      <Note>You can undo only what you've done since you opened the screen. If you go to another screen or reload, you start afresh. Undo never adds or removes an <Link href="/help/attachments">Attachment</Link>.</Note>

      <h2 id="typing-in-a-field">Typing in a field</h2>
      <p>
        On a plan or in a list, what you type takes effect when you press <kbd>Enter</kbd> or click elsewhere. The exception is a Cabinet's Notes, where <kbd>Enter</kbd> starts a new line. If a field on a plan has a red outline, the app can't
        use that value and is keeping the old one.
      </p>

      <h2 id="filters">Finding something in a list</h2>
      <p>
        Each list from Tasks to Budget has a search box above it, and most have filters too, such as <b>Any Trade</b>. Beside them you can see how much of the list is showing, such as “7 of 43 Tasks”.
      </p>
      <ul>
        <li>
          <b>Search</b> looks at a row's name and everything else it says in words, such as its supplier, status or warnings. It doesn't look at the date and amount columns, or at what a Task waits on. Capitals don't matter. If you type several
          words, you get the rows that have all of them.
        </li>
        <li>Filters work together. Choose <b>Plumber</b> and <b>Blocked</b>, and you see only the plumber's blocked Tasks.</li>
        <li>
          <b>Needs attention</b>, on <To screen="tasks" /> and <To screen="purchases" />, shows only what has something wrong. For a Task, that means a warning about its dates or about work already done, a failed Inspection, a status of Blocked,
          or a Change that is gone. For a Purchase, it means a red note.
        </li>
        <li>
          <b>Clear</b> shows everything again. Your browser's Back button undoes just the last filter you chose, along with anything you've typed in the search box since.
        </li>
      </ul>
      <p>If nothing matches, the page says so.</p>
      <p>
        Your search and filters are kept in the page's address, so they survive a reload and you can bookmark them. The links in the sidebar always open the whole list.
      </p>
      <p>
        If you edit a row so that it no longer matches, it stays put until you next change the search or a filter. If you add something that your filters would hide, they're cleared so you can see it.
      </p>
      <p>
        Totals always count everything, and say so. Print gives you only the rows you see, with your filters named at the top. The <To screen="packet" /> always has everything.
      </p>

      <h2 id="typing-lengths">Typing lengths</h2>
      <p>Type a length in feet and inches, or just in inches. The app shows every length in inches, to the nearest 1/16".</p>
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
      <p>The app doesn't understand metric lengths, such as 2 m.</p>

      <h2 id="start-printing">Printing</h2>
      <p>
        Every Project screen has a <b>Print</b> button. The page prints without its buttons and always in light colours, and a list prints <Link href="/help/start#filters">as you've filtered it</Link>. To keep a copy instead, choose “Save as PDF” in your browser's
        print window.
      </p>
      <p>Plans and Elevations print to scale. See <Link href="/help/existing#print-plan">printing a plan</Link> and <Link href="/help/elevations#print-elevation">printing an Elevation</Link>.</p>

      <h2 id="light-and-dark">Light and dark</h2>
      <p>
        The app follows your device until you choose for yourself. To do that, press <b>Switch to dark mode</b> or <b>Switch to light mode</b>, the moon or sun near the bottom of <Link href="/help/start#sidebar">the sidebar</Link>.
      </p>
    </>
  )
}

function ProjectsHelp() {
  return (
    <>
      <p>The Project list is the first page of the app, and it holds all your Projects. A Project is one kitchen remodel. To come back here from a Project, press <b>Projects</b> at the top of <Link href="/help/start#sidebar">the sidebar</Link>.</p>

      <h2 id="create-a-project">Create a Project</h2>
      <ol>
        <li>Type a name in <b>Project name</b>.</li>
        <li>Press <b>New Project</b>. The new Project opens on its <To screen="overview" />, which shows you where to start.</li>
      </ol>

      <h2 id="open-a-project">Open a Project</h2>
      <p>Press its name. It opens on its <To screen="overview" />, and you use <Link href="/help/start#sidebar">the sidebar</Link> to get to its other screens. You can bookmark any of them.</p>

      <h2 id="rename-a-project">Rename a Project</h2>
      <ol>
        <li>Press <b>Rename</b>. Its name becomes a field, with the old name selected.</li>
        <li>Type the new name.</li>
        <li>Press <kbd>Enter</kbd>, or click elsewhere, to save it. Press <kbd>Esc</kbd> to keep the old name.</li>
      </ol>
      <p>A Project must have a name, so if you empty the field, it keeps the old one.</p>

      <h2 id="try-another-design">Try another design</h2>
      <p>
        Press <b>Duplicate</b>. A complete copy appears in the list, with “(copy)” after its name. The two are separate from then on, so you can change one freely and <Link href="/help/projects#compare">compare what they cost</Link>. The copy gets its own
        copies of the <Link href="/help/attachments">Attachments</Link> too.
      </p>

      <h2 id="compare">Compare what two Projects cost</h2>
      <ol>
        <li>Tick the box beside a Project. It goes on the left of the Comparison.</li>
        <li>Tick a second one, which goes on the right.</li>
        <li>Press <b>Compare</b>. It works only while exactly two are ticked.</li>
      </ol>
      <p>
        At the top you see what each Project is <b>Expected</b> to cost, its <b>Contingency</b> and what you have <b>Paid</b>, as on its <To screen="budget" />. Every <b>Difference</b> is the right one less the left, so “+$500.00” means the
        one on the right costs $500.00 more. You can't edit anything here.
      </p>
      <p>
        Under <b>Changes</b> is a row for each thing the plans change, such as an Island or a fridge. The largest difference comes first, and those that cost the same come last. The differences in the rows add up to the difference in
        Expected at the top.
      </p>
      <ul>
        <li><b>Each side</b> names the Changes that Project makes to the thing, and what they're expected to cost together, Contingency included.</li>
        <li><b>None</b> means that Project makes no Change to it. $0.00 means it does, but you have no cost for it yet.</li>
        <li><b>Not tied to a Change</b> is money for something no Change calls for. Say you remove an Island that only an accepted Quote pays for. Its cost moves here, because you still have the Quote.</li>
      </ul>
      <p>If you moved something in one Project and replaced it in the other, it's still one row.</p>
      <Note>
        Things are matched because one Project is a Duplicate of the other. Their names don't matter. An Island you add to each one separately is two rows, each with <b>None</b> on one side. If nothing matches, the page says “These Projects
        share no Changes.”
      </Note>
      <p>Press <b>Print</b> to print the Comparison as it is on the screen. You can also bookmark its address, which keeps the two Projects in the same order. If you delete either one, the address says “Project not found”.</p>

      <h2 id="keep-a-backup-or-move-a-project-elsewhere">Keep a backup, or move a Project elsewhere</h2>
      <ol>
        <li>Press <b>Export</b>. Your browser downloads the whole Project as a file named after it, ending in .json.</li>
        <li>
          If the Project has <Link href="/help/attachments">Attachments</Link>, the app first tells you how many there are and their size, and asks what to do with them. Press <b>Include Attachments</b> to put them in the same file, which can then
          take a while and be large. Press <b>Leave them out</b> for a small file with only the Project.
        </li>
        <li>To bring the Project back, press <b>Import JSON…</b> and choose the file.</li>
      </ol>
      <p>An import never overwrites anything. If the Project is still in the list, the imported one is added beside it.</p>
      <p>
        If the file holds Attachments, they come back on what they were attached to, with their names and dates. A message at the top counts them as they're added. Keep the page open until it goes. You can't export, or import another file,
        until then.
      </p>
      <p>If something goes wrong, you'll see one of these messages:</p>
      <ul>
        <li><b>“Could not import…”</b> The file isn't a Project from this app, or it's damaged. Export it again, or choose another file.</li>
        <li><b>“…was imported without this Attachment”</b> The message names each one that couldn't be added, and why. The Project and its other Attachments are there. If the server couldn't be reached, delete the imported Project and import the file again.</li>
        <li><b>“…this Project is too large for one file”</b> It has more Attachments than a browser can put in a file, which is about 390 MB. Press <b>Leave them out</b>, and open and save the Attachments themselves.</li>
        <li><b>“The Attachments could not be read from the server”</b> Nothing was exported. Press <b>Leave them out</b>, or press <b>Cancel</b> and export again.</li>
        <li><b>“Waiting for the Attachments still being added…”</b> You pressed Export before the ones you just chose were on the server. The export goes on when they are.</li>
        <li><b>“If it has Attachments, they aren't in the file”</b> The server couldn't be reached, so only the Project was exported. Export it again later.</li>
      </ul>

      <h2 id="delete-a-project">Delete a Project</h2>
      <ol>
        <li>Press <b>Delete</b>.</li>
        <li>Press <b>Delete for good</b> to go ahead, or <b>Keep</b> to change your mind.</li>
      </ol>
      <Note>There's no Undo on this page. Once you delete a Project it's gone, and its Attachments go with it. If you might want it again, export it first, and press <b>Include Attachments</b> if you want to keep those too.</Note>
    </>
  )
}

function OverviewHelp() {
  return (
    <>
      <p>The Overview shows how the whole Project stands, on one page. Every Project opens on it. You can't edit anything here: the page works itself out from the other screens, and links to the ones where you can change things.</p>

      <h2 id="start-here">Start here</h2>
      <p>
        <b>Start here</b>, at the top, has the steps <Link href="/help/start">from plans to a finished kitchen</Link>, with a link to the screen for each. Press its heading to open or close it. If it's open when you press <b>Print</b>, the steps print too.
      </p>
      <p>
        It's open each time you come to the Overview of a new Project. Once the Project has a Change, Task, Purchase, Quote, Permit, Payment or Warranty, it's closed each time instead. If you undo every Change later on, it's open again only when none of
        those is left.
      </p>

      <h2 id="see-what-needs-attention">See what needs attention</h2>
      <p>
        <b>Needs attention</b> has a line for each thing that's wrong, in the words its own screen uses, with that screen's name at the end. When there's nothing to put right, it says “Nothing needs attention.”
      </p>
      <p>
        Press a line to go to its screen. If that screen has a filter that fits, it's already set, so press <b>Clear</b> there to see the whole list.
      </p>
      <p><b>Red</b> lines are serious and come first:</p>
      <ul>
        <li>a Task done or a Purchase ordered for a Change you have since edited or undone</li>
        <li>an accepted Quote that covers such a Task</li>
        <li>a Purchase ordered for a <Link href="/help/selections#off-plan">Selection</Link> you have since deleted</li>
        <li>a failed Inspection</li>
      </ul>
      <p><b>Amber</b> lines come after:</p>
      <ul>
        <li>a Task that starts too early, such as before one it <Link href="/help/tasks#waits">waits on</Link> ends</li>
        <li>a Task that is Blocked or has lost its Change</li>
        <li>a Permit suggestion you haven't decided on</li>
        <li>a <Link href="/help/proposed#clearance">Clearance Warning</Link> or <Link href="/help/proposed#hookup-warnings">Hookup Warning</Link> on the Proposed Plan that you haven't accepted</li>
      </ul>
      <p>A line goes once you put right what it points out. For a Task, see <Link href="/help/tasks#warnings">what the warnings mean</Link> and <Link href="/help/tasks#orphaned">when its Change is gone</Link>. If it's Blocked, it needs only another status.</p>

      <h2 id="read-the-cards">Read the cards</h2>
      <p>Press a card's title to open its screen.</p>
      <ul>
        <li><b>Budget</b>: what the Project is <b>Expected</b> to cost, and what is <b>Committed</b>, <b>Paid</b> and <b>Still owed</b>. These are the totals of the <To screen="budget" />.</li>
        <li><b>Tasks</b>: how many are done, such as “12 of 40 done”, and how many have each status. Press a status to see only those <To screen="tasks" />.</li>
        <li><b>Purchases</b>: how many are <b>Needed</b>, <b>Ordered</b> and <b>Delivered</b>. One you returned isn't counted.</li>
        <li><b>Permits</b>: how many Inspections have <b>Passed</b>, are <b>Pending</b> or have <b>Failed</b>.</li>
      </ul>

      <h2 id="see-what-is-coming-up">See what is coming up</h2>
      <p><b>Coming up</b> lists, by date, what happens today or in the next 14 days:</p>
      <ul>
        <li><To screen="tasks" /> that start</li>
        <li><Link href="/help/tasks#punch-items">Punch Items</Link> to fix by a date</li>
        <li><To screen="purchases" /> expected</li>
        <li><To screen="selections" /> to <Link href="/help/selections#decide-by">decide by</Link> a date</li>
        <li>a <To screen="warranties">Warranty</To> about to end, which is there from 30 days before its last day</li>
      </ul>
      <p>
        Press a line to find it on its screen. Today is the date on your device. Only what has a date is listed, and a Task already under way, with its end still to come, isn't. With nothing to show, it says “Nothing is overdue, starts or
        is expected in the next 14 days.”
      </p>
      <p><b>Red</b> lines come first and are <b>Overdue</b>. You'll see one for:</p>
      <ul>
        <li>a Task that isn't Done though its end has passed, or its start if you gave it no end</li>
        <li>a Punch Item still open after its Fix by date</li>
        <li>a Purchase that is Ordered but hasn't been Delivered by the date it was expected</li>
        <li>a Selection with nothing chosen by its Decide-by date</li>
      </ul>
      <p>To clear a red line, set the Task to Done, tick the Punch Item, set the Purchase to Delivered or choose an option for the Selection. You can also give any of them a new date.</p>
      <p>A line that says <b>Warranty ends</b> is never red. It goes after the Warranty's last day.</p>

      <h2 id="overview-print-it">Print it</h2>
      <p><b>Print</b> prints the whole page, except Start here's steps when it's closed, always in light colours. The <To screen="packet" /> doesn't include it.</p>
    </>
  )
}

function PacketHelp() {
  return (
    <>
      <p>The Project Packet is the whole Project in one document, to read or print. It always shows the Project as it stands now.</p>

      <h2 id="what-is-in-it">What is in it</h2>
      <p>In this order:</p>
      <ol>
        <li>A cover with the main figures.</li>
        <li>The three plans, with their <Link href="/help/existing#measure">Measurements</Link> unless you have hidden those.</li>
        <li>The Elevations of the Proposed Plan's Walls and Island Groups. See <Link href="/help/packet#packet-elevations">which ones</Link>.</li>
        <li>The Changes.</li>
        <li>The <Link href="/help/existing#cutout">cutouts</Link> and <Link href="/help/existing#hookups">Hookups</Link> of the Proposed Plan's Appliances and Fixtures, if you have given any. With them are the Utility Points that serve each item and its Hookup Warnings, accepted or not.</li>
        <li>Every list from Cabinets to Budget. You get <To screen="warranties" /> only if you have any, and ended ones are included.</li>
        <li>A list of your <Link href="/help/attachments">Attachments</Link>: their names, the dates you added them and what they are attached to. The photos and PDFs themselves aren't in the packet.</li>
      </ol>
      <p>
        Under each Task that <Link href="/help/tasks#waits">waits on</Link> others, the packet names them. The whole punch list, done or not, comes after the Tasks, then a <Link href="/help/tasks#timeline">Timeline</Link> if any Task on it has a date.
      </p>

      <h2 id="read-it">Read it</h2>
      <p>Press a line of its <b>Contents</b> to jump to that part. You can't edit the packet itself, so to correct something, go to its own screen.</p>

      <h2 id="packet-elevations">Which Elevations it has</h2>
      <p>These sides on the Proposed Plan have their <Link href="/help/elevations">Elevation</Link> here, a page each:</p>
      <ul>
        <li>A side of a Wall with a Cabinet, Appliance, Opening, Backsplash or Utility Point on it.</li>
        <li>A side of an <Link href="/help/elevations#island-elevations">Island Group</Link> with a Front, the front of an Appliance or a Utility Point on it.</li>
        <li>A side of an Island Group where the Countertop reaches further past it than the Project's <b>Overhang</b>, as it does for seating.</li>
      </ul>
      <p>For an Island Group, a light or exhaust vent over it doesn't count, since it shows on every side. Nor does a hood or cooktop.</p>
      <p>
        A line under the Contents names the sides that were left out, such as <b>“Nothing on Kitchen B, Kitchen Island D”</b>. You can still see and print those on the <To screen="elevations" /> page. To open one there, press its letter on
        the key plan of any Elevation in the packet.
      </p>

      <h2 id="print-it-or-save-it">Print it or save it</h2>
      <ol>
        <li>Press <b>Print</b>.</li>
        <li>Choose your printer, or “Save as PDF”.</li>
        <li>Print at 100% (actual size), so the plans and Elevations come out to scale.</li>
      </ol>
      <Note>The packet holds everything, including your Quotes and Budget. To give a Subcontractor only their own work, <Link href="/help/subcontractors#print-tasks">print their Tasks</Link>.</Note>
    </>
  )
}
