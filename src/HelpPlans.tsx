import { Note, To } from './helpParts.tsx'
import { Legend } from './PlanDrawing.tsx'
import { Link } from './router.ts'

// Help for the three plans, the Elevations and the 3D Model. What they share is explained once, under the Existing Plan.

export const ExistingHelp = () => (
  <>
    <p>
      The Existing Plan is a to-scale drawing, seen from above, of your kitchen as it stands today. Everything else in the Project is measured against it, so it's worth getting right.
    </p>
    <p>
      Whatever you put on a plan, from a Wall to an outlet, is called a Plan Element. Most of this page holds for the <To screen="proposed" /> too.
    </p>

    <h2 id="move-around-the-plan">Move around the plan</h2>
    <ul>
      <li>Turn the mouse wheel to zoom in or out, around the pointer.</li>
      <li>Drag an empty part of the plan to move it. While a drawing tool is on, drag with the middle mouse button instead.</li>
      <li>Press <b>Reset view</b> to center the plan and fit it to the screen.</li>
    </ul>
    <p>Zooming needs a wheel or a trackpad. On a touch screen you can move the plan, but not zoom it.</p>

    <h2 id="draw-walls">Draw the Walls</h2>
    <ol>
      <li>Press <b>Draw Walls</b>.</li>
      <li>Click where a Wall starts, then where it ends. The Wall shows as you go, as thick as it will be, with its length and angle. The angle goes in steps of 5°, so a Wall you draw nearly straight comes out straight.</li>
      <li>Keep clicking. Each click ends one Wall and starts the next.</li>
      <li>Press <kbd>Esc</kbd> to stop. You can then start another run of Walls somewhere else.</li>
      <li>Press <b>Select</b> when you are done.</li>
    </ol>
    <p>
      Don't try to be exact with the mouse. Draw roughly, then type each Wall's length as you measured it and <Link href="/help/existing#wall-length">pick the end that should move</Link>. Lengths go in steps of 1/16"; zoom in for the smallest steps.
    </p>
    <p>A new Wall joins one you have already drawn when you click within 4 1/2" of it. The Wall that was there keeps its place and its length.</p>
    <ul>
      <li>
        <b>At an end of a Wall:</b> a dot marks the corner you are close to. Either corner of that end will do, as the way you draw decides the side. Draw off to one side, and the two Walls meet at a Corner. Draw straight on, and they meet end to end.
      </li>
      <li><b>Partway along a Wall:</b> the new Wall starts or ends at the face of the other.</li>
      <li>
        <b>Level with the end of a Wall across the room:</b> a dashed line shows what the new Wall's end is lined up with. Click there, and the next Wall can go straight across to close the room.
      </li>
    </ul>
    <p>A Wall never leaves its 5° step to reach another.</p>

    <h3 id="corners">Corners</h3>
    <p>
      A Corner is the piece between two Walls that meet, outlined in amber. Where they meet at 90°, it is a square with an X in it. It is no part of either Wall's length, so in a room with square Corners, a Wall's length is the distance you measure
      inside, from face to face. You don't draw or edit Corners: one shows wherever two Walls' ends fit together, and is gone when they no longer do. In the <To screen="3d-model" />, and wherever the app checks for room to move, a Corner is as solid as a Wall.
    </p>

    <h2 id="correct-wall">Correct a Wall</h2>
    <p>
      Click the Wall with <b>Select</b> on. Its panel opens at the side of the plan (below it on a phone). <b>Load-bearing</b> and <b>Elevations</b> are under <b>Details</b>, and the rest is under <b>Size and position</b>.
      See <Link href="/help/existing#sections">Open a section of the panel</Link>.
    </p>
    <ul>
      <li><b>Length</b>: type it, press <kbd>Enter</kbd>, then <Link href="/help/existing#wall-length">pick the end that should move</Link>. See <Link href="/help/start">Getting started</Link> for how to type lengths.</li>
      <li>
        <b>Angle (°)</b>: 0 runs to the right, 90 runs down the page. The number you type is rounded to the nearest 5, so 182 becomes 180. The <kbd>↑</kbd> and <kbd>↓</kbd> keys change it by 5; press <kbd>Enter</kbd> to use it. Cabinets, Appliances and Fixtures that aren't against a Wall have the same field.
      </li>
      <li>
        <b>Thickness</b>: a new Wall is 4 1/2" thick. If other Walls touch one face of it, that face stays put and the other one moves, so the room keeps its size. If they touch neither face, or both, it changes by as much on each side.
      </li>
      <li>
        <b>Height</b>: leave it blank for a Wall that runs to the ceiling. If it stops short, such as a half wall, type how high it is. The plan then draws it lighter, with its height after its length, such as <b>96" · 42" high</b>. Clear
        the field to run the Wall to the ceiling again.
      </li>
      <li><b>Load-bearing</b>: tick this if the Wall holds up the building. The plan draws such a Wall in a stronger colour. If you aren't sure, ask an engineer before you plan to remove it.</li>
      <li><b>Elevations</b>: links to a drawing of each side of the Wall that faces a room, such as <b>Kitchen A</b>. See <To screen="elevations" />.</li>
    </ul>
    <Note>If you change one Wall's length or angle, the Walls next to it don't move. Drag them, or correct them in turn. A Wall you drag jumps into place once one of its ends is within 4 1/2" of fitting another Wall, and their Corner shows.</Note>

    <h3 id="wall-length">Choose which end of a Wall moves</h3>
    <p>When you type a new Length, the Wall waits for you to say which end of it should move.</p>
    <ol>
      <li>Type the Length and press <kbd>Enter</kbd>, or just click the plan. A round marker shows on each end of the Wall.</li>
      <li>Point at a marker. A dashed outline shows the Wall as it would become. There's no outline on a touch screen.</li>
      <li>Click the marker. That end moves and the other stays where it is.</li>
    </ol>
    <p>
      From the keyboard, press <kbd>Tab</kbd> to go from the Length field to a marker, and again to go to the other. Then press <kbd>Enter</kbd>.
    </p>
    <p>
      To leave the Wall as it was, press <kbd>Esc</kbd> or click anywhere else on the plan. Selecting something else or pressing a tool does the same. You can zoom, and drag the plan, before you pick.
    </p>
    <p>
      Doors, windows, Backsplashes, Cabinets and Appliances on the Wall stay where they are in the room, whichever end moves. If the Wall gets too short for one, it's pushed along. A door, window or Backsplash that still doesn't fit is made narrower.
    </p>

    <h2 id="join-two-walls-into-one">Join two Walls into one</h2>
    <p>
      When two Walls meet end to end in a straight line, you can make them a single Wall. Click either one, and press <b>Join with in-line Wall</b> under <b>Details</b>. If there's an in-line Wall at each end, you'll see a button “at start”
      and another “at end”. Doors, windows and Cabinets along the Walls stay where they are.
    </p>
    <p>If the button is greyed out, the reason is beside it:</p>
    <ul>
      <li><b>“Thickness differs”</b>: give both Walls the same Thickness first.</li>
      <li><b>“Height differs”</b>: give both Walls the same Height, or clear both.</li>
      <li><b>“Only one of these Walls is load-bearing”</b>: tick or untick Load-bearing so that both match.</li>
      <li>
        <b>“The Proposed Plan has changed the 120" Wall or something on it”</b>: joining would disturb what you chose there. Put that Wall back as it was on the Proposed Plan first, or leave the two unjoined.
      </li>
    </ul>
    <p>You can join Walls only here, not on the Proposed Plan.</p>

    <h2 id="place">Place doors, Cabinets, Appliances and the rest</h2>
    <ol>
      <li>Press what you want in the palette, the list at the left of the plan (above it on a phone).</li>
      <li>Click the plan where it goes. You can also drag it from the palette onto the plan.</li>
      <li>The new Plan Element is selected, so you can type its real sizes in its panel.</li>
    </ol>
    <p>
      To change your mind before you click, press <kbd>Esc</kbd>, or the same button again.
    </p>
    <p>
      The palette shows one group at a time, and starts with <b>Opening</b>. Press a group's name to open it, and the one that was open closes. Press the name of the open one to close it. What you picked stays picked when its group closes. The app remembers which group is open, even after you reload the page, and uses it for the Existing and Proposed Plans alike.
    </p>
    <table>
      <thead>
        <tr><th scope="col">Group</th><th scope="col">What is in it, and where it goes</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Opening</th><td>Door, Window and Cased opening (a doorway with no door). These go in a Wall.</td></tr>
        <tr>
          <th scope="row">Cabinet</th>
          <td>
            Base (stands on the floor), Wall (hangs overhead), Tall (floor to top, such as a pantry) and Island.<br />
            Four <Link href="/help/existing#end-panels">End Panels</Link>: Base end panel, Wall end panel, Tall end panel and Refrigerator end panel.<br />
            Two <Link href="/help/existing#moldings">moldings</Link>: Riser molding and Crown molding. You don't drop these but <Link href="/help/existing#moldings">draw</Link> them, point by point.<br />
            All but the Island and the moldings turn their backs to a Wall when you drop them near one, and line up with the one beside them.
          </td>
        </tr>
        <tr>
          <th scope="row">Appliance</th>
          <td>Range, Cooktop, Wall oven, Fridge, Dishwasher, Microwave and Hood. All but the Cooktop, which sits in a Countertop, back onto a Wall like Cabinets. A Wall oven can also go <Link href="/help/existing#oven-opening">in a Tall Cabinet</Link>.</td>
        </tr>
        <tr><th scope="row">Fixture</th><td>Sink and Faucet. They stay just where you drop them.</td></tr>
        <tr>
          <th scope="row">Utility</th>
          <td>Water supply, Drain, Outlet, Switch, Light, Gas, HVAC register and Exhaust vent. Each is a Utility Point: a spot where water, power, gas or air reaches the kitchen or, for an Exhaust vent, where a hood's duct leaves the kitchen through a Wall or the ceiling.</td>
        </tr>
      </tbody>
    </table>
    <p>
      <b>“A door sits within a Wall: drop it on one.”</b> means the click was too far from any Wall. Click closer, or draw the Wall first. If a Wall is too short for a door or window, the app makes the door or window narrower to fit.
    </p>

    <h2 id="end-panels">Cover a side with an End Panel</h2>
    <p>
      An End Panel is a thin finished piece, bought separately, that covers the side of a Cabinet or a Fridge. Pick one from the <b>Cabinet</b> group and drop it near the side it covers. It slides over to touch it.
    </p>
    <p>
      An End Panel takes up room in the run, so a 36" Fridge between two of them needs 37 1/2". If the last Cabinet or Appliance reaches the end of its Wall and no other Wall meets it there, the End Panel goes past the end of the Wall to
      cover it.
    </p>
    <p>Each starts 3/4" wide, and you can change every size in its panel:</p>
    <table>
      <thead>
        <tr><th scope="col">End Panel</th><th scope="col">Depth</th><th scope="col">Height</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Base end panel</th><td>24"</td><td>34 1/2"</td></tr>
        <tr><th scope="row">Wall end panel</th><td>12"</td><td>30", hung 54" off the floor</td></tr>
        <tr><th scope="row">Tall end panel</th><td>24"</td><td>84"</td></tr>
        <tr><th scope="row">Refrigerator end panel</th><td>24"</td><td>That of the Wall it is against, if you gave the Wall a <b>Height</b>; or else the Space's <b>Ceiling height</b>; or else 84"</td></tr>
      </tbody>
    </table>
    <p>
      Type your <Link href="/help/existing#ceiling">Ceiling heights</Link> before you place a Refrigerator end panel. It takes its height only when you place it, and keeps it if you later move the panel or change the Wall or the Ceiling height.
    </p>
    <p>
      The plan draws an End Panel as a narrow strip without its name or width, so click it to see them. A Wall end panel's strip is dashed, because it hangs overhead. A Countertop runs over a Base end panel as it does over a Base Cabinet.
    </p>
    <p>
      In every list an End Panel is a Cabinet, with its own Task, Purchase and row on <To screen="cabinets" />. It has no <Link href="/help/existing#finished-sides">Finished Sides</Link>.
    </p>

    <h3 id="when-theres-no-room-for-one">When there's no room for one</h3>
    <p>
      <b>“No room for an End Panel here: move the Cabinets apart first.”</b> means it would overlap a Cabinet or an Appliance, such as where two of them touch, or run into another Wall at the end of its own. A new End Panel isn't placed.
      One you dragged goes back to where it was, and one you made wider keeps its old width.
    </p>
    <p>To put one between two Cabinets or Appliances that touch:</p>
    <ol>
      <li>Drag one of them more than 3" away.</li>
      <li>Drop the End Panel beside the other.</li>
      <li>Drag the first back until it touches the End Panel.</li>
    </ol>

    <h2 id="moldings">Finish the top of the Cabinets with molding</h2>
    <p>
      A Riser molding stands on top of your Wall or Tall Cabinets, flush with their fronts. A Crown molding starts at the top of the riser, or of the Cabinets if there is none, and stands out into the room. You draw each as one line that
      turns every corner it comes to.
    </p>

    <h3 id="draw-a-molding">Draw a molding</h3>
    <ol>
      <li>Place the Cabinets first, and any End Panels beside them. If you want a riser, draw it before the crown.</li>
      <li>Press <b>Riser molding</b> or <b>Crown molding</b> in the <b>Cabinet</b> group.</li>
      <li>Click where the molding starts, then each corner it turns, along the fronts of the Cabinets. To run it back along an exposed side, click the Cabinet's back corner too.</li>
      <li>To finish, click the last point again, double-click it, or press <kbd>Enter</kbd>. To go all the way round, such as over an island of Tall Cabinets, click the first point again.</li>
    </ol>
    <p>
      A point lands on the front or back corner of a Wall Cabinet, Tall Cabinet or End Panel within 3", marked with a dot, and otherwise on the nearest inch. Press <kbd>Backspace</kbd> to take back the last point, or <kbd>Esc</kbd> to
      cancel.
    </p>
    <p>You may see one of these messages:</p>
    <ul>
      <li><b>“A molding can't fold back on itself.”</b> That point would turn the line back over the one before, so click another.</li>
      <li><b>“A molding can't fold back on itself: close it from another point.”</b> The line back to the first point would do that.</li>
      <li><b>“A riser molding needs at least two points.”</b>, or the same of a crown. You pressed <kbd>Enter</kbd> too soon.</li>
    </ul>

    <h3 id="how-long-it-is">How long it is</h3>
    <p>
      As you draw, the plan shows the length of the line you are on, and the panel shows the <b>Total length, with miters</b>. That's the length to cut. Each line counts by the board it takes, from the furthest tip of its miters at one end
      to the furthest at the other.
    </p>
    <p>
      For example, a 3" deep crown round a 90" front with a 12" side at each end is 96" + 15" + 15", so 126". A line between an outside and an inside corner takes more board than either of its edges: with that crown, a 94" line takes 97".
      Nothing is added for saw cuts or mistakes.
    </p>

    <h3 id="which-side-its-on-and-how-high">Which side it's on, and how high</h3>
    <p>
      The crown stands out on the side away from the Cabinets, and the riser lies over them. If there are no Cabinets along the line, or some on both sides, the app picks a side. If it's the wrong one, click the molding and press <b>Flip
      side</b>.
    </p>
    <p>
      A riser starts 3/4" deep and a crown 3" deep, both 3" high. The bottom is at the highest top of the Wall and Tall Cabinets along it, or for a crown at the top of the riser. If there's nothing there, it's at 84".
    </p>
    <p>
      A molding stays as it is when you change, move or add Cabinets, and a crown stays at its height if you add a riser later. To move it up or down, type a new <b>Height off floor</b>.
    </p>

    <h3 id="change-a-molding">Change a molding</h3>
    <p>
      The plan draws a riser as a dark strip along the fronts and a crown as a pale strip before them, without a name or length. To pick one, click it. You can also click a little behind the fronts for a riser, or a little before them for a
      crown.
    </p>
    <ul>
      <li><b>To move one point,</b> drag the dot on it. Drag the molding anywhere else to move all of it.</li>
      <li>
        <b>To change a line's length,</b> type it under <b>Size and position</b>. The panel lists each line's length along the Cabinets as <b>Line 1</b>, <b>Line 2</b> and so on, numbered on the plan. That line stretches, and the rest
        shifts with it.
      </li>
      <li><b>To add or take away points,</b> delete the molding and draw it again.</li>
    </ul>
    <p>
      On the Proposed Plan, moving all of a molding you are keeping is a Relocate. Changing its shape or flipping it is a Modify.
    </p>
    <p>
      In every list a molding is a Cabinet, with its own Task, Purchase and row on <To screen="cabinets" />, where it is <Link href="/help/cabinets#stock-length">priced by the stock length</Link>.
    </p>

    <h2 id="draw-a-countertop">Draw a Countertop</h2>
    <ol>
      <li>Place the Cabinets first, then press <b>Countertop</b>.</li>
      <li>For a plain rectangle, drag from one corner to the opposite one.</li>
      <li>For any other shape, click each corner in turn. Then click the first corner again, or press <kbd>Enter</kbd>, to finish.</li>
    </ol>
    <p>Press <kbd>Esc</kbd> to give up. To start over, press <b>Countertop</b> again.</p>
    <p>
      Near a Cabinet's corner a dot appears and the Countertop snaps to it, reaching past the front by the <b>Overhang</b> shown at the side. The Overhang is 1 1/2" unless you type another. It's one setting for the whole Project, and
      changing it affects only what you draw afterwards.
    </p>
    <p>
      <b>“A Countertop must cover a Base Cabinet, Base end panel or Island.”</b> means it isn't over the middle of one. Draw it again over the Cabinets it rests on. If the message also says it <b>“needs at least three corners”</b>, click
      more corners before you finish.
    </p>

    <h2 id="backsplash">Place a Backsplash</h2>
    <p>A Backsplash is a rectangle of wall covering, such as tile, on one side of one Wall.</p>
    <ol>
      <li>Press <b>Backsplash</b>, then click the side of the Wall it goes on.</li>
      <li>Under <b>Details</b>, type its <b>Material</b>, such as Zellige.</li>
      <li>Under <b>Size and position</b>, check its <b>Start along Wall</b>, <b>Width</b>, <b>Height</b> and <b>Height off floor</b>.</li>
    </ol>
    <p>
      Where a Countertop runs along that side of the Wall, the Backsplash starts and ends with it, sits on top of it and is 18" high. Anywhere else it is 30" wide, from 36" to 54" off the floor. After that it's on its own, so changing the
      Countertop doesn't change it.
    </p>
    <p>For a taller stretch, such as behind a range, place a second one.</p>
    <p>
      The plan shows a Backsplash as a thin strip along the Wall, without a name. The strip takes up no room, so it is never too close to anything. To see its real size, look at the Elevation of that side of the Wall on
      the <To screen="elevations" /> page, or at the <To screen="3d-model" />.
    </p>

    <h3 id="where-a-backsplash-fits">Where a Backsplash fits</h3>
    <p>
      Two on the same side of a Wall can touch, side by side or one above the other, but not overlap. A new one is made to fit the room there is. If you see one of these messages, it couldn't go where you wanted:
    </p>
    <ul>
      <li><b>“No room for a Backsplash there: click a side of a Wall that another leaves free.”</b> There is no room, or you clicked too far from a Wall.</li>
      <li><b>“That would overlap another Backsplash on this side of the Wall.”</b> or <b>“A Backsplash must stay within its Wall”</b>. The app refused the size or place you asked for, and kept the old one.</li>
    </ul>
    <p>
      A Backsplash goes along when you move or turn its Wall. If you make the Wall too short for it, it is moved back, and made narrower if it still doesn't fit.
    </p>
    <p>
      If you place or correct one on the Existing Plan where another lies on the <To screen="proposed" />, the Proposed Plan keeps what it has. The difference is in its Changes list.
    </p>

    <h2 id="draw-flooring-and-spaces">Draw Flooring and Spaces</h2>
    <p>A Space is a named area of a plan, such as Kitchen or Dining. Changes and costs are grouped by Space. Flooring is an area of one floor material.</p>
    <ol>
      <li>Press <b>Flooring</b> or <b>Space</b>.</li>
      <li>Type the <b>Material</b> or the <b>Name</b> at the side. For your first Space, “Kitchen” is filled in for you.</li>
      <li>Click each corner of the area, then click the first corner again or press <kbd>Enter</kbd>.</li>
    </ol>
    <p>
      If something is missing, the app says <b>“Flooring needs at least three corners and a material”</b> or <b>“Space needs at least three corners and a name”</b>. It keeps your corners, so add what is needed, then press <kbd>Enter</kbd>.
    </p>

    <h2 id="edit-element">Select, move and change a Plan Element</h2>
    <ul>
      <li>
        <b>To select one,</b> click it with <b>Select</b> on, and its panel opens. That works for a Space too. Click a Countertop, Flooring or a Space on its outline or its label. To close the panel, click an empty part of the plan.
      </li>
      <li><b>To move one,</b> drag it. A door, window, cased opening or Backsplash slides along its Wall in steps of 1/16". A Wall takes what is on it or against it along. It joins other Walls, or lines up with them, as it does <Link href="/help/existing#draw-walls">when you draw it</Link>, and otherwise moves in steps of 1/16" too. Zoom in for the smallest steps.</li>
      <li>
        <b>To put a door, window, cased opening or Backsplash at an exact place,</b> type its <b>Start along Wall</b> under <b>Size and position</b>. That is how far its nearer side is from the start of the Wall, the end the Wall was first
        drawn from. If you don't know which end that is, type 0: it goes to that end, unless another Backsplash is in the way of a Backsplash. Then type the distance you want.
      </li>
      <li>
        <b>To change one,</b> type a new value in the panel. It is saved when you press <kbd>Enter</kbd> or <kbd>Tab</kbd>, or click anywhere else, even on another Plan Element. In a Cabinet's <b>Notes</b>, <kbd>Enter</kbd> starts a new
        line instead.
      </li>
    </ul>

    <h3 id="when-things-are-stacked">When things are stacked</h3>
    <p>
      Where Cabinets, Appliances and Fixtures are stacked, such as a Wall Cabinet over a Base Cabinet, the highest off the floor is in front, so a click selects that one. End Panels and moldings are in front of them all. To select another,
      use <Link href="/help/existing#stacked-here">Stacked here</Link>. The outline of what you selected shows in front of whatever is stacked with it.
    </p>

    <h3 id="when-a-value-cant-be-used">When a value can't be used</h3>
    <p>Its field turns red and keeps what you typed, so you can correct it.</p>
    <p>
      If you close the panel or its section instead, or go on to another Plan Element, the old value stays and a message says so, such as <b>“Width not changed: “abc” can't be used here.”</b> The message goes the next time you press on the
      plan. A <Link href="/help/existing#sides">Side</Link> of a Countertop or a size of a <Link href="/help/existing#backsplash">Backsplash</Link> may give its own reason. So may the <b>Start along Wall</b> of an Opening, such
      as <b>“An Opening must stay within its Wall: this one can start from 0" to 88" along it.”</b>
    </p>

    <h2 id="sections">Open a section of the panel</h2>
    <p>
      The panel's fields are in sections. Press a section's heading to open it, and the one that was open closes. Press the heading of the open one to close it. With the keyboard, press <kbd>Tab</kbd> to reach a heading,
      then <kbd>Enter</kbd> or <kbd>Space</kbd>.
    </p>
    <p>
      When you select a Plan Element or a Space, its panel opens at the section of fields you last opened. If it doesn't have that section, it opens at its first one. The app remembers it, even after you reload the page.
    </p>
    <p>
      If a section is too tall for the window, scroll inside it. The other headings, and the buttons at the foot of the panel, stay in view. On a phone, scroll the page.
    </p>
    <p>
      Every plan also has a <b>Legend</b> section, which explains the marks on the plan. The others depend on what you select:
    </p>
    <table>
      <thead>
        <tr><th scope="col">Selected</th><th scope="col">Its sections</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Any Plan Element</th><td>Above the sections, <b>Space</b>: the Space it stands in, or none. The app works this out.</td></tr>
        <tr>
          <th scope="row">Wall</th>
          <td>
            <b>Details</b>: <b>Load-bearing</b>, <b>Join with in-line Wall</b> and links to its <b>Elevations</b>.<br />
            <b>Size and position</b>: <b>Length</b>, <b>Angle (°)</b>, <b>Thickness</b> and <b>Height</b>. See <Link href="/help/existing#correct-wall">Correct a Wall</Link>.
          </td>
        </tr>
        <tr>
          <th scope="row">Opening</th>
          <td>
            <b>Size and position</b>: <b>Start along Wall</b>, how far it is from the end its Wall was first drawn from, <b>Width</b>, <b>Height</b> and <b>Sill height</b>, how far its bottom edge is off the floor. It can't be wider than its
            Wall. A new <b>Width</b> keeps its middle where it is, if there is room.<br />
            <b>Door</b>, for a door only: its <b>Door type</b>, and buttons to flip it.
          </td>
        </tr>
        <tr>
          <th scope="row">Cabinet, Appliance, Fixture</th>
          <td>
            <b>Details</b>: <b>Name</b> (your own label, such as Pantry) and <b>Finish</b>. A Cabinet also has its <Link href="/help/existing#cabinet-code">Cabinet Code</Link>, <Link href="/help/existing#inside-finish">Inside finish</Link> and <Link href="/help/existing#finished-sides">Finished Sides</Link> (neither on an End Panel or molding) and <Link href="/help/existing#cabinet-notes">Notes</Link>. An Appliance or Fixture also lists the <b>Utility Points</b> that serve it, and a fridge or microwave has its <Link href="/help/existing#appliance-doors">Doors</Link>. A Cabinet, End Panel or Appliance in an <Link href="/help/elevations#island-elevations">Island Group</Link> has links to the group's <b>Elevations</b>.<br />
            <b>Size and position</b>: <b>Width</b>, <b>Depth</b>, <b>Height</b> and <b>Height off floor</b>. <b>Angle (°)</b> shows only when it isn't against a Wall, and <Link href="/help/existing#correct-wall">goes in steps of 5°</Link>. A <Link href="/help/existing#moldings">molding</Link> has the length of each line, its total and <b>Flip side</b> in place of <b>Width</b> and <b>Angle (°)</b>.<br />
            <b>Hookups</b>, for an Appliance or Fixture: <Link href="/help/existing#hookups">what it takes</Link>, such as a circuit or gas.<br />
            <b>Cutout</b>, for a cooktop, wall oven, microwave, dishwasher, fridge or sink: <Link href="/help/existing#cutout">the opening it fits into</Link>.<br />
            <b>Front</b>, for a Cabinet but not an End Panel or molding: its <Link href="/help/existing#front">Front</Link>.
          </td>
        </tr>
        <tr>
          <th scope="row">Utility Point</th>
          <td>
            <b>Details</b>: <b>Serves</b>, the Appliances and Fixtures <Link href="/help/existing#serves">that use it</Link>, and, for an outlet, switch or light, the <b>Volts</b> and <b>Amps</b> of its circuit, such as 120 and 20. Leave blank what you don't know. In a Project from before these two fields, <b>Was:</b> shows what was typed as its Rating if either couldn't be read from it, until you fill in both.<br />
            <b>Size and position</b>: <b>Height off floor</b>.
          </td>
        </tr>
        <tr>
          <th scope="row">Countertop</th>
          <td>
            <b>Details</b>: <b>Material</b>, and how many Cabinets it spans.<br />
            <b>Size and position</b>: a length for each <b>Side</b>, and <b>Counter height</b>.
          </td>
        </tr>
        <tr>
          <th scope="row">Backsplash</th>
          <td>
            <b>Details</b>: <b>Material</b>.<br />
            <b>Size and position</b>: <b>Start along Wall</b>, <b>Width</b>, <b>Height</b> and <b>Height off floor</b>. See <Link href="/help/existing#backsplash">Place a Backsplash</Link>.
          </td>
        </tr>
        <tr><th scope="row">Flooring</th><td><b>Details</b>: <b>Material</b>. It can't be blank.</td></tr>
        <tr>
          <th scope="row">Space</th>
          <td>
            <b>Details</b>: <b>Name</b>, which can't be blank.<br />
            <b>Size and position</b>: <b>Ceiling height</b>. Leave that blank until you have measured it.
          </td>
        </tr>
      </tbody>
    </table>

    <h2 id="stacked-here">Pick from a stack</h2>
    <p>
      When you click a Cabinet, Appliance, Fixture, Countertop or Backsplash where others are stacked, its panel starts with a <b>Stacked here</b> list of them all, from highest to lowest. A row looks like <b>Wall Cabinet · 30" wide · 54"
      up</b>. “Up” is its height off the floor, and a Cabinet Code comes last. What is selected is marked.
    </p>
    <ol>
      <li>Click the stack. For a range under a hood, click the hood.</li>
      <li>Click a row of the list to select that one. The list stays, so you can go on to another.</li>
      <li>Drag it on the plan to move it, or double-click it to duplicate it, unless it is a Countertop or Backsplash. It stays selected even where something else is in front, and what is in front stays where it is.</li>
    </ol>
    <p>
      To click something else that lies over the selected Cabinet, Appliance, Fixture or Backsplash, use the list, or click an empty part of the plan first. You can always click a Utility Point over it. A selected Countertop is different: a
      click inside it selects what is there.
    </p>
    <p>Walls, Openings, Flooring, Spaces and Utility Points are never in the list.</p>
    <p>
      The list goes by the spot you clicked. Sometimes you select a Plan Element without clicking it, as when you place it or choose it from the Changes list. Then, or if you have moved it since, the list goes by its center.
    </p>

    <h2 id="cabinet-code">Give a Cabinet its Cabinet Code</h2>
    <p>
      A Cabinet Code is what suppliers' catalogs call a Cabinet, such as B24 for a Base 24" wide or SB36 for a Sink Base 36" wide. Click the Cabinet and, under <b>Details</b>, type it in <b>Cabinet Code</b> as your supplier writes it.
    </p>
    <p>
      While the field is blank, a usual code for that kind and size shows in grey. It's only a suggestion and is not saved, so type it if it is right. An Island, End Panel or molding gets none, nor does a size that isn't whole inches.
    </p>
    <p>Once you've typed a code, you'll see it here:</p>
    <ul>
      <li>
        The plan shows it in place of Base, Wall, Tall or Island, unless the Cabinet has a <b>Name</b> of its own. So do <To screen="permits" /> and <To screen="budget" />. On the plan, an End Panel or molding shows neither.
      </li>
      <li><To screen="purchases" /> show it after the kind, such as “Base B24”, whatever the Cabinet's Name.</li>
    </ul>
    <p>
      The code stays as you typed it if you resize the Cabinet, and a replacement starts with the same code. Check it both times.
    </p>
    <Note>The code is only a label, so it never makes a Change. But if you change it after the Cabinet is ordered or its work is done, you get a warning on <To screen="purchases" />, <To screen="tasks" /> or <To screen="subcontractors" />.</Note>

    <h2 id="door-swing">Set how a door opens</h2>
    <ol>
      <li>Click the door. A new door is a Swing door.</li>
      <li>Choose its <b>Door type</b>. Its size and place stay the same: <b>Width</b> is always that of the whole Opening.</li>
      <li>Press the buttons below to turn it the way it opens. Only those that suit its type are there.</li>
    </ol>
    <table>
      <thead>
        <tr><th scope="col">Door type</th><th scope="col">How it opens</th><th scope="col">Buttons</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Swing</th><td>One leaf on hinges, opening to one side of its Wall.</td><td><b>Flip hinges</b> hangs it from the other end of its Opening. <b>Flip side</b> opens it to the other side of its Wall.</td></tr>
        <tr><th scope="row">Double Swing</th><td>Two leaves that meet in the middle and open to the same side, such as French doors.</td><td><b>Flip side</b></td></tr>
        <tr><th scope="row">Saloon</th><td>Two leaves that each swing to both sides.</td><td>None</td></tr>
        <tr><th scope="row">Pocket</th><td>Slides into its Wall. It is drawn partly shut, with its pocket dashed.</td><td><b>Flip slide</b> sends it the other way.</td></tr>
        <tr><th scope="row">Barn</th><td>Slides along the face of its Wall. It is drawn partly shut, with its slide dashed.</td><td><b>Flip slide</b>, and <b>Flip side</b> to hang it on the other face.</td></tr>
      </tbody>
    </table>
    <p>The plan shows the result at once, on screen and in print. If you try another type and come back, the door opens the way it did before.</p>
    <p>
      A Pocket or Barn door needs as much clear Wall beside it as it is wide. If there is less, the <b>Door</b> section of its panel says why, such as <b>“No room to slide this way: the Wall ends 20" from the door.”</b> or <b>“there is a
      Window 10" from the door.”</b> It's only a warning. To put it right, press <b>Flip slide</b>, move the door or make it narrower.
    </p>

    <h2 id="ceiling">Check that everything fits under the ceiling</h2>
    <ol>
      <li>Click a Space on its outline or its label.</li>
      <li>Type its <b>Ceiling height</b> and press <kbd>Enter</kbd>. If the ceiling slopes, use its lowest height. It shows under the Space's name on the plan, on screen and in print.</li>
    </ol>
    <p>
      From then on, a Cabinet, Appliance, Fixture, Opening or Utility Point that reaches above the ceiling says so in its panel, such as <b>“Too tall: its top is at 96", but the Kitchen's ceiling is 90".”</b> It's only a warning. Check
      its <b>Height</b> and its <b>Height off floor</b> or <b>Sill height</b>, or the Ceiling Height.
    </p>
    <p>
      The same goes for a Wall with a <b>Height</b> of its own. If an Opening in it, or a Wall Cabinet or Wall end panel hung on it, reaches above the Wall, you'll see something like <b>“Too tall: its top is at 80", but its Wall is 42"
      high.”</b> One too tall for both its Wall and the ceiling shows both notes.
    </p>
    <p>To go back to having no Ceiling Height, clear the field.</p>

    <h2 id="sides">Set the Sides of a Countertop</h2>
    <p>
      While a Countertop is selected, its Sides are numbered on the plan to match the fields under <b>Size and position</b>, and the Side you are typing in lights up. Type a length and press <kbd>Enter</kbd>.
    </p>
    <p>The other Sides keep their lengths as far as the shape allows, so sometimes a length can't work:</p>
    <ul>
      <li><b>“Side 1 can be at most…”</b> or <b>“must be at least…”</b>: stay within the length it gives, or change another Side first.</li>
      <li><b>“That length would make the Countertop's outline cross itself.”</b>: try a length closer to the old one, or delete the Countertop and draw it again.</li>
    </ul>

    <h2 id="serves">Connect a Utility Point to what it serves</h2>
    <ol>
      <li>Click the Utility Point, such as the Drain below a sink.</li>
      <li>Under <b>Serves</b>, tick each Appliance or Fixture that uses it.</li>
    </ol>
    <p>
      From then on, moving the sink moves its Drain too. When you select the Utility Point, a dashed line joins it to each thing it serves. When you select one of those, a line joins the two.
    </p>
    <p>
      A Utility Point can serve several, as when a dishwasher shares the sink's Drain. It moves only with the first one you ticked, which <b>Moves with</b> names. Moving the others leaves it where it is.
    </p>
    <p>
      To separate them, untick one. If you untick or delete the one it moves with, the Utility Point stays where it is. From then on it moves with the next one you ticked, if any.
    </p>
    <p>
      For a hood, place an <b>Exhaust vent</b> where its duct leaves the kitchen, and tick the hood under <b>Serves</b>. Don't use an HVAC register for it, because a register blows air in.
    </p>

    <h2 id="hookups">Record what an Appliance or Fixture takes</h2>
    <ol>
      <li>Click the Appliance or Fixture, and open <b>Hookups</b> in its panel.</li>
      <li>
        Press <b>Fill in usual hookups</b>. For a range or cooktop, press <b>Usual for electric</b> or <b>Usual for gas</b> instead. This replaces whatever is there.
      </li>
      <li>Correct what is different: the <b>Volts</b> and <b>Amps</b> of its circuit, and a tick each for <b>Gas</b>, <b>Water supply</b>, <b>Drain</b> and <b>Exhaust vent</b>. Leave blank what it doesn't take or you don't know.</li>
    </ol>
    <p>A faucet has no such button, because the sink's Hookups cover the water supply.</p>
    <p>The usual ones are only typical, so check the maker's instructions. They are:</p>
    <table>
      <thead>
        <tr><th scope="col">Item</th><th scope="col">Circuit</th><th scope="col">Other Hookups</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Range or cooktop, electric</th><td>240 V 40 A</td><td></td></tr>
        <tr><th scope="row">Range or cooktop, gas</th><td>120 V 15 A</td><td>Gas</td></tr>
        <tr><th scope="row">Wall oven</th><td>240 V 30 A</td><td></td></tr>
        <tr><th scope="row">Fridge</th><td>120 V 15 A</td><td>Water supply</td></tr>
        <tr><th scope="row">Dishwasher</th><td>120 V 15 A</td><td>Water supply, drain</td></tr>
        <tr><th scope="row">Microwave</th><td>120 V 20 A</td><td></td></tr>
        <tr><th scope="row">Hood</th><td>120 V 15 A</td><td>Exhaust vent</td></tr>
        <tr><th scope="row">Sink</th><td></td><td>Water supply, drain</td></tr>
      </tbody>
    </table>
    <p>
      On the <To screen="proposed" />, the app then <Link href="/help/proposed#hookup-warnings">checks them</Link> against the Utility Points that serve the item. The <To screen="packet" /> lists them too.
    </p>
    <p>If you duplicate or replace the item, the duplicate or the new one starts with the same Hookups.</p>
    <Note>Hookups describe the item, not work to be done, so they never make a Change or a Task, even after the item is ordered.</Note>

    <h2 id="appliance-doors">Say how a fridge's or microwave's doors are hinged</h2>
    <ol>
      <li>Click the fridge or microwave, and find <b>Doors</b> under <b>Details</b> in its panel.</li>
      <li>Choose <b>Hinged left</b> or <b>Hinged right</b>, as you stand facing it, or for a fridge <b>Pair of doors</b>.</li>
    </ol>
    <p>
      Until you choose, it has the usual doors, and the panel says which, such as <b>“Usual: pair of doors”</b>. That's a pair for a fridge 30" wide or more, and hinged left for a narrower one or a microwave. The usual ones follow the width
      if you change it. What you choose stays, until you choose <b>Usual</b> again.
    </p>
    <p>
      The <To screen="3d-model" /> draws the doors that way, and on the <To screen="proposed" /> the app <Link href="/help/proposed#clearance">checks that they hit nothing</Link> as they open.
    </p>
    <p>If you duplicate or replace the item, the duplicate or the new one starts with the same doors.</p>
    <Note>Doors describe the item, not work to be done, so they never make a Change or a Task, even after the item is ordered.</Note>

    <h2 id="cutout">Record the cutout an Appliance or sink takes</h2>
    <p>
      The cutout is the opening it fits into. Your cabinet installer and countertop fabricator work from it. A cooktop, wall oven, microwave, dishwasher, fridge or sink can have one. A range, hood or faucet can't.
    </p>
    <ol>
      <li>Click the item, and open <b>Cutout</b> in its panel.</li>
      <li>Type its <b>Cutout width</b>, <b>Cutout height</b> and <b>Cutout depth</b> from the maker's instructions, such as <b>28 1/2</b>. Leave blank any you don't know, and empty one to clear it.</li>
    </ol>
    <p>
      The <To screen="packet" /> lists the lengths you give, such as “28 1/2" wide, 20 1/2" deep”. If you're buying the item, they're on <To screen="purchases" /> too, under its name.
    </p>
    <p>
      A copy of the item keeps its cutout, but a new one that replaces it starts with none, because another model may need a different one.
    </p>
    <Note>A cutout is only for information. The item is still drawn at its overall size, and the app doesn't check that it fits the Cabinet. A cutout never makes a Change, a Task or a warning, even after the item is ordered.</Note>

    <h2 id="inside-finish">Say what the inside of a Cabinet looks like</h2>
    <p>
      The inside of a Cabinet is often another material than its doors, such as maple in a Cabinet painted white. Base, Wall and Tall Cabinets and Islands have an <b>Inside finish</b> for it. End Panels and moldings don't.
    </p>
    <ol>
      <li>Click the Cabinet, and open <b>Details</b> in its panel.</li>
      <li>Below <b>Finish</b>, type its <b>Inside finish</b>, such as <b>maple</b>, <b>white</b> or <b>painted gray</b>. Empty it to clear it.</li>
    </ol>
    <p>
      The <To screen="3d-model" /> draws the shelves, roll-out trays, drawer boxes and the rest of the inside in it. Blank means you haven't recorded one, and the inside is then drawn as natural wood. Plans and Elevations don't show it.
      If the Cabinet is one to buy, <To screen="cabinets" /> says “inside: maple” under its Finish, and so does the <To screen="packet" /> once you have added a Cabinet Line.
    </p>
    <p>A copy of the Cabinet has the same one, and so does a new one that replaces it.</p>
    <Note>On the Proposed Plan, changing it on a Cabinet you are keeping is a Modify, such as “inside finish: maple → white”. If you change it after the Cabinet is ordered or its work is done, you get a warning. Set it back and both go away.</Note>

    <h2 id="finished-sides">Mark the Finished Sides of a Cabinet</h2>
    <p>
      Some Cabinets need a Finished Side because it will be seen, such as at the end of a run. If a separate piece covers that side instead, place an <Link href="/help/existing#end-panels">End Panel</Link>.
    </p>
    <ol>
      <li>Click the Cabinet, and open <b>Details</b> in its panel.</li>
      <li>Below <b>Inside finish</b>, tick <b>Finished left side</b>, <b>Finished right side</b> or both.</li>
    </ol>
    <p>
      Left and right are as you stand facing the Cabinet's front, the heavy edge on the plan, however it is turned. The plan itself doesn't mark Finished Sides. If the Cabinet is one to buy, <To screen="cabinets" /> lists them
      under <b>Finished sides</b>, and so does the <To screen="packet" /> once you have added a Cabinet Line.
    </p>
    <p>A copy of the Cabinet starts with neither ticked. A new one that replaces it starts with the same ones.</p>
    <Note>A Finished Side is part of the Cabinet, not a label. On the Proposed Plan, changing one on a Cabinet you are keeping is a Modify, such as “finished left side: no → yes”. If you change one after the Cabinet is ordered or its work is done, you get a warning. Set it back and both go away.</Note>

    <h2 id="front">Set a Cabinet's Front</h2>
    <p>
      The Front is the Cabinet's face: rows of drawers, doors, false fronts, open shelves and oven openings, from top to bottom. The plan doesn't draw it, but the <To screen="elevations" /> and the <To screen="3d-model" /> do. Base, Wall and Tall Cabinets
      and Islands have one. End Panels and moldings don't.
    </p>
    <p>
      Until you set one, a Cabinet has the usual Front for its kind and width, with a false front under a sink or cooktop. To set your own:
    </p>
    <ol>
      <li>Click the Cabinet and open <b>Front</b> in its panel.</li>
      <li>Choose a <b>Front Layout</b>: Drawer over doors, Drawer + 2 ROT, Full-height doors, 3 drawers, 4 drawers, False front over doors, Upper and lower doors, Glass doors, Open shelves or, for a Tall Cabinet, Pantry or Single Oven 2 Door, 3 Drawer. It fills in the rows below.</li>
      <li>To change a row, choose what it is beside its number: <b>Drawer</b>, <b>Single door</b>, <b>Pair of doors</b>, <b>False front</b>, <b>Open shelf</b> or <b>Oven opening</b>. <b>Row 1</b> is the top one.</li>
      <li>For a single door, choose which side its <b>hinges</b> are on, as you stand facing it. Tick <b>glass</b> for glass doors.</li>
      <li>For doors with roll-out trays behind them, type how many under <b>roll-out trays</b>, from 0 to 4. See <Link href="/help/existing#roll-out-trays">below</Link>.</li>
      <li>For doors without trays, type how many shelves are behind them under <b>shelves</b>, from 0 to 8, or leave it empty. See <Link href="/help/existing#shelves">below</Link>.</li>
      <li>Type a row's <b>height</b>. The last row has none to type. It takes what is left, so the rows always add up to the Cabinet's height, toe kick included.</li>
      <li><b>Add row</b> splits the last row in two. <b>Remove row</b> gives a row's height to the last one.</li>
    </ol>
    <p>To go back, choose <b>Usual</b> under <b>Front Layout</b>. The usual Front follows the Cabinet's size and a sink or cooktop over it. One you set stays as you set it.</p>
    <p>
      If a height leaves no room for the last row, it's outlined in red and not saved. When there is no room for another row, <b>Add row</b> is greyed out. If you make the Cabinet too short for its rows, they all shrink to fit.
    </p>
    <p>A copy of the Cabinet, or a new one that replaces it, starts with the same Front.</p>
    <Note>The Front is part of the Cabinet. On the Proposed Plan, changing it on a Cabinet you are keeping is a Modify, such as “front: drawer over doors → 3 drawers”. If you change it after the Cabinet is ordered or its work is done, you get a warning. Set it back and both go away. Putting a sink over a Cabinet whose Front you never set is no Change to that Cabinet.</Note>

    <h3 id="shelves">Shelves behind doors</h3>
    <p>
      Every row of doors has a <b>shelves</b> box, on Wall Cabinets too. While it is empty, the <To screen="3d-model" /> draws one or two shelves, whichever suits the height of the row. Type a number to set how many there are. <b>0</b> means none, which
      is not the same as an empty box. Empty the box to go back to one or two.
    </p>
    <p>
      If you type anything else but a whole number from 0 to 8, the box is outlined in red and the number isn't saved. A row has shelves or roll-out trays, never both: once you give it trays, its number of shelves goes and so does the box. Make the trays
      0 to get the box back, empty. If you make a row something other than doors, its number goes too. <b>Add row</b> copies the last row with its number.
    </p>
    <p>
      <b>Pantry</b> is a Front Layout for Tall Cabinets: upper doors with 3 shelves behind them, over lower doors with 4 roll-out trays. They meet 54" off the floor, or halfway up a Cabinet that doesn't reach past that. They are pairs of doors if the
      Cabinet is more than 24" wide, and single doors otherwise.
    </p>
    <p>The <To screen="elevations" /> don't show these shelves, as they are behind the doors. An <b>Open shelf</b> is a row of its own, with no door.</p>

    <h3 id="roll-out-trays">Roll-out trays</h3>
    <p>
      ROT is short for roll-out tray: a low, open box on slides behind a door, which you pull out once the door is open. Companies use it in their SKUs, such as “B24-ROT/2” for a 24" Base Cabinet with two.
    </p>
    <p>
      <b>Drawer + 2 ROT</b> fills in a 6" drawer over a door with 2 trays behind it, or over a pair of doors if the Cabinet is more than 24" wide. Only Base Cabinets and Islands have it in their list. A Tall Cabinet has <b>Pantry</b>, with 4. To have a
      different number in any of these, type it beside the row's doors. Wall Cabinets can't have any.
    </p>
    <p>
      If you make a row something other than doors, its trays go. <b>Add row</b> copies the last row with its trays. An empty box is the same as 0. If you type anything else but a whole number from 0 to 4, the box is outlined in red and the number isn't saved.
    </p>
    <p>The <To screen="elevations" /> don't show trays, as they are behind the doors. The <To screen="3d-model" /> does once you open those.</p>

    <h3 id="oven-opening">A Tall Cabinet for a wall oven</h3>
    <p>
      An <b>Oven opening</b> is a plain frame round a hole, for an oven to go in. It can be any row of a Front. To set up a Cabinet for a single oven:
    </p>
    <ol>
      <li>Click a Tall Cabinet and open <b>Front</b> in its panel.</li>
      <li>
        Under <b>Front Layout</b>, choose <b>Single Oven 2 Door, 3 Drawer</b>. It fills in a pair of doors, a 31 1/2" oven opening and 3 drawers. The drawers and the toe kick take the bottom 34 1/2", and the doors take what is left at the top. In a
        Cabinet less than 72" high, every row is lower.
      </li>
      <li>In the palette, open <b>Appliance</b>, click <b>Wall oven</b>, then click the Cabinet on the plan. You can also drag <b>Wall oven</b> onto the Cabinet.</li>
    </ol>
    <p>
      The oven starts in the middle of the opening, 3" narrower than the Cabinet, 2" lower than the opening and as deep as the Cabinet. In a 33" Cabinet that is 30" wide and 29 1/2" high. If the Cabinet has more than one oven opening, the oven goes in the
      highest one without an oven. If none is free, or you place it anywhere else, it starts at its usual size and height off the floor.
    </p>
    <p>
      The oven is an Appliance of its own, so type its real size in its panel, and its <Link href="/help/existing#cutout">cutout</Link> if you know it. Changing the Cabinet later doesn't move or resize the oven, and the app doesn't check that the oven fits or that an
      opening has one. Dragging the oven moves it out beside the Cabinet.
    </p>

    <h2 id="cabinet-notes">Write Notes on a Cabinet</h2>
    <p>
      Click a Cabinet and, under <b>Details</b>, type reminders in <b>Notes</b>, such as “soft-close hinges” or “filler strip on left”. Press <kbd>Enter</kbd> for a new line. They are saved when you leave the field, by
      pressing <kbd>Tab</kbd> or clicking anywhere else. Empty the field to remove them.
    </p>
    <p>
      If the Cabinet is one to buy, its Notes on the Proposed Plan are also on <To screen="cabinets" />, where you can edit them too. Once you have added a Cabinet Line, they're in the <To screen="packet" /> as well.
    </p>
    <p>A copy of the Cabinet, or a new one that replaces it, starts with no Notes.</p>
    <Note>Notes are only for you: they never make a Change or a warning, even after the Cabinet is ordered. For real work, change the Cabinet itself or add a Task.</Note>

    <h2 id="duplicate">Duplicate a Plan Element</h2>
    <p>
      With <b>Select</b> on, double-click a Cabinet, Appliance, Fixture, Opening or Utility Point, or select it and press <b>Duplicate</b> in its panel. The copy is selected, so you can go on to change or move it. Press <b>Undo</b> if you
      didn't mean to.
    </p>
    <p>To make a run of the same Cabinet, double-click the first one again for each one you need. You can't duplicate Walls, Countertops, Backsplashes, Flooring and Spaces.</p>
    <p>
      The copy is the same in every way, Cabinet Code and Door type included, but has no <b>Name</b>, <b>Notes</b> or <Link href="/help/existing#finished-sides">Finished Sides</Link> yet. No Utility Points serve it, and a Utility Point's copy serves nothing.
    </p>
    <p>Where the copy goes depends on what it is:</p>
    <ul>
      <li><b>A Cabinet, Appliance or Fixture</b> goes against the right-hand end of the original, as you see it standing in front. If something is there, or the Wall ends, it goes against the left-hand end, or else in the nearest free spot in line with it.</li>
      <li><b>A door or window</b> goes beside the original in the same Wall, on whichever side there is room, or else in the nearest free stretch of that Wall.</li>
      <li><b>A Utility Point</b> goes 6" to the right of the original, or a further 6" along while another is in the way.</li>
    </ul>
    <p><b>“No room beside this Base Cabinet.”</b> means there is no free spot as wide as it along that Wall, so nothing was added.</p>

    <h2 id="delete-a-plan-element-or-a-space">Delete a Plan Element or a Space</h2>
    <p>Select it, then press the red <b>Delete</b> button in its panel, or the <kbd>Del</kbd> key. Press <b>Undo</b> if you didn't mean to.</p>
    <Note>Deleting a Wall also deletes the doors and windows in it. Cabinets and Appliances against it stay, standing free.</Note>

    <h2 id="measure">Measure a distance</h2>
    <ol>
      <li>Press <b>Ruler</b>.</li>
      <li>Click where the Measurement starts. A small circle shows where the end will land.</li>
      <li>Click where it ends. A yellow tape stays on the plan, with the distance to the nearest 1/16".</li>
      <li>Click twice more for another, or press <kbd>Esc</kbd> to go back to Select.</li>
    </ol>
    <p>If you clicked the wrong first point, press <kbd>Esc</kbd> once. That drops it and keeps the Ruler on.</p>
    <p>Near an item, an end snaps to the first of these within reach:</p>
    <ol>
      <li>A corner, or a point where the edges of two items cross.</li>
      <li>The middle of an edge.</li>
      <li>For the second end, the spot on an edge straight across from the first.</li>
      <li>The nearest spot on an edge.</li>
    </ol>
    <p>
      Anywhere else, it lands on the floor, to the nearest inch. Walls are measured from their faces, doors and windows from their two sides, and Utility Points from their center. An end doesn't snap to a Space or a Backsplash. Zoom in to pick between points that are close together.
    </p>
    <p>
      An end stays with what it snapped to when you move, turn, resize or replace that. If the second end was straight across from the first, it slides along its edge to stay so. An end on the floor stays where it is.
    </p>
    <p>
      To see what a Measurement is between, or to delete it, click its tape with <b>Select</b> on. Then press <b>Delete Measurement</b>, or the <kbd>Del</kbd> key. You can't drag its ends or type a distance, so to correct one, delete it and measure again.
    </p>
    <p>
      If a tape is in the way, drag it to either side with <b>Select</b> on. It stays the same length and still measures the same two points. A dashed yellow line joins each end of the tape to its point. To put the tape back, drag it close to the line between those points and it snaps into place.
    </p>
    <p>
      Clear <b>Show measurements</b> to hide the tapes on this page. They are then left out when you print it, and out of this plan in the <Link href="/help/packet">Project Packet</Link>. If the Ruler is on, this also goes back to Select. Pressing <b>Ruler</b> shows them again. Undo doesn't change this setting.
    </p>
    <p>Each plan page has its own Measurements: one you make here isn't on the <To screen="proposed" /> or the <To screen="change-plan" />. A Measurement is never a Change.</p>
    <Note>If you delete an item, its Measurements go too, and Undo brings them back. If you join two Walls into one, you can lose those on one of them.</Note>

    <h2 id="corrections">Correct the Existing Plan after you have started on the Proposed Plan</h2>
    <p>
      An edit here is a Correction. It says the drawing was wrong, not that you want the kitchen changed, so it never makes a Change. The app carries a Correction into the Proposed Plan for you:
    </p>
    <ul>
      <li>Whatever you haven't touched on the Proposed Plan follows the Correction.</li>
      <li>Whatever you have changed there stays as you chose it. This goes detail by detail: a sink you moved keeps its new place, but takes a corrected width.</li>
      <li>
        A Wall's Length goes end by end. An end you moved on the Proposed Plan stays, and the other follows. Say you made a 120" Wall 132" there by moving its right end. If you now correct it to 122" here by moving its left end, it becomes 134" on the Proposed Plan.
      </li>
      <li>Whatever you add here is added there too.</li>
      <li>Whatever you delete here goes there too, unless you had changed it there. Then it stays on the Proposed Plan, as something to add. A door or window can't stay without its Wall, though.</li>
    </ul>

    <h2 id="names">Read the names and widths</h2>
    <p>Every Cabinet, Appliance and Fixture has its width just inside its front, the heavy edge, and its name just outside it. End Panels and moldings have neither. A Faucet always has its width after its name.</p>
    <p>
      A line runs from each side of that width to the sides of the item, ending in arrows, like the dimensions on a blueprint. The lengths of Walls, doors, windows and cased openings have the same lines beside the Wall, with a short tick at each end of what they
      measure. Where there is no room for the arrows, you see only the number: zoom in, and those of a short Wall or a narrow door, window or cased opening appear. A width after a name has no arrows. If you click a line, you click what is under it.
    </p>
    <h3 id="move-a-length">Move a length out of the way</h3>
    <p>
      With <b>Select</b> on, drag the number of a length to either side. You can do this for a Wall, door, window or cased opening, and for the width of a Cabinet, Appliance or Fixture. It moves by whole inches, and only straight out from what it measures. If you just click the number, you select its item.
    </p>
    <p>To move the item itself, drag it by any other part. If a Wall's number is over a Cabinet, press the Cabinet beside the number, or zoom in: the number then covers less of it.</p>
    <p>
      Outside a Cabinet, Appliance or Fixture, or beside a Wall, a moved length has a thin line from each of its ends back to what it measures. Names stay where they are. To put a length back, drag it close to its usual place and it snaps there.
    </p>
    <p>
      A moved length stays the same distance from its item when you move, turn, resize or replace that. Each plan page has its own places for the lengths, which are also used when you print it and in the <Link href="/help/packet">Project Packet</Link>. Moving a length is never a Change. A width after a name can't be moved.
    </p>
    <h3 id="stacked-names">Stacked names and widths</h3>
    <p>
      Where one stands over another, such as a Wall Cabinet over a Base Cabinet, their names are stacked in front. The lowest off the floor is nearest the front, and the highest is furthest out. For a DB21-3 with a W2127 and then a W2112
      above it, read DB21-3, W2127, W2112, going away from the front.
    </p>
    <p>
      The width inside is that of the one at the bottom. One above it has its own width after its name, such as <b>Sink 33"</b>, or only its name if it is just as wide as what is at the bottom.
    </p>
    <p>
      A name that would run into another, or into the label of a Space or Flooring, moves further out. It stays centred on what it names, so look straight back from it to find that. A name can also lie over whatever is in front, such as an
      Island or a Wall. If you click it, you click what is under it.
    </p>

    <h2 id="what-the-marks-mean">What the marks mean</h2>
    <p>This is the legend. You can also open it next to any plan: press <b>Legend</b> in the panel at the side.</p>
    <Legend screen="existing" />

    <h2 id="print-plan">Print a plan to scale</h2>
    <ol>
      <li>Press <b>Print</b>. The whole plan is printed, however far you have zoomed in.</li>
      <li>In your browser's print window, choose Letter paper and print at 100% (actual size). “Fit to page” would spoil the scale.</li>
    </ol>
    <p>
      The app picks the largest scale that fits one sheet, from 1/2" to 1/16" for each foot. It prints the scale with the plan, along with the legend, so you can measure on the paper with a ruler.
    </p>

    <h2 id="shortcuts">Keyboard and mouse shortcuts</h2>
    <p>On a Mac, use <kbd>⌘</kbd> for <kbd>Ctrl</kbd>.</p>
    <table>
      <thead>
        <tr><th scope="col">Do this</th><th scope="col">To</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Turn the wheel</th><td>Zoom in or out around the pointer</td></tr>
        <tr><th scope="row">Drag with the middle button</th><td>Move the plan, whichever tool is on</td></tr>
        <tr><th scope="row">Drag an empty part of the plan</th><td>Move the plan, with Select on</td></tr>
        <tr><th scope="row">Drag a Plan Element</th><td>Move it, with Select on</td></tr>
        <tr><th scope="row">Drag a Measurement's tape</th><td>Move it to one side, with Select on</td></tr>
        <tr><th scope="row">Drag the number of a length</th><td>Move it out of the way, with Select on</td></tr>
        <tr><th scope="row">Double-click a Cabinet, Appliance, Fixture, Opening or Utility Point</th><td>Duplicate it, with Select on</td></tr>
        <tr><th scope="row">Drag from the palette</th><td>Place a Plan Element</td></tr>
        <tr><th scope="row">Drag with Countertop on</th><td>Draw a rectangular Countertop</td></tr>
        <tr><th scope="row"><kbd>Enter</kbd></th><td>Finish a Countertop, Flooring, Space or molding; in a field, use the value you typed, or start a new line in Notes</td></tr>
        <tr><th scope="row"><kbd>↑</kbd> or <kbd>↓</kbd></th><td>In an <b>Angle (°)</b> field, go up or down by 5°</td></tr>
        <tr><th scope="row"><kbd>Esc</kbd></th><td>Stop the run of Walls, or cancel what you are placing or drawing and go back to Select; with one end of a Measurement placed, drop that end</td></tr>
        <tr><th scope="row"><kbd>Del</kbd> or <kbd>Backspace</kbd></th><td>Delete what is selected; while drawing a molding, <kbd>Backspace</kbd> takes back its last point</td></tr>
        <tr><th scope="row"><kbd>Ctrl</kbd>+<kbd>Z</kbd></th><td>Undo</td></tr>
        <tr><th scope="row"><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> or <kbd>Ctrl</kbd>+<kbd>Y</kbd></th><td>Redo</td></tr>
      </tbody>
    </table>
    <p>Undo and Redo work the same way on every screen you can edit. The wheel and both ways to move the plan also work on the Change Plan, where Undo and Redo are for its Measurements and the lengths you move there.</p>
  </>
)

