import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { FRONT_LAYOUTS, ROW_KINDS } from './domain/fronts.ts'
import { BOXES, DOOR_TYPES, OPENINGS, UTILITIES } from './domain/project.ts'
import { LISTS } from './filters.ts'
import { HELP } from './HelpSections.tsx'
import { sectionPlace, search } from './helpSearch.ts'
import { SCREENS, SCREEN_TITLES } from './router.ts'
import { AFFECTED_QUOTE } from './wording.ts'

const sections = new Map(HELP.map(({ id, title, Body }) => [id as string, { title, body: renderToStaticMarkup(<Body />) }]))

it.each(SCREENS)('explains the %s screen in a section of its own', (screen) => {
  expect(sections.get(screen)?.title).toBe(SCREEN_TITLES[screen])
  expect(sections.get(screen)?.body).toMatch(/<p>[^<]{20,}/) // what the screen is for
})

it('opens with getting started, then the Project list', () => {
  expect([...sections.keys()].slice(0, 2)).toEqual(['start', 'projects'])
})

it('gives every heading an address of its own, and links only to sections and headings there are', () => {
  const idsIn = (body: string) => [...body.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
  const all = [...sections.values()].flatMap(({ body }) => idsIn(body))
  expect(new Set(all).size).toBe(all.length)
  for (const [id, { body }] of sections) {
    expect(body.match(/<h\d(?! id=)[^>]*>.*?<\/h\d>/g), id).toBeNull()
    for (const [, href] of body.matchAll(/<a [^>]*?href="([^"]*)"/g)) {
      const [, section, place] = /^\/help\/([^#]+)(?:#(.+))?$/.exec(href) ?? []
      expect(sections.has(section), `${href} in ${id}`).toBe(true)
      if (place) expect(idsIn(sections.get(section)!.body), `${href} in ${id}`).toContain(place)
    }
  }
})

it('finds the sections with every word of a search, and the headings in them', () => {
  const places = [
    sectionPlace('walls', 'Walls', '<p>Draw your kitchen.</p><h2 id="draw">Draw <b>one</b></h2><p>Press <kbd>Ctrl</kbd>+<kbd>Z</kbd>.</p><h3 id="low">A low one</h3><p>Type 42&quot; &amp; up.</p><h2 id="join">Join two</h2><p>It isn&#x27;t hard.</p>'),
    sectionPlace('tasks', 'Tasks', '<p>Press Done.</p>'),
  ]
  const found = (q: string) => search(places, q).map(({ id, parts }) => [id, parts.map((p) => [p.id, p.parts.map((c) => c.id)])])
  expect(places[0].parts.map((p) => p.title)).toEqual(['Draw one', 'Join two'])
  expect(found('CTRL+z')).toEqual([['walls', [['draw', []]]]])
  expect(found('42" & up')).toEqual([['walls', [['draw', ['low']]]]])
  expect(found("isn't hard")).toEqual([['walls', [['join', []]]]])
  expect(found('low hard')).toEqual([['walls', []]]) // spread across the section
  expect(found('press')).toEqual([['walls', [['draw', []]]], ['tasks', []]])
  expect(found('no-such-word')).toEqual([])
})

const text = (id: string) => sections.get(id)!.body.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"')

it('names everything the palette can place, and shows the legend itself', () => {
  for (const { label } of [...Object.values(OPENINGS), ...Object.values(BOXES), ...Object.values(UTILITIES)]) expect(text('existing')).toContain(label)
  expect(sections.get('existing')?.body).toContain('<ul class="legend">')
})

it('explains the search and filters, and every list with them links there', () => {
  for (const word of ['Any Trade', '7 of 43 Tasks', 'Needs attention', 'Clear', 'Totals always count everything']) expect(text('start')).toContain(word)
  for (const screen of Object.keys(LISTS)) expect(sections.get(screen)?.body, screen).toContain('href="/help/start#filters"')
})

it('explains the Comparison of two Projects', () => {
  for (const words of ['Compare', 'exactly two are ticked', 'Expected', 'Contingency', 'Paid', 'Difference', 'None', 'Not tied to a Change', 'is two rows', 'These Projects share no Changes.']) expect(text('projects')).toContain(words)
})

it('explains the Timeline, on the Tasks screen and in the packet', () => {
  for (const words of ['Press Timeline', 'and Table to go back', 'one day long', 'No dates', 'None of these Tasks has a date yet.', 'striped bar is an Inspection', 'Result: passed', 'Purchases expected', 'marked Today', 'press Enter', 'one page on its side']) expect(text('tasks').replace(/\s+/g, ' ')).toContain(words)
  expect(text('packet')).toContain('punch list, done or not, comes after the Tasks, then a Timeline')
})

it('explains what a Task waits on, and the offer to move those that wait', () => {
  const said = text('tasks').replaceAll('&#x27;', "'").replace(/\s+/g, ' ')
  for (const words of ['Say what a Task waits on', 'press Add', 'its end moves by as many days', '2 Tasks wait on this. Move them 5 days later too?', 'Leave them', 'Starts before Plumber rough-in ends, which it waits on.']) expect(said).toContain(words)
})

it('explains Punch Items, wherever they show', () => {
  const said = (id: string) => text(id).replaceAll('&#x27;', "'").replace(/\s+/g, ' ')
  for (const words of ['Keep a punch list', 'About…', 'Fix by', 'Add Punch Item', 'Tick Done', 'no Quote covers it', 'Outlet (Kitchen) #2']) expect(said('tasks')).toContain(words)
  expect(said('subcontractors')).toContain('Punch Items they still owe')
  expect(said('budget')).toContain('Ace Cabinets still owes 3 Punch Items.')
  expect(said('overview')).toContain('a Punch Item still open after its Fix by date')
})

it('explains Warranties on the Overview, in the packet and with Attachments', () => {
  expect(text('overview')).toContain('from 30 days before its last day')
  expect(text('packet')).toContain('Warranties only if you have any')
  expect(text('attachments')).toContain('Payment or Warranty')
})

it('explains the message about a value that could not be saved', () => {
  expect(text('existing').replaceAll('&#x27;', "'")).toContain("Width not changed: “abc” can't be used here.")
})

it("explains the sections of a plan's panel", () => {
  for (const words of ['Open a section of the panel', 'the one that was open closes', 'Size and position', 'you last opened']) expect(text('existing')).toContain(words)
  for (const words of ['Changes (12) · $18,450.00', '“3 not priced”', 'Permit fee alone', 'type 0 as its Allowance']) expect(text('proposed')).toContain(words)
})

it("explains a Cabinet's Notes", () => {
  for (const words of ['Write Notes on a Cabinet', 'for a new line', 'never make a Change or a warning', 'starts with no Notes']) expect(text('existing')).toContain(words)
})

it("explains a Cabinet's Finished Sides, and which side is left", () => {
  for (const words of ['Finished left side', 'Finished right side', 'facing the Cabinet']) expect(text('existing')).toContain(words)
})

it("explains a Cabinet's Front, with every Front Layout and kind of row", () => {
  for (const words of ['Front Layout', 'Usual', 'Add row', 'Remove row', 'takes what is left', ...Object.values(FRONT_LAYOUTS).map((l) => l.label), ...Object.values(ROW_KINDS)]) expect(text('existing')).toContain(words)
})

it('explains roll-out trays, and what ROT stands for, wherever they show', () => {
  const said = (id: string) => text(id).replaceAll('&#x27;', "'").replace(/\s+/g, ' ')
  for (const words of ['ROT is short for roll-out tray', 'from 0 to 4', "Wall Cabinets can't have any", 'its trays go']) expect(said('existing')).toContain(words)
  for (const words of ['open every door in front of them', 'slides in first', 'reach the basin of a sink']) expect(said('3d-model')).toContain(words)
  expect(said('cabinets')).toContain('“3 shelves, 4 roll-out trays”')
})

it('explains the Inside finish, what blank means, and where it shows', () => {
  const said = (id: string) => text(id).replaceAll('&#x27;', "'").replace(/\s+/g, ' ')
  for (const words of ['Below Finish, type its Inside finish', "Blank means you haven't recorded one", '“inside finish: maple → white”']) expect(said('existing')).toContain(words)
  expect(said('3d-model')).toContain('natural wood if that is blank or not known')
  expect(said('cabinets')).toContain('“inside: maple”')
})

it('explains shelves behind doors, what none and an empty box mean, and the Pantry layout', () => {
  const said = (id: string) => text(id).replaceAll('&#x27;', "'").replaceAll('&quot;', '"').replace(/\s+/g, ' ')
  for (const words of ['from 0 to 8', 'not the same as an empty box', 'never both', 'upper doors with 3 shelves', 'meet 54" off the floor']) expect(said('existing')).toContain(words)
  expect(said('3d-model')).toContain('only as many as can be 4" apart')
  expect(said('cabinets')).toContain("Shelves you set no number for aren't counted")
})

it('explains an oven opening, and placing an oven in it', () => {
  for (const words of ['A Tall Cabinet for a wall oven', 'then click the Cabinet on the plan', '3" narrower than the Cabinet', 'less than 72" high']) expect(text('existing').replaceAll('&quot;', '"').replace(/\s+/g, ' ')).toContain(words)
  for (const screen of ['elevations', '3d-model']) expect(text(screen), screen).toContain('A wall oven in it covers the hole')
})

it('explains which of a stack a click selects', () => {
  expect(text('existing')).toContain('the highest off the floor is in front, so a click selects that one')
  for (const screen of ['existing', 'change-plan']) expect(text(screen)).toContain('in front of whatever is stacked with it')
})

it('explains how to pick from a stack', () => {
  for (const words of ['Pick from a stack', 'Stacked here', 'Wall Cabinet · 30" wide · 54" up', 'click an empty part of the plan first']) expect(text('existing')).toContain(words)
})

it('explains how to choose the end of a Wall that moves', () => {
  expect(text('existing')).toContain('which end of it should move')
})

it('explains the 5° steps of a drawn Wall and of a typed angle', () => {
  for (const words of ['The angle goes in steps of 5°', 'rounded to the nearest 5, so 182 becomes 180', 'change it by 5']) expect(text('existing').replace(/\s+/g, ' ')).toContain(words)
})

it('explains how to read names and widths', () => {
  for (const words of ['Read the names and widths', 'Sink 33"', 'nearest the front', 'A Faucet always']) expect(text('existing')).toContain(words)
})

it('explains how to move a length out of the way, and links there from the Change Plan', () => {
  for (const words of ['Move a length out of the way', 'to either side', 'it snaps there', 'Moving a length is never a Change']) expect(text('existing').replace(/\s+/g, ' ')).toContain(words)
  expect(sections.get('change-plan')!.body).toContain('/help/existing#move-a-length')
})

it('explains how to see what a Remove is about', () => {
  const said = (id: string) => text(id).replaceAll('&#x27;', "'").replace(/\s+/g, ' ')
  for (const words of ['To see which item a Remove is about first, point at it', 'where Restore would put it', "doesn't show on a touch screen"]) expect(said('proposed')).toContain(words)
  for (const words of ['By pointing at a Remove', 'What you clicked stays selected']) expect(said('change-plan')).toContain(words)
})

it('explains where the Change Plan puts the names of ghosts', () => {
  for (const words of ['name is faded', 'B27, W2430 24" and a faded B24 24"']) expect(text('change-plan')).toContain(words)
})

it('explains Elevations: how to choose one, their letters, their dimensions, and why one can be wider than its Wall', () => {
  for (const words of ['key plan', 'grouped by Space', 'lettered clockwise', 'Kitchen A', 'Elevation A', 'splits that side', 'less than 12" wide', "12' 9\" wide outside", 'dashed V', 'only its part along this Wall', 'standing in the corner', 'A dashed circle is behind', 'within 6" of this side', 'Ceiling Height not measured', 'Two rows of widths', 'add up to the whole width', 'each written once', 'Outlet 42" from left, 44" up', 'the list below says where', 'in place of a figure']) expect(text('elevations').replaceAll('&#x27;', "'").replace(/\s+/g, ' ')).toContain(words)
  expect(text('existing')).toContain('links to a drawing of each side of the Wall')
  for (const words of ['Print an Elevation to scale', 'Only the one on screen is printed', 'whichever allows the larger scale']) expect(text('elevations').replace(/\s+/g, ' ')).toContain(words)
  for (const words of ['The Elevations of the Proposed Plan', 'Nothing on Kitchen B', 'as it does for seating', 'shows on every side']) expect(text('packet').replace(/\s+/g, ' ')).toContain(words)
})

it('explains the Elevations of an Island Group, and where it is measured from', () => {
  for (const words of ['Kitchen Island A', 'Kitchen Island 2 A', 'Island A', 'one Countertop is over both', 'A peninsula has three', 'a light on every side', 'not from the edges of its Countertop', '96" of Cabinets under a 99" Countertop']) expect(text('elevations').replace(/\s+/g, ' ')).toContain(words)
})

it('explains how to look round the 3D Model, and what it goes by', () => {
  for (const words of ['Reset view', 'Facing', 'Down', 'Away', 'Appliances', 'right mouse button', 'one finger', 'Ceiling Height not measured', 'false front', '“Painted navy blue” is navy', '“Natural” with no other known word is light wood', 'one page on its side', 'click it again to close it', 'A pair of doors opens one door at a time', 'its name and size', 'open doors included', 'Lights', 'Hide walls', 'not water, drains or gas', 'a pair of doors over its freezer drawer', 'Moldings follow their whole line', 'Save image', '3840 pixels along its longer edge', 'always on white', 'Smith kitchen 3D Model.png', '“Oak, painted white” is plain white paint', 'Patterns are at their real size', 'Anything hidden, such as a Wall or the Appliances, has no shadow', 'It opens as you left it', 'Reset view forgets the view', 'kept in this browser only']) expect(text('3d-model').replaceAll('&#x27;', "'").replace(/\s+/g, ' ')).toContain(words)
})

it('explains exporting a Project with its Attachments, and importing them', () => {
  for (const words of ['Include Attachments', 'Leave them out', 'Import JSON…', 'was imported without this Attachment', 'this Project is too large for one file', 'The Attachments could not be read from the server', 'Waiting for the Attachments still being added', "If it has Attachments, they aren't in the file"]) expect(text('projects').replace(/&#x27;/g, "'")).toContain(words)
})

it('explains moldings and stock lengths', () => {
  for (const words of ['Total length, with miters', 'Flip side', 'Line 1', 'fold back on itself', 'a 94" line takes 97"']) expect(text('existing')).toContain(words)
  expect(text('cabinets')).toContain('126" · 2 × 96"')
})

it('explains every Door Type and its buttons', () => {
  for (const { label, hinge, side } of Object.values(DOOR_TYPES)) for (const word of [label, hinge ?? '', side ?? '']) expect(text('existing')).toContain(word)
  expect(text('existing')).toContain('No room to slide this way: the Wall ends 20" from the door.')
})

it('explains Clearance Warnings, on the Proposed Plan and the Overview', () => {
  for (const words of ['exclamation mark in a triangle', 'Dishwasher too far from sink: Dishwasher is 40" from Sink, the nearest. The guideline is 36" at most.', 'Work aisle too narrow: Island and Base Cabinet are 38" apart between counter edges. The guideline is 42" at least.', 'Walkway too narrow: There is 30" to walk through between Island and Wall. The guideline is 36" at least.', 'the widest circle that can pass', 'Too little room beside dishwasher: There is 6" to stand between Dishwasher and Base Cabinet. The guideline is 21" at least.', 'Door conflict: Dishwasher, open, reaches 2" into Range. The guideline is that an open door hits no Cabinet, Appliance or other door.', 'both open, overlap by', 'reaches 27" out from its front', 'reaches 20"', 'Range or cooktop under a window: Range has 15" of its width under Window. The guideline is that none of it is.', 'every window counts', 'Too little landing area: Range: 18" of counter on the left and 9" on the right; it needs 15" on one side and 12" on the other.', 'Too little landing area: Fridge: 6" of counter beside its handle; it needs 15" there or across from it.', 'the longer of the two sides', 'may go on around an inside corner', '16" deep or more, and 28" to 45" off the floor', 'narrower than the space between the Cabinets', 'only warnings', 'press Accept', 'Accepted: dishwasher too far from sink, 40"', 'press Undo']) expect(text('proposed').replace(/\s+/g, ' ')).toContain(words)
  expect(text('overview')).toContain('Clearance Warning')
})

it("explains the Doors of a fridge or microwave, and that they are checked", () => {
  for (const words of ['Hinged left', 'Hinged right', 'Pair of doors', 'Usual: pair of doors', 'a pair for a fridge 30" wide or more']) expect(text('existing').replace(/\s+/g, ' ')).toContain(words)
  expect(text('proposed').replace(/\s+/g, ' ')).toContain('The doors of a fridge or microwave, over the quarter circle')
  expect(text('proposed')).not.toContain('fridges and microwaves, are not')
})

it('explains Hookups and their usual ones, and Hookup Warnings', () => {
  const said = (id: string) => text(id).replaceAll('&#x27;', "'").replace(/\s+/g, ' ')
  for (const words of ['Record what an Appliance or Fixture takes', 'Fill in usual hookups', 'Usual for electric', 'Usual for gas', "check the maker's instructions", 'never make a Change or a Task']) expect(said('existing')).toContain(words)
  for (const words of ['Hookup not provided: Range takes 240 V 40 A, but its outlet is 120 V 20 A.', 'An HVAC register is not an exhaust vent', '208 matches only 208', 'its outlet is 240 V with unknown amps', "doesn't check whether a breaker is too big", 'Accepted: Range takes 240 V 40 A, but its outlet is 120 V 20 A.']) expect(said('proposed')).toContain(words)
  expect(said('overview')).toContain('Hookup Warning')
  expect(said('packet')).toContain('Hookup Warnings, accepted or not')
})

it('explains cutouts, and where they are listed', () => {
  const said = (id: string) => text(id).replaceAll('&#x27;', "'").replace(/\s+/g, ' ')
  for (const words of ['Record the cutout an Appliance or sink takes', 'Cutout width', "A range, hood or faucet can't", 'still drawn at its overall size', "a new one that replaces it starts with none"]) expect(said('existing')).toContain(words)
  expect(said('purchases')).toContain('Cutout: 28 1/2')
  expect(said('packet')).toContain('cutouts')
})

it('explains the Ruler and Measurements, on each plan page and in the packet', () => {
  for (const words of ['Ruler', 'Show measurements', 'Delete Measurement', 'straight across']) expect(text('existing')).toContain(words)
  expect(text('change-plan')).toContain('They never change either plan.')
  for (const id of ['proposed', 'packet'] as const) expect(sections.get(id)!.body).toContain('/help/existing#measure')
})

it('explains every Change Kind on the Proposed Plan and the Change Plan', () => {
  for (const kind of ['Add', 'Remove', 'Relocate', 'Replace', 'Modify']) {
    expect(text('proposed')).toContain(kind)
    expect(text('change-plan')).toContain(kind)
  }
})

it.each(Object.entries({
  overview: ['Start here', 'Coming up', 'Overdue', 'Nothing is overdue, starts or is expected in the next 14 days.', 'Needs attention', 'Nothing needs attention.', 'Expected', 'Committed', 'Paid', 'Still owed', '12 of 40 done', 'Needed', 'Ordered', 'Delivered', 'Passed', 'Pending', 'Failed'],
  tasks: [
    'Set date', 'Not started', 'In progress', 'Blocked', 'Done', 'Unassigned', 'Add Task', 'Delete', 'Keep', 'Discard', 'Orphaned: its Change is gone.', 'this work may be wrong now.', 'Starts before Remove Wall (Demo).',
    'is expected', 'rough-in inspection', 'Its accepted Quote is from',
  ],
  subcontractors: ['Add Subcontractor', 'Add Quote', 'Tasks covered', 'Accept', 'Withdraw', 'Print Tasks', 'already covers', AFFECTED_QUOTE],
  selections: ['Add Selection', 'Add option', 'Maker', 'Link', 'Open', 'Edit', 'Type an http or https address.', 'Price ($)', 'Lead Time (days)', 'Notes', 'Choose', 'Un-choose', 'Chosen', 'Needed by', 'Decide by', 'no needed-by date', 'no option has a Lead Time', 'counts instead of the chosen option', 'No longer on the plan: its Change is gone.', 'Something on no plan', 'Allowance ($)', 'Its Selection was deleted since it was ordered: cancel or return it?', 'Delete'],
  purchases: ['Item (model/SKU)', 'Open', 'Supplier', 'Price ($)', 'Needed', 'Ordered', 'Delivered', 'Returned', 'Lead Time', 'Expected', 'Covered by Quote', 'cancel or return it?', 'Unit Price ($ / sq ft)', 'Total area', 'no material set', '42.5 sq ft × $65.00', 'which buys nothing'],
  warranties: ['For…', 'Months', 'Years', 'Lifetime', 'Start', 'Given by', 'Terms', 'Add Warranty', 'Delete', 'Delivered', 'Ends', 'Not started', 'Ended', 'February 28', '30 days', 'Returned', 'Quote not accepted', 'No longer in the Project', 'paperclip'],
  permits: ['Needs one', 'Dismiss', 'Add Permit', 'Number', 'Applied', 'Issued', 'Expires', 'Fee ($)', 'Covers', '(gone)', 'Rough-in', 'Framing', 'Final', 'Pending', 'Passed', 'Failed', 'Not scheduled: see Tasks', 'Task deleted'],
  attachments: ['paperclip', 'Add photos or PDFs…', 'Take a photo…', 'Close', 'Retry', 'Dismiss', '2,560 pixels', 'it is 12.4 MB, and the limit is 10 MB', 'Delete for good', 'Keep', 'Its Permit is gone.', 'Export'],
  budget: ['Contingency (%)', 'Allowance ($)', 'Expected', 'Committed', 'Paid', 'Still owed', 'Not tied to a Change', 'Record Payment', 'something since deleted', '42.5 sq ft × $65.00 = $2,762.50'],
  cabinets: ['Notes', 'starts a new line', 'Add Cabinet Line', 'Company', 'Style', 'Finish', 'Finished sides', 'Left and right', 'SKU', 'Link', 'Open', 'Edit', 'Type an http or https address.', 'List price ($)', 'Sale price ($)', 'Not supplied', 'not priced', 'before tax and shipping', 'Choose', 'Un-choose', 'Delete'],
}))('covers the fields, buttons and messages of %s', (id, words) => {
  for (const word of words) expect(text(id)).toContain(word)
})