export const ProposedHelp = () => (
  <>
    <p>
      The Proposed Plan is your kitchen as you want it when the Project is finished. It starts as a copy of the <To screen="existing" />. Each difference you make becomes a Change, and the app uses your Changes to make your Tasks, Purchases and
      Permit suggestions.
    </p>

    <h2 id="draw-the-new-kitchen">Draw the new kitchen</h2>
    <p>
      Drawing here works just as it does on the Existing Plan, and nothing you do here affects that plan. If you need a reminder, see <Link href="/help/existing#draw-walls">drawing Walls</Link>, <Link href="/help/existing#place">placing Plan Elements</Link>,{' '}
      <Link href="/help/existing#edit-element">moving, editing and deleting them</Link>, <Link href="/help/existing#duplicate">duplicating them</Link>, <Link href="/help/existing#measure">measuring a distance</Link> and the <Link href="/help/existing#shortcuts">shortcuts</Link>.
    </p>
    <Note>If you find that you measured something wrong, correct it on the Existing Plan. If you correct it here, the app takes your mistake for work to be done.</Note>

    <h2 id="see-your-changes">See your Changes</h2>
    <p>
      As you edit, the <b>Changes</b> list at the side grows. Its heading gives the number of Changes and what the Project should cost, such as <b>Changes (12) · $18,450.00</b>. The list is open while nothing is selected. If something is
      selected, press the heading to open it.
    </p>
    <p>Changes are grouped by Space, with those outside every Space under “No Space”. There are five Change Kinds:</p>
    <table>
      <thead>
        <tr><th scope="col">Change Kind</th><th scope="col">What you did</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Add</th><td>Placed or drew something that isn't there today.</td></tr>
        <tr><th scope="row">Remove</th><td>Deleted something that is there today.</td></tr>
        <tr><th scope="row">Relocate</th><td>Moved something to another place, or turned it.</td></tr>
        <tr><th scope="row">Modify</th><td>Kept something but changed it, such as its size, finish, Inside finish, Finished Sides or Front. The old and new values are listed below it.</td></tr>
        <tr><th scope="row">Replace</th><td>Swapped something for a new one, with the Replace button.</td></tr>
      </tbody>
    </table>
    <p>
      Click a Change to select its Plan Element. For a ceiling, that selects its Space. A Remove selects nothing, because the item is gone. The list stays open after you click, so press a heading above it when you want to see the fields.
    </p>
    <p>
      If you move something and also alter it, it's both a Relocate and a Modify. Put it back as it was and its Change goes away.
    </p>
    <p>Some edits never make a Change, because nobody has to do any work for them: giving something a name, and drawing, renaming or reshaping a Space.</p>

    <h2 id="changes-cost">See what your Changes cost</h2>
    <p>
      The amount in the heading of the <b>Changes</b> list, such as <b>$18,450.00</b>, is what the whole Project should cost. It's the Expected <b>Total</b> from the <To screen="budget" />, Contingency included, and it updates as you draw,
      drag, undo and redo. You'll find it on the <To screen="change-plan" /> too, and it prints with the list.
    </p>
    <p>
      If you see something like <b>“3 not priced”</b> below it, the amount isn't complete yet. That many Changes have no cost yet for their work or what they buy, so the amount leaves them out. A Change is priced once it has any one of these:
    </p>
    <ul>
      <li>an accepted Quote that covers it</li>
      <li>a Purchase price</li>
      <li>a cost from a <Link href="/help/purchases#unit-prices">Unit Price</Link></li>
      <li>an Allowance, which is a rough cost you type under <b>Allowance ($)</b> on the <To screen="budget" /></li>
    </ul>
    <p>A Permit fee alone doesn't price a Change. If a Change is free, such as a Wall you take out yourself, type 0 as its Allowance.</p>

    <h2 id="change-how-a-door-opens">Change how a door opens</h2>
    <p>
      Choose another Door type or flip the door, as you do <Link href="/help/existing#door-swing">on the Existing Plan</Link>. That's a Modify, with the Task “Change Door”. If you set the door back, the Change goes away.
    </p>
    <p>The list describes the difference as you see it on the plan:</p>
    <ul>
      <li>another type: <b>“Door type: Swing → Saloon”</b></li>
      <li>a flipped door: <b>“hinges: left → right”</b> or <b>“opens to: bottom → top”</b></li>
      <li>a sliding door: <b>“slides: left → right”</b> or <b>“hangs on: bottom → top”</b></li>
    </ul>

    <h2 id="cut-a-wall-down-or-build-it-up">Cut a Wall down, or build it up</h2>
    <p>
      Click the Wall and type its new <b>Height</b>. To run it all the way to the ceiling, clear the field.
    </p>
    <p>
      That's a Modify, such as <b>“height: to the ceiling → 42"”</b>. It makes the Tasks “Change Wall”, “Close up” and “Finish”, and more if the Wall is load-bearing. If you set the height back, the Change goes away.
    </p>

    <h2 id="raise-or-lower-a-ceiling">Raise or lower a ceiling</h2>
    <ol>
      <li>On the <To screen="existing" />, click the Space's label and type its <b>Ceiling height</b> as it is today.</li>
      <li>Come back here and do the same with the height you want.</li>
    </ol>
    <p>
      You need both heights: if either plan has no Ceiling Height for the Space, there's no Change. With both, you get a Modify of the <b>Ceiling</b>. Unlike other edits to a Space, this one is real work, so it makes the Tasks “Change ceiling”,
      “Close up” and “Finish” and has a line in the <To screen="budget" />.
    </p>

    <h2 id="replace-something-with-a-new-one">Replace something with a new one</h2>
    <p>
      Use Replace when you'll buy a new one, such as a new fridge or new tile for a Backsplash. If you're keeping the old one and only altering it, just edit it, which is a Modify.
    </p>
    <ol>
      <li>Select what you'll replace, such as the old fridge.</li>
      <li>Press <b>Replace</b> in its panel. A new one takes its place and is selected. It's the same in every way, except that a Cabinet's Notes and an item's <Link href="/help/existing#cutout">cutout</Link> aren't copied.</li>
      <li>Type the new one's sizes and finish, and move it if you like.</li>
    </ol>
    <p>You can replace anything but a Wall or a Space. If you delete the new one later, the old one counts as removed.</p>

    <h2 id="bring-back-something-you-removed">Bring back something you removed</h2>
    <p>Find its Remove in the Changes list and press <b>Restore</b> beside it. It comes back just as it is on the Existing Plan.</p>
    <p>
      To see which item a Remove is about first, point at it in the list, or move to its <b>Restore</b> with the Tab key. Its <Link href="/help/change-plan#change-plan-read-the-drawing">ghost</Link> shows on the plan, faded and dashed, where Restore would put it. A Wall's
      shows with the Openings and Backsplashes that come back with it. The ghost goes when you move away, and it never prints. The plan doesn't move to show it, so if you can't see it, zoom out. It doesn't show on a touch screen.
    </p>
    <p>Sometimes you'll see one of these under a Remove, and its <b>Restore</b> can't be pressed. Pointing at it still shows its ghost:</p>
    <ul>
      <li><b>“Restore its Wall first”</b>, beside a door, window or Backsplash. You removed the Wall it belongs to as well. Restore the Wall, and this comes back with it.</li>
      <li><b>“Another Backsplash is in its place”</b>. One you added is in the way, so move or delete that first.</li>
    </ul>

    <h2 id="clearance">When things are too close, too far apart or short of counter</h2>
    <p>
      The app checks this plan against guidelines for kitchens. Where something doesn't meet one, you'll see a Clearance Warning: an exclamation mark in a triangle. Click one of the things it's about, and the panel says what's wrong, such as{' '}
      <b>“Dishwasher too far from sink: Dishwasher is 40" from Sink, the nearest. The guideline is 36" at most.”</b> The <To screen="overview" /> lists it too.
    </p>
    <table>
      <thead>
        <tr><th scope="col">What is checked</th><th scope="col">The guideline</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Dishwasher to sink</th><td>36" or less</td></tr>
        <tr><th scope="row">Work aisle</th><td>42" wide or more</td></tr>
        <tr><th scope="row">Walkway</th><td>36" wide or more</td></tr>
        <tr><th scope="row">Beside an open dishwasher</th><td>21" or more to stand, on each side</td></tr>
        <tr><th scope="row">Open door</th><td>Hits no Cabinet, Appliance or other door</td></tr>
        <tr><th scope="row">Range or cooktop</th><td>None of its width under a window</td></tr>
        <tr><th scope="row">Counter beside a sink</th><td>24" on one side and 18" on the other</td></tr>
        <tr><th scope="row">Counter beside a range or cooktop</th><td>15" on one side and 12" on the other</td></tr>
        <tr><th scope="row">Counter near a fridge, microwave or wall oven</th><td>15" in any one place</td></tr>
      </tbody>
    </table>
    <p>
      These are only warnings, and the app never refuses what you draw. The checks look at the plan as it stands, so they also mark problems your kitchen already has. The marks are only on the Proposed Plan, not on the Existing Plan or the
      Change Plan.
    </p>

    <h3 id="fix-a-warning-or-accept-it">Fix a warning, or accept it</h3>
    <p>A warning goes once the plan meets the guideline. Depending on the warning, you might:</p>
    <ul>
      <li>move the dishwasher and the sink closer together, or the dishwasher further from a corner</li>
      <li>move the two sides of an aisle or walkway further apart</li>
      <li>move an Appliance away from what its door hits (for a door in a Wall, <b>Flip hinges</b> or <b>Flip side</b> may be enough)</li>
      <li>move a range out from under the window</li>
      <li>put more counter beside a sink, range or fridge</li>
    </ul>
    <p>
      If you can live with it, press <b>Accept</b> under the warning in the panel. Its mark goes, and so does its line on the Overview. The panel of each item it's about still says so, such as{' '}
      <b>“Accepted: dishwasher too far from sink, 40"”</b>. To bring the warning back, press <b>Undo</b> under that.
    </p>
    <p>
      You're accepting the figure as it is now: the distance, reach or width, or the lengths of counter the warning gives. If it gets longer or shorter, the warning comes back. Moving both items together doesn't bring it back, and neither
      does changing a name, Finish or Cabinet Code.
    </p>

    <h3 id="dishwasher-to-sink">Dishwasher to sink</h3>
    <p>
      Each dishwasher should be 36" or less from the sink nearest it, measured in the shortest straight line between the two. The mark is half way along that line. If there's no sink on the plan, there's nothing to check.
    </p>

    <h3 id="work-aisles">Work aisles</h3>
    <p>
      A work aisle is the floor between two runs that face each other. It should be 42" wide or more. A warning looks like this: <b>“Work aisle too narrow: Island and Base Cabinet are 38" apart between counter edges. The guideline is 42" at
      least.”</b> The mark is in the aisle, where it's narrowest.
    </p>
    <ul>
      <li>
        <b>Counter edges are what count.</b> Countertops reach past the Cabinets, so an aisle is narrower than the space between the Cabinets. With the usual Overhang of 1 1/2" on both sides, Cabinets 44" apart leave an aisle of 41". Where you
        haven't drawn a Countertop yet, the app uses the Project's Overhang for a Base Cabinet, an Island and a dishwasher. It measures a range, fridge or Tall Cabinet from its own front.
      </li>
      <li>
        <b>What is checked:</b> Base and Tall Cabinets, Islands, ranges, fridges, dishwashers and wall ovens that stand on the floor. They're checked by their fronts, and an Island by all four sides. A wall oven with a height off the floor isn't
        checked. Things that touch, or have a Wall between them, have no aisle.
      </li>
      <li>
        <b>One warning per aisle.</b> However many Cabinets are along it, the warning names the two items closest together. Past a Wall across it, or a break in the runs wider than 42", it counts as another aisle.
      </li>
    </ul>

    <h3 id="proposed-walkways">Walkways</h3>
    <p>
      You should have a walkway 36" wide or more from each door or cased opening to every other one, and to the front of each sink, range, cooktop and fridge. Picture a circle 36" across that has to roll the whole way, from touching the doorway to
      touching the other doorway or the item. If it can't get there, you get a warning such as <b>“Walkway too narrow: There is 30" to walk through between Island and Wall. The guideline is 36" at least.”</b>
    </p>
    <p>
      The width it gives is the widest circle that can pass that spot. If it says 0", what stands on the floor closes the way off altogether. The mark is in the middle of the narrow spot, and the warning names the things on either side. Click
      either one, even the Wall, to see it in the panel.
    </p>
    <ul>
      <li><b>What is fine:</b> a narrow gap with a good way around it, and a narrow doorway. You can reach a sink or cooktop in an Island from either side.</li>
      <li>
        <b>What narrows a walkway:</b> Walls, and what stands on the floor. That's Base and Tall Cabinets, Islands, End Panels, ranges, fridges, dishwashers and wall ovens, with the edges of Countertops as for an aisle. Wall Cabinets, hoods,
        microwaves, wall ovens off the floor and open doors don't count.
      </li>
      <li><b>Doorways:</b> a walkway never goes through one doorway on its way somewhere else.</li>
      <li>
        <b>One warning per problem.</b> A long narrow stretch has one warning, where it's narrowest, and so do two narrow spots between the same two things. If a work aisle warning already covers the gap, even one you accepted, you don't get a
        second one.
      </li>
    </ul>

    <h3 id="room-beside-an-open-dishwasher">Room beside an open dishwasher</h3>
    <p>
      You need 21" or more to stand on each side of a dishwasher's open door, before anything at a right angle to it. The usual trouble spot is an inside corner, where the run turns. A warning such as{' '}
      <b>“Too little room beside dishwasher: There is 6" to stand between Dishwasher and Base Cabinet. The guideline is 21" at least.”</b> names the nearest item on that side, and the mark is between the two. Each side is checked by itself, so you
      can get two.
    </p>
    <p>
      The room is measured from the dishwasher's side to the edge of the counter, as for an aisle, or to the front of a range, fridge, Tall Cabinet or wall oven that stands on the floor. The app looks only as far out as the door reaches, 27". It
      ignores Walls, and anything in line with the dishwasher or opposite it.
    </p>

    <h3 id="doors-that-hit-something">Doors that hit something</h3>
    <p>
      An open door should hit no Cabinet, Appliance or other door. A warning looks like this: <b>“Door conflict: Dishwasher, open, reaches 2" into Range. The guideline is that an open door hits no Cabinet, Appliance or other door.”</b> The
      distance is the least that either one would have to move to clear the other, in whichever direction that is. If two doors hit each other only when both are open, it says <b>“both open, overlap by”</b> and how far. The mark is where the two
      overlap.
    </p>
    <p>These are the doors it checks:</p>
    <ul>
      <li>A dishwasher's, which reaches 27" out from its front, and a range's or wall oven's, which reaches 20". Those are usual sizes, so check yours.</li>
      <li>
        The <Link href="/help/existing#appliance-doors">doors</Link> of a fridge or microwave, over the quarter circle each passes over as it opens to 90°. A single door reaches out as far as the item is wide, and each of a pair half that.
      </li>
      <li>A Swing, Double Swing or Saloon door in a Wall, over all the floor its leaves pass over.</li>
    </ul>
    <p>
      It doesn't check Pocket and Barn doors, the doors of Cabinets, or an Appliance's door against a Cabinet the Appliance is built into. Things that only touch, or are at different heights off the floor, don't count.
    </p>

    <h3 id="a-range-or-cooktop-under-a-window">A range or cooktop under a window</h3>
    <p>
      None of a range or cooktop's width should be under a window in the Wall behind it. A warning such as <b>“Range or cooktop under a window: Range has 15" of its width under Window. The guideline is that none of it is.”</b> says how much is, and
      the mark is over that part.
    </p>
    <p>
      For a cooktop, the Wall that matters is the one behind the Base Cabinet it's in. A cooktop in an Island is never marked. The plan doesn't say whether a window opens, so every window counts.
    </p>

    <h3 id="counter-to-set-things-down-on">Counter to set things down on</h3>
    <p>The counter beside a sink or an Appliance, where you set things down, is its Landing Area. How much you need depends on the item.</p>
    <p>
      <b>A sink, range or cooktop</b> needs counter on both sides: 24" and 18" for a sink, 15" and 12" for a range or cooktop. Either side may be the longer one. A warning such as{' '}
      <b>“Too little landing area: Range: 18" of counter on the left and 9" on the right; it needs 15" on one side and 12" on the other.”</b> gives the length on each side, left and right as you stand facing the item. The mark is on the side that's
      short, or on the item if both are.
    </p>
    <p>
      <b>A fridge, microwave or wall oven</b> needs 15" of counter in any one of these places:
    </p>
    <ul>
      <li>beside it</li>
      <li>across from it, for a fridge or wall oven</li>
      <li>above or below it, for a microwave or wall oven</li>
    </ul>
    <p>
      Beside a microwave, or a fridge with a single door, only the side with the handle counts. That's the side opposite the hinges its <Link href="/help/existing#appliance-doors">doors</Link> have. A warning such as{' '}
      <b>“Too little landing area: Fridge: 6" of counter beside its handle; it needs 15" there or across from it.”</b> gives the length beside it. For a wall oven, or a fridge with a pair of doors, that's the longer of the two sides. The mark is on
      the side of the handle, or on the item if either side would do.
    </p>
    <p>If the length isn't what you expected, this is how the app measures it:</p>
    <ul>
      <li>
        <b>What counts as counter:</b> it has to be 16" deep or more, and 28" to 45" off the floor. Above or below an item, any depth will do. Where you haven't drawn a Countertop yet, a Base Cabinet, an Island or a dishwasher counts as counter,
        with the Project's Overhang at its front, and at every side of an Island.
      </li>
      <li>
        <b>Where it ends:</b> counter beside an item runs straight out from it, along the front of the counter. It ends where the counter does, or at an inside corner, a Tall Cabinet, a fridge, a range or cooktop, or another sink. A dishwasher
        under the counter doesn't end it. Nor does an End Panel or a gap of up to 3", but those add nothing to the length.
      </li>
      <li><b>Around a corner:</b> only the 24" side of a sink may go on around an inside corner, and only if there's 3" or more of counter before the corner.</li>
      <li><b>Between two items:</b> the counter counts in full for both.</li>
      <li>
        <b>Where it starts:</b> for an item in a Tall Cabinet, at the side of that Cabinet. For a microwave over a range or cooktop, at the side of the range or cooktop.
      </li>
      <li>
        <b>Across from an item:</b> the counter's edge must be 48" or less from the item's front, with 15" of it within the item's width. There can't be a Wall between them, or a Cabinet or Appliance that stands on the floor.
      </li>
      <li><b>Above or below an item:</b> the counter has to run across 15" of the item's width.</li>
      <li><b>Sinks and cooktops:</b> the part of the counter that one takes up doesn't count.</li>
    </ul>

    <h2 id="hookup-warnings">When an Appliance or Fixture lacks a Hookup</h2>
    <p>
      Once you've given an item its <Link href="/help/existing#hookups">Hookups</Link>, the app checks that the Utility Points <Link href="/help/existing#serves">that serve it</Link> provide them. If one doesn't, you get a Hookup Warning. It has the same mark as a Clearance Warning, on the
      item, and the item's panel says what's wrong, such as <b>“Hookup not provided: Range takes 240 V 40 A, but its outlet is 120 V 20 A.”</b> The <To screen="overview" /> lists it too.
    </p>
    <p>
      To put it right, add or correct the Utility Point, tick the item under the Utility Point's <b>Serves</b>, or correct the item's Hookups. As with clearances, the app never refuses what you draw.
    </p>
    <p>
      If you can live with it, press <b>Accept</b> under the warning in the panel. Its mark goes, and so does its line on the Overview, and the panel says <b>“Accepted: Range takes 240 V 40 A, but its outlet is 120 V 20 A.”</b> To bring the warning
      back, press <b>Undo</b> under that. It also comes back by itself if that Hookup or an outlet's circuit changes.
    </p>
    <p>What each Hookup needs:</p>
    <ul>
      <li><b>Gas, a water supply, a drain or an exhaust vent</b> needs a Utility Point of that kind. An HVAC register is not an exhaust vent. A dishwasher and a sink can share one Drain: tick both under its <b>Serves</b>.</li>
      <li><b>A circuit</b> needs an outlet, not a switch or light, with the same volts and at least the amps. If several outlets serve the item, one that matches is enough.</li>
    </ul>
    <p>And how volts and amps are compared:</p>
    <ul>
      <li>110, 115, 120 and 125 volts count as the same, and so do 220, 230, 240 and 250. 208 matches only 208.</li>
      <li>If the outlet's <b>Volts</b> or <b>Amps</b> is blank, the warning says what's unknown, such as <b>“its outlet is 240 V with unknown amps”</b>.</li>
      <li>If you gave the item only volts or only amps, only that one is checked.</li>
      <li>An outlet with more amps than the item takes gets no warning. The app doesn't check whether a breaker is too big for an item, so ask your electrician.</li>
    </ul>

    <h2 id="proposed-print-it">Print it</h2>
    <p>Press <b>Print</b>. The Changes list prints with the plan, and any Clearance or Hookup Warnings are marked on it. See <Link href="/help/existing#print-plan">printing a plan to scale</Link>.</p>
  </>
)

export const ChangePlanHelp = () => (
  <>
    <p>
      The Change Plan lays every Change over one drawing, so you can see at a glance what goes, what comes and what moves. It's useful to show a Subcontractor or your building authority. You can <Link href="/help/change-plan#measure-the-change-plan">measure</Link> on it and move its lengths out of the way, but not edit it, so to alter a Change, edit
      the <To screen="proposed" />.
    </p>

    <h2 id="change-plan-read-the-drawing">Read the drawing</h2>
    <p>Whatever stays as it is looks the same as on the other plans. Everything else has the colour of its Change:</p>
    <table>
      <thead>
        <tr><th scope="col">Change Kind</th><th scope="col">How it looks</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Add</th><td>Lime green, with a heavier outline.</td></tr>
        <tr><th scope="row">Remove</th><td>Red.</td></tr>
        <tr><th scope="row">Relocate</th><td>Sky blue, with an arrow from the old place to the new one.</td></tr>
        <tr><th scope="row">Replace</th><td>Magenta.</td></tr>
        <tr><th scope="row">Modify</th><td>Amber. A Plan Element that is both moved and modified is amber too, with an arrow. A Space whose Ceiling Height changes has an amber outline and shows its new height.</td></tr>
      </tbody>
    </table>
    <p>
      Something faded and dashed is a ghost. It shows where a removed, replaced or moved Plan Element stands today. Press <b>Legend</b> beside the plan to see these marks drawn.
    </p>

    <h3 id="names-and-widths">Names and widths</h3>
    <p>
      <Link href="/help/existing#names">Names and widths</Link> are where they are on the <To screen="proposed" />. A ghost's name is faded, as are the lines and arrows of its lengths. Where the ghost shares its spot with something on the Proposed Plan, its name is further out than the names there.
    </p>
    <p>You can <Link href="/help/existing#move-a-length">move a length</Link> here too. That of a ghost and that of the item it shows the old place of are moved separately.</p>
    <p>
      For a B24 replaced by a B27, with a W2430 above, read B27, W2430 24" and a faded B24 24", going away from the front. The width inside is the B27's. If the ghost is just as wide as what is now at the bottom, it has only its name.
    </p>
    <p>Where nothing takes a ghost's place, its width is inside it and its name just outside its front, both faded.</p>

    <h2 id="find-a-change">Find a Change</h2>
    <ul>
      <li><b>From the plan:</b> click a Plan Element, or the label of a Space whose Ceiling Height changes, and a bar marks its Change in the list.</li>
      <li><b>From the list:</b> click a Change, and its Plan Element or Space gets a heavier outline on the plan. A Cabinet, Appliance, Fixture, Countertop or Backsplash's outline shows in front of whatever is stacked with it.</li>
      <li>
        <b>By pointing at a Remove:</b> point at one in the list, or move to its name with the Tab key, and its ghost gets that heavier outline until you move away. A Wall's Openings and Backsplashes that went with it get one too. What you
        clicked stays selected. This doesn't work by touch.
      </li>
    </ul>
    <p>The heading of the Changes list shows <Link href="/help/proposed#changes-cost">what they cost</Link>.</p>

    <h2 id="measure-the-change-plan">Measure a distance</h2>
    <p>
      <b>Ruler</b> works as <Link href="/help/existing#measure">on the Existing Plan</Link>. Here you can also measure from a ghost, such as from where a sink stands today to where it will be. If you undo or take back a Change, a Measurement to
      something no longer drawn goes with it. You can drag a tape to one side here too.
    </p>
    <p><b>Undo</b> and <b>Redo</b> here are only for Measurements. They never change either plan.</p>

    <h2 id="move-around-and-print">Move around and print</h2>
    <p>
      The wheel, dragging and <b>Reset view</b> work as on the <To screen="existing" />. <b>Print</b> gives you the plan to scale with its legend and the Changes list. See <Link href="/help/existing#print-plan">printing a plan to scale</Link>.
    </p>
  </>
)

export const ElevationsHelp = () => (
  <>
    <p>
      An Elevation shows one side of one Wall, or of one <Link href="/help/elevations#island-elevations">Island Group</Link>, as you stand in the room facing it. Everything on it is at its true place, size and height off the floor: Openings, Cabinets, End
      Panels, moldings, Countertops, <Link href="/help/existing#backsplash">Backsplashes</Link>, Appliances, Fixtures and Utility Points.
    </p>
    <p>
      The app works an Elevation out from a plan, so you can't edit it here. To alter anything, edit the <To screen="existing" /> or <To screen="proposed" />.
    </p>

    <h2 id="choose-an-elevation">Choose an Elevation</h2>
    <p>
      First choose the Existing or the Proposed Plan in <b>Plan</b>. The page opens on the Proposed Plan. Then choose the Elevation in one of these ways:
    </p>
    <ul>
      <li><b>From the list:</b> the <b>Elevation</b> list is grouped by Space. A Space's Island Groups come after its Walls.</li>
      <li>
        <b>From the key plan:</b> click a side of a Wall or Island Group on this small plan beside the drawing (below it on a phone). There's a letter at each side you can choose, and the Wall or Island Group you are looking at is
        highlighted. Point at a letter to see its whole name.
      </li>
      <li>
        <b>From the Existing or Proposed Plan:</b> with <b>Select</b> on, click a Wall, or a Cabinet, End Panel or Appliance in an Island Group. Open <b>Details</b> in its panel, and follow a link beside <b>Elevations</b>.
      </li>
    </ul>
    <p>
      The page's address keeps the plan and the Elevation, so you can bookmark one, and your browser's Back button goes back to the one before. If that side is gone since, the page says so and shows another.
    </p>

    <h2 id="which-elevations-there-are">Which Elevations there are</h2>
    <ul>
      <li>They are lettered clockwise within each Space, from the one nearest the top of the plan: <b>Kitchen A</b>, <b>Kitchen B</b> and so on. The letters can change when you add, move or delete Walls.</li>
      <li>With no Spaces drawn, they are <b>Elevation A</b>, <b>Elevation B</b> and so on, for the sides facing the room. Once you draw a Space, a side that faces none has no Elevation.</li>
      <li>A Wall that meets another partway along splits that side of it into two Elevations.</li>
      <li>A side less than 12" wide has none, unless something is on it.</li>
    </ul>
    <Note>
      Inside a room, an Elevation is as wide as its Wall's <b>Length</b> on the plan, unless another Wall meets that side partway along. Then there is an Elevation on each side of that Wall. On the outside of a room, an Elevation takes in the Corners too, so it is wider.
      So a 12' Wall between two Corners 4 1/2" across is 12' wide inside the room, and 12' 9" wide outside.
    </Note>

    <h2 id="island-elevations">Elevations of an Island Group</h2>
    <p>
      An Island Group is the Cabinets, End Panels and Appliances that stand on the floor away from the Walls and touch each other, or are under one Countertop. It might be a single Island, or Base Cabinets back to back with a dishwasher
      among them.
    </p>
    <p>
      It needs at least one Cabinet, so a fridge or range alone has no Elevations. Two that stand apart are two groups, until one Countertop is over both.
    </p>

    <h3 id="their-names">Their names</h3>
    <p>
      An Island Group has one Elevation for each of its four sides, lettered clockwise from the side nearest the top of the plan: <b>Kitchen Island A</b> to <b>Kitchen Island D</b>. Two groups in one Space are <b>Kitchen Island 1
      A</b>, <b>Kitchen Island 2 A</b> and so on. With no Spaces drawn, they are <b>Island A</b> and so on. Once you draw a Space, a group in none has no Elevations.
    </p>
    <p>
      A peninsula has three. The end against the Wall, or against a Cabinet attached to it, has none. That Cabinet is on its Wall's Elevation, with its part of a Countertop they share.
    </p>

    <h3 id="what-each-side-shows">What each side shows</h3>
    <ul>
      <li><b>Fronts</b> that face that side. A back, an end, or an item turned to another angle is a plain outline. What is completely hidden behind something nearer isn't drawn.</li>
      <li><b>What is overhead:</b> hoods, Wall Cabinets with their moldings, lights and exhaust vents over the group or its Countertop show at their heights, an exhaust vent or a light on every side.</li>
      <li>
        <b>Any other Utility Point</b> is on one side only: the nearest, if it is within 6" of it. One further in is dashed, on the side that the front of its Cabinet or Appliance faces. If that side has no Elevation, it is on the nearest
        that has.
      </li>
    </ul>
    <p>There is no Wall behind it, so no Wall height and no line about a Ceiling Height.</p>

    <h3 id="where-its-measured-from">Where it's measured from</h3>
    <p>
      An Island Group is measured from the ends of what stands on the floor, not from the edges of its Countertop. That is where <b>“from left”</b> starts, and what the widths add up to.
    </p>
    <p>
      How far the Countertop reaches past each end has its own figure, at either end of the whole width. For 96" of Cabinets under a 99" Countertop, you'll see <b>1 1/2"</b>, <b>96"</b> and <b>1 1/2"</b>. A light over that reach can
      be <b>“past the left end”</b>.
    </p>

    <h2 id="elevations-read-the-drawing">Read the drawing</h2>
    <h3 id="elevations-cabinets">Cabinets</h3>
    <p>
      Each Cabinet has its name or Cabinet Code, and its <Link href="/help/existing#front">Front</Link>, as you set it or else the usual one for its kind and width. These are the marks on it:
    </p>
    <ul>
      <li>The line near the floor is its toe kick.</li>
      <li>The dashed V on a door points to the side its hinges are on.</li>
      <li>A short line across a row is a drawer. A plain row without one is a false front or an open shelf.</li>
      <li>A dark hole in a plain frame is an <Link href="/help/existing#oven-opening">oven opening</Link>. A wall oven in it covers the hole.</li>
      <li>A second outline inside a door is glass.</li>
    </ul>

    <h3 id="what-shows-and-what-doesnt">What shows, and what doesn't</h3>
    <ul>
      <li>On a Wall's Elevation, only what is against the Wall shows. What stands away from it is on the Elevations of its <Link href="/help/elevations#island-elevations">Island Group</Link>, if it is in one.</li>
      <li>Sinks, faucets and cooktops show when they are over one of the Cabinets on the Elevation.</li>
      <li>A Countertop or molding that turns a corner shows only its part along this Wall. The rest is on the next Wall's Elevation.</li>
      <li>A plain thin outline at either end is a Cabinet, End Panel or Appliance on the next Wall, standing in the corner. Its Front is on that Wall's Elevation.</li>
    </ul>

    <h3 id="elevations-backsplashes">Backsplashes</h3>
    <p>
      A Backsplash is a green rectangle on the Wall, behind everything else, with any door or window it meets cut out. It says its material, or “Backsplash” if it has none, and how high it is from bottom to top, such as <b>“Zellige 18"
      high”</b>. One that is hidden completely says nothing.
    </p>
    <p>It is only on Elevations of its own side of the Wall. One that runs on behind a Wall meeting that side has a part on each.</p>

    <h3 id="utility-points">Utility Points</h3>
    <p>
      A circle with a letter is a Utility Point, with the same letters as on the plan: <b>W</b> water supply, <b>D</b> drain, <b>O</b> outlet, <b>S</b> switch, <b>L</b> light, <b>G</b> gas, <b>H</b> HVAC register and <b>V</b> exhaust vent.
      A dashed circle is behind a Cabinet or Appliance. Point at one to see its name.
    </p>
    <p>
      On a Wall's Elevation, a Utility Point shows if it is within 6" of this side of the Wall, or in the space a Cabinet or Appliance on it takes up. If one is missing or at the wrong height, click it on the plan, and correct its place or
      its <b>Height off floor</b>.
    </p>

    <h2 id="read-the-dimensions">Read the dimensions</h2>
    <h3 id="elevations-widths">Widths</h3>
    <p>Two rows of widths run from one end of the Wall or Island Group to the other:</p>
    <ul>
      <li><b>Under the drawing</b> is what starts less than 36" off the floor, such as Base Cabinets and a range, but no windows.</li>
      <li><b>Over the drawing</b> is what ends more than 48" off the floor, such as Wall Cabinets, windows and a hood.</li>
    </ul>
    <p>
      A fridge, a Tall Cabinet or a door is in both. A row with nothing in it is left out.
    </p>
    <p>
      Each figure is the width of an item, of the gap between two, or of what stands in the corner. The figures in each row add up to the whole width, which is at the very bottom.
    </p>
    <p>
      Something within another's width has no figure of its own, such as a wall oven in a Tall Cabinet. Nor do sinks, faucets, cooktops, moldings, Countertops and Backsplashes, or an End Panel past the end of the Wall.
    </p>

    <h3 id="elevations-heights">Heights</h3>
    <p>Up the left side are heights off the floor, each written once:</p>
    <ul>
      <li>the top of a Countertop</li>
      <li>the bottom and top of Wall Cabinets, wall ovens, microwaves and hoods</li>
      <li>the tops of Tall Cabinets, other Appliances, moldings, doors and windows</li>
      <li>window sills</li>
      <li>the top of the Wall</li>
    </ul>
    <p>End Panels count with the Cabinets they are for.</p>
    <p>
      The Wall is as high as its own <b>Height</b>, or else the Ceiling Height of the Space beside it. If none is measured, a line above the drawing says how high it is drawn, such as <b>“Ceiling Height not measured: Walls drawn 8'
      high”</b>. That's only a guess, and is not saved, so the top of the Wall says <b>“not measured”</b> in place of a figure. To put it right, type the Ceiling Height of the Space on the plan.
    </p>

    <h3 id="where-utility-points-sinks-and-cooktops-are">Where Utility Points, sinks and cooktops are</h3>
    <p>
      Each one says where it is, such as <b>“Outlet 42" from left, 44" up”</b>. The first figure is from the left end of the Wall or Island Group to its center. The second is its <b>Height off floor</b> on the plan, which for a sink or
      cooktop is its bottom.
    </p>
    <p>
      Sometimes those would run into each other, as a drain and two water supplies under a sink do. Then each has a number on the drawing instead, and the list below says where each number is. A Backsplash with no room for its lettering has
      a number too, and the list says what it is.
    </p>
    <p>On a phone the drawing can be wider than the screen. Swipe it sideways to see the rest.</p>

    <h2 id="print-elevation">Print an Elevation to scale</h2>
    <ol>
      <li>Choose the plan and the Elevation. Only the one on screen is printed.</li>
      <li>Press <b>Print</b>. In your browser's print window, choose Letter paper and print at 100% (actual size).</li>
    </ol>
    <p>
      It takes one page, upright or on its side, whichever allows the larger scale. The app picks the largest scale that fits with the dimensions, from 1/2" to 1/16" for each foot, and prints it on the page, so you can measure on the paper
      with a ruler.
    </p>
    <p>
      The page also has the Project's name, the date, the key plan and any numbered list, and a line if the Ceiling Height is not measured.
    </p>
    <p>
      The <To screen="packet" /> has the Elevations of the Proposed Plan that have something on them, a page each. See <Link href="/help/packet#packet-elevations">which it has</Link>.
    </p>
  </>
)

export const ModelHelp = () => (
  <>
    <p>
      The 3D Model shows the <To screen="proposed" /> as a room you can turn and look into, at its real sizes and heights. Until you draw on that plan, it shows the kitchen as it is. You can't edit anything here. To alter something, edit
      the <To screen="proposed" />.
    </p>

    <h2 id="look-around">Look around</h2>
    <table>
      <thead>
        <tr><th scope="col">To</th><th scope="col">With a mouse</th><th scope="col">On a phone</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Turn it</th><td>Drag</td><td>Drag with one finger</td></tr>
        <tr><th scope="row">Zoom</th><td>Turn the wheel</td><td>Spread two fingers or bring them together</td></tr>
        <tr><th scope="row">Move it</th><td>Drag with the right mouse button</td><td>Drag with two fingers</td></tr>
      </tbody>
    </table>
    <p>The boxes above the model show where you are looking from, and you can type in them:</p>
    <ul>
      <li><b>Facing</b> is the direction you look: 0 is toward the top of the plan, and 90 toward its right.</li>
      <li><b>Down</b> is how steeply: 0 is level, and 90 straight down.</li>
      <li><b>Away</b> is how far you are from what you look at, such as <b>12'</b>.</li>
    </ul>

    <h3 id="how-you-left-it">It opens as you left it</h3>
    <p>
      The next time you open the 3D Model, you look at it from the same place, and <b>Appliances</b>, <b>Lights</b> and <b>Hide walls</b> are as you left them. Each Project has its own view, and editing the plan doesn't change it. Clicking
      an item or a door doesn't count as turning the model.
    </p>
    <p>
      <b>Reset view</b> forgets the view and puts the whole model in front of you again. It also opens that way next time, until you turn, move or zoom it. The three checkboxes stay as they are.
    </p>
    <p>
      All this is kept in this browser only. It isn't saved with the Project or in an Export, so another browser or device, or a copy of the Project, starts with the whole model in view.
    </p>

    <h2 id="see-past-the-walls">See past the Walls</h2>
    <p>
      A Wall between you and the room hides, and comes back as you turn past it. Its doors and windows hide with it, and so do any Backsplashes, outlets, switches, registers and exhaust vents on it. Cabinets, Appliances and Fixtures always
      stay. If you zoom in until you are inside the room, every Wall shows.
    </p>
    <p>
      To see the whole kitchen from any side, tick <b>Hide walls</b>. Every Wall hides, with everything that hides with it, and stays hidden as you turn, even from inside the room. You can then click what was behind a Wall. Untick it to
      bring the Walls back.
    </p>
    <p>
      Untick <b>Appliances</b> or <b>Lights</b> to see the kitchen without them. Both stay that way, as <b>Hide walls</b> does, when you <Link href="/help/3d-model#how-you-left-it">come back to this page</Link>.
    </p>

    <h2 id="open-doors-and-drawers">Open doors and drawers</h2>
    <p>Click a door or drawer to open it, and click it again to close it. On a phone, tap it. A pair of doors opens one door at a time.</p>
    <ul>
      <li><b>Cabinets and Appliances:</b> Cabinet doors and drawers open, and so do the doors of a range, wall oven, dishwasher, fridge and microwave. You see the shelves, drawer boxes and racks inside. False fronts, open shelves and oven openings don't open.</li>
      <li>
        <b>Roll-out trays:</b> open every door in front of them, then click a tray to slide it out, and again to slide it in. Each moves on its own. While one of a pair of doors is shut, they stay in. If you close a door with a tray out, the tray
        slides in first.
      </li>
      <li><b>Doors in your Walls</b> open the way the plan draws them. A Saloon door opens to one side only. A Pocket door leaves its edge showing, so that you can click it to close it.</li>
    </ul>
    <p><b>Reset view</b> leaves doors and drawers as they are. They are all closed again when you come back to this page.</p>

    <h2 id="see-what-something-is">See what something is</h2>
    <p>
      Click any item, whether or not it opens, and the line above the model shows its name and size, such as <b>“Base: 24" wide, 24" deep, 34 1/2" high”</b>. For an outlet, switch, light, register or exhaust vent it shows the height. For a
      Backsplash it shows its material, size and height off the floor. Click past everything to clear it.
    </p>

    <h2 id="what-it-goes-by">What it goes by</h2>
    <h3 id="3d-model-walls">Walls</h3>
    <p>
      A Wall is as high as its own height, or else the Ceiling Height of the Space beside it. If none is measured, a line above the model says how high the Walls are drawn, such as <b>“Ceiling Height not measured: Walls drawn 8' high”</b>.
      To put it right, type the Ceiling Height of the Space on the <To screen="proposed" />.
    </p>

    <h3 id="cabinets-appliances-and-fixtures">Cabinets, Appliances and Fixtures</h3>
    <ul>
      <li>Each Cabinet has the <Link href="/help/existing#front">Front</Link> you set on the plan, or else the usual doors and drawers for its kind and width, with a false front under a sink or cooktop.</li>
      <li>An <Link href="/help/existing#oven-opening">oven opening</Link> is a dark hole in a plain frame. A wall oven in it covers the hole.</li>
      <li>
        Behind doors are as many <Link href="/help/existing#shelves">shelves</Link> as you set, evenly spaced, or else one or two. A row too low for the number you set gets only as many as can be 4" apart, so none if it shows less than 8" high. One that would reach the basin of a sink is left out.
      </li>
      <li>
        <Link href="/help/existing#roll-out-trays">Roll-out trays</Link> take the place of the shelves behind their doors. They are 3 1/2" high and evenly spaced, or lower where the row has no room for that. One that would reach the basin of a sink is left
        out.
      </li>
      <li>Each kind of Appliance and Fixture has one look, stretched to its size on the plan.</li>
      <li>
        A fridge or microwave has the <Link href="/help/existing#appliance-doors">Doors</Link> you set on the plan, or else the usual ones. A fridge 30" wide or more has a pair of doors over its freezer drawer. A narrower one has a single door hinged on the
        left, as a microwave has.
      </li>
      <li>Moldings follow their whole line, round every corner.</li>
      <li>A Backsplash is a thin panel on its side of the Wall, with any door or window it meets cut out.</li>
    </ul>

    <h3 id="3d-model-colours">Colours</h3>
    <p>
      Colours come from the common words in a <b>Finish</b> or a material, such as white, navy, oak, stainless or granite. “Painted navy blue” is navy, and “Natural” with no other known word is light wood.
    </p>
    <p>
      Anything blank or not known has a standard colour: off-white Cabinets, stainless Appliances and Fixtures, light stone Countertops, pale gray-green Backsplashes and light oak Flooring.
    </p>
    <p>
      The inside of a Cabinet goes by its <Link href="/help/existing#inside-finish">Inside finish</Link>, and is natural wood if that is blank or not known, whatever its Finish. That is its shelves, roll-out trays, drawer boxes and the inner faces of its box, with the
      doors open or behind glass and open shelves. Doors, drawer fronts, the frames round open shelves and oven openings, and the outside keep the Finish.
    </p>

    <h3 id="patterns-and-shine">Patterns and shine</h3>
    <p>
      The same words give each surface its pattern and shine. Wood has grain, butcher block its strips, granite speckles, marble veins, and tile its joints. Wood and vinyl Flooring is in planks. Metal is brushed, or polished if it is
      chrome, and paint is plain.
    </p>
    <p>
      So “White oak” is oak with its grain, “Oak, painted white” is plain white paint, and “Black granite” is black with speckles.
    </p>
    <p>
      If the words give only a colour, or nothing known, Cabinets look painted (but natural wood inside if nothing is known), Appliances and Fixtures are brushed metal, Countertops are smooth stone, Backsplashes are plain and Flooring is wood planks. Patterns are at their real size,
      however large the item is.
    </p>

    <h3 id="3d-model-shadows">Shadows</h3>
    <p>
      Soft shadows fall under Wall Cabinets, Countertops and whatever else is in the way of the light, and follow doors and drawers as they open. Anything hidden, such as a Wall or the Appliances, has no shadow. The lights on your plan have
      none either.
    </p>

    <h3 id="outlets-lights-and-other-utility-points">Outlets, lights and other Utility Points</h3>
    <p>You see outlets, switches, lights, HVAC registers and exhaust vents, but not water, drains or gas.</p>
    <ul>
      <li>
        <b>An outlet or switch</b> is a white plate on the nearest Wall, or on the back of an Island or other Cabinet if that is nearer. It's at the height you gave it, and just beside a door or window that is in its way. A new outlet is
        44" high, which is over the top of an Island, so lower it on the plan.
      </li>
      <li><b>A light</b> hangs at its height, or from the ceiling if that is no higher. It looks lit, but doesn't make the kitchen any brighter.</li>
      <li><b>A register</b> with a height of 0 lies in the floor, and one as high as the ceiling lies in that. Between them it is a grille on the Wall or Cabinet back, as an outlet is.</li>
      <li>
        <b>An exhaust vent</b> is a plate with a round opening, on the nearest Wall, or in the ceiling if it is as high as that. A new one is 90" high. For one in the ceiling, such as over an Island, make its <b>Height off floor</b> the
        Ceiling Height.
      </li>
    </ul>

    <h2 id="save-it-as-an-image">Save it as an image</h2>
    <p>
      Press <b>Save image</b> to download the view as a picture to send to someone or put in a document. It is what you see on screen, open doors and hidden Walls included, but always on white. The file is named after the Project, such
      as <b>Smith kitchen 3D Model.png</b>.
    </p>
    <p>
      The picture is larger and sharper than your screen: 3840 pixels along its longer edge, or as many as your device can draw. If the image can't be made, a message above the model says so.
    </p>

    <h2 id="3d-model-print-it">Print it</h2>
    <p>Press <b>Print</b>. You get the model just as you have it on screen, open doors included, on white, on one page on its side. It is not to scale.</p>
  </>
)
