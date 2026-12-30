import { changeSnapshots, changes, type Change, type ChangedKind, type PlanElementKind } from './changes.ts'
import { BOXES, OPENINGS, UTILITIES, type BoxKind, type OpeningKind, type ProjectDocument, type UtilityKind } from './project.ts'
import type { Permit } from './permits.ts'
import { daysAfter, daysBetween } from './dates.ts'

// The Phases a Project runs through, in order.
export const PHASES = ['planning', 'demo', 'rough-in', 'inspection', 'close-up', 'install', 'finish'] as const
export type Phase = (typeof PHASES)[number]

// The first is the Owner-Builder doing a Task themselves.
export const TRADES = [
  'owner-builder', 'engineer', 'demo', 'framer', 'building authority', 'drywall', 'painter', 'plumber', 'electrician', 'hvac',
  'cabinet installer', 'countertop fabricator', 'tile setter', 'flooring', 'appliance installer',
] as const
export type Trade = (typeof TRADES)[number]

export const STATUSES = ['not started', 'in progress', 'blocked', 'done'] as const
export type Status = (typeof STATUSES)[number]

// Every Permit's Inspections, and what each can come to.
export const INSPECTIONS = ['rough-in', 'framing', 'final'] as const
export type InspectionKind = (typeof INSPECTIONS)[number]
export const INSPECTION_RESULTS = ['pending', 'passed', 'failed'] as const
export type InspectionResult = (typeof INSPECTION_RESULTS)[number]
export type InspectionRecord = { result: InspectionResult; notes?: string }

// One unit of work. Most are generated from a Change and linked to it by `changeId`; the rest were added by hand.
// An Orphaned Task (`orphaned`) belongs to a Change that no longer exists; it is flagged, never silently deleted.
// `start` and `end` are its planned dates, as `YYYY-MM-DD`, once the Owner-Builder schedules it; `subcontractorId`
// is who does it, once assigned. An Inspection is a Task of the Permit `permitId`, with its `inspection` result.
// `doneFor` is what its Change came to (see `changeSnapshots`) when it was marked done. A Punch Item (`punch`) is always added by
// hand, in the finish Phase and either not started (open) or done; it has no start, its `end` is when to fix it by, and `about`
// is the ids of the Plan Elements and Spaces it is about, some perhaps no longer on the Proposed Plan. `waits` is what the
// Owner-Builder made of its links, by the id of the other Task: true for one added, false for an automatic one removed; see `waitsOn`.
export type Task = {
  id: string; name: string; trade: Trade; phase: Phase; status: Status; start?: string; end?: string; subcontractorId?: string; changeId?: string; orphaned?: true
  permitId?: string; inspection?: InspectionRecord & { kind: InspectionKind }; doneFor?: string; punch?: true; about?: string[]; waits?: Record<string, boolean>
}

// What the Owner-Builder made of a Task, as the Project document stores it: an edited or hand-added Task as it now
// reads, or `null` for a generated Task deleted. An edited one is keyed by the generated Task's id; one added by
// hand, or an Orphaned Task kept, by an id of its own.
export type TaskOverride = { name: string; trade: Trade; phase: Phase; status?: Status; start?: string; end?: string; subcontractorId?: string; doneFor?: string; punch?: true; about?: string[]; waits?: Record<string, boolean> }
export type TaskOverrides = Record<string, TaskOverride | null>

export const HAND_ADDED = 'manual:'
export const inspectionTaskId = (permitId: string, kind: InspectionKind) => `permit:${permitId}/${kind}`
// The Inspection Tasks of every Permit, before the Owner-Builder's edits.
const inspectionTasks = (doc: ProjectDocument): Task[] =>
  (doc.permits ?? []).flatMap((p: Permit) =>
    INSPECTIONS.map((kind) => ({
      id: inspectionTaskId(p.id, kind),
      name: `${p.type[0].toUpperCase()}${p.type.slice(1)} ${kind} inspection`,
      trade: 'building authority',
      phase: 'inspection',
      status: 'not started',
      permitId: p.id,
      inspection: { kind, result: 'pending', ...p.inspections?.[kind] },
    })),
  )
// Every Task the templates generate for the Project's Changes and Permits as they stand, before the Owner-Builder's edits and deletions.
const generatedTasks = (doc: ProjectDocument): Task[] => [
  ...changes(doc).flatMap((c) => steps(c, doc).map((step): Task => ({ id: stepId(c, step), ...step, status: 'not started', changeId: c.id }))),
  ...inspectionTasks(doc),
]
// ponytail: a Task is keyed by its step's name, so step names must stay unique within one Change's template.
const stepId = (c: Change, s: Step) => `${c.id}/${s.name}`

// What a template step says: the Task's name, its Trade and its Phase.
type Step = { name: string; trade: Trade; phase: Phase }
const is = <K extends string>(kind: string, kinds: Record<string, unknown>): kind is K => kind in kinds

// What a Plan Element type (or a ceiling) is called, as Changes, Tasks and Purchases name it.
export const label = (k: ChangedKind): string =>
  k === 'wall' ? 'Wall'
  : k === 'ceiling' ? 'Ceiling'
  : k === 'countertop' ? 'Countertop'
  : k === 'backsplash' ? 'Backsplash'
  : k === 'flooring' ? 'Flooring'
  : is<OpeningKind>(k, OPENINGS) ? OPENINGS[k].label
  : is<UtilityKind>(k, UTILITIES) ? UTILITIES[k].label
  : BOXES[k as BoxKind].label

// The Trade that works on each Plan Element type, and the Trade whose rough-in and inspection a type needs, if any.
const UTILITY_TRADES: Record<string, Trade> = { plumbing: 'plumber', gas: 'plumber', electrical: 'electrician', hvac: 'hvac' }
const BOX_TRADES: Record<string, Trade> = { fixtures: 'plumber', cabinets: 'cabinet installer', appliances: 'appliance installer' }
const carpentry = (k: PlanElementKind) => k === 'wall' || is<OpeningKind>(k, OPENINGS)
const tradeOf = (k: PlanElementKind): Trade =>
  carpentry(k) ? 'framer'
  : is<UtilityKind>(k, UTILITIES) ? UTILITY_TRADES[UTILITIES[k].group]
  : k === 'countertop' ? 'countertop fabricator'
  : k === 'backsplash' ? 'tile setter'
  : k === 'flooring' ? 'flooring'
  : BOX_TRADES[BOXES[k as BoxKind].group]
// Plumbing and electrical work is roughed in, then inspected, before it is finished.
const servesOf = (k: PlanElementKind): Trade | undefined =>
  is<UtilityKind>(k, UTILITIES) || (k in BOXES && BOXES[k as BoxKind].group === 'fixtures') ? tradeOf(k) : undefined
const TRADE_NAMES: Partial<Record<Trade, string>> = { plumber: 'Plumber', electrician: 'Electrician', hvac: 'HVAC' }

const one = (name: string, trade: Trade, phase: Phase): Step[] => [{ name, trade, phase }]
const service = (t: Trade, installing?: string): Step[] => {
  const who = TRADE_NAMES[t] ?? t
  return [
    ...one(`${who} rough-in`, t, 'rough-in'),
    ...one('Inspection', 'building authority', 'inspection'),
    ...(installing ? one(`Install ${installing}`, t, 'install') : []),
    ...one(`${who} finish`, t, 'finish'),
  ]
}
// Structural work: designed and permitted before it is framed, and inspected after; a Wall taken out is removed first.
const engineered = (framing: string, removing = false): Step[] => [
  ...one('Structural engineer', 'engineer', 'planning'),
  ...one('Permit', 'owner-builder', 'planning'),
  ...(removing ? one('Remove Wall', 'demo', 'demo') : []),
  ...one(framing, 'framer', 'rough-in'),
  ...one('Inspection', 'building authority', 'inspection'),
]
// A Wall, Opening or ceiling that is opened up is closed up and finished.
const CLOSE_UP: Step[] = [...one('Close up', 'drywall', 'close-up'), ...one('Finish', 'painter', 'finish')]

// The built-in templates: the steps for a Change, fixed by its Change Kind, Plan Element type and flags (whether a
// Wall is load-bearing). ponytail: a step is named for its type only, so two removed Walls give two "Remove Wall" Tasks.
const steps = (c: Change, doc: ProjectDocument): Step[] => {
  const k = c.elementKind
  if (k === 'ceiling') return [...one('Change ceiling', 'framer', 'rough-in'), ...CLOSE_UP]
  const name = label(k)
  const trade = tradeOf(k)
  const served = servesOf(k)
  const wall = [...(doc.proposedPlan?.walls ?? []), ...doc.existingPlan.walls].find((w) => w.id === c.elementId)
  const bearing = k === 'wall' && wall?.loadBearing
  switch (c.kind) {
    case 'remove':
      if (k === 'wall') return bearing ? [...engineered('Framing', true), ...CLOSE_UP] : [...one('Remove Wall', 'demo', 'demo'), ...CLOSE_UP]
      return carpentry(k) ? [...one(`Remove ${name}`, trade, 'demo'), ...CLOSE_UP] : one(`Remove ${name}`, trade, 'demo')
    case 'relocate':
      return served ? service(served) : one(`Move ${name}`, trade, carpentry(k) ? 'rough-in' : k === 'backsplash' ? 'finish' : 'install')
    case 'add':
      if (k === 'wall') return bearing ? [...engineered('Framing'), ...CLOSE_UP] : [...one('Framing', 'framer', 'rough-in'), ...CLOSE_UP]
      if (carpentry(k)) return [...one(`Frame ${name}`, trade, 'rough-in'), ...CLOSE_UP]
      return served ? service(served, is<UtilityKind>(k, UTILITIES) ? undefined : name) : one(`Install ${name}`, trade, k === 'flooring' || k === 'backsplash' ? 'finish' : 'install')
    case 'modify':
      if (k === 'wall') return [...(bearing ? engineered('Change Wall') : one('Change Wall', 'framer', 'rough-in')), ...CLOSE_UP]
      return one(`Change ${name}`, trade, served || carpentry(k) ? 'rough-in' : k === 'flooring' || k === 'backsplash' ? 'finish' : 'install')
    case 'replace':
      return [...one(`Remove ${name}`, trade, 'demo'), ...(served ? service(served, name) : one(`Install ${name}`, trade, k === 'backsplash' ? 'finish' : 'install'))]
  }
}

// Every Task of the Project: what the templates generate for its Changes and the Inspections of its Permits, with the Owner-Builder's edits and
// deletions applied, then the Tasks added by hand and the Orphaned Tasks. Generated Tasks are derived from the
// Changes, never stored, and keyed by the Change id plus their template step, so a Task keeps its identity however
// often the Changes are recomputed.
export function tasks(doc: ProjectDocument): Task[] {
  const overrides = doc.taskOverrides ?? {}
  const made = generatedTasks(doc)
  const ids = new Set(made.map((t) => t.id))
  const own = Object.entries(overrides).flatMap(([id, o]): Task[] => {
    if (!o || ids.has(id)) return []
    const mine = id.startsWith(HAND_ADDED)
    return [{ id, status: 'not started', ...o, ...(mine ? {} : { changeId: id.slice(0, id.lastIndexOf('/')), orphaned: true }) }]
  })
  return [...made.flatMap((t) => (overrides[t.id] === null ? [] : [{ ...t, ...overrides[t.id] }])), ...own]
}

// The Tasks of a Phase by planned start, but for the Punch Items, which are listed apart. Undated ones go last; the sort is
// stable, so they keep their template order.
export const tasksIn = (phase: Phase, all: Task[]) =>
  all.filter((t) => t.phase === phase && !t.punch).sort((a, b) => (a.start ?? '9999').localeCompare(b.start ?? '9999'))

// The punch list: the open Punch Items by the date to fix them by, undated ones last, then the done ones alike.
export const punchList = (all: Task[]) =>
  all.filter((t) => t.punch).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || (a.end ?? '9999').localeCompare(b.end ?? '9999'))
// Those of them a Subcontractor still owes.
export const owedBy = (subcontractorId: string, all: Task[]) => punchList(all).filter((t) => t.subcontractorId === subcontractorId && t.status !== 'done')

// The Tasks that install the Purchase of a Change: those of it in the install Phase, and the step that installs it whatever
// its Phase (Flooring and Backsplashes go in during finish).
export const installTasks = (all: Task[], changeId: string) =>
  all.filter((t) => t.changeId === changeId && (t.phase === 'install' || t.id.startsWith(`${changeId}/Install `)))

const withOverrides = (doc: ProjectDocument, patch: TaskOverrides): ProjectDocument => ({ ...doc, taskOverrides: { ...doc.taskOverrides, ...patch } })
const task = (doc: ProjectDocument, id: string) => tasks(doc).find((t) => t.id === id)
const asOverride = ({ name, trade, phase, status, start, end, subcontractorId, doneFor, punch, about, waits }: Task): TaskOverride => ({ name, trade, phase, status, start, end, subcontractorId, doneFor, punch, about, waits })

// Edits a Task (its name, Trade or Phase); an unknown Task leaves the document as it was. Marking it done records
// what its Change then came to, so a later edit of the Change flags it. A new start alone moves its end too, so it keeps its length.
export function editTask(doc: ProjectDocument, id: string, change: Partial<Omit<TaskOverride, 'doneFor' | 'punch' | 'waits'>>): ProjectDocument {
  const t = task(doc, id)
  if (!t) return doc
  const end = 'end' in change ? change.end : change.start && t.start && t.end ? (daysAfter(t.end, daysBetween(t.start, change.start)) ?? t.end) : t.end
  const status = change.status ?? t.status
  const doneFor = status !== 'done' ? undefined : t.status === 'done' ? t.doneFor : t.changeId && changeSnapshots(doc).get(t.changeId)
  return withOverrides(doc, { [id]: { ...asOverride(t), ...change, end, doneFor } })
}

// Deletes a Task: a generated one is deleted for as long as its Change keeps generating it, the others are removed. What
// waited on it now waits on whatever it waited on.
export function deleteTask(doc: ProjectDocument, id: string): ProjectDocument {
  if (!task(doc, id)) return doc
  const links = linksOf(doc)
  const joined = new Map([...links].map(([t, on]) => [t, on.has(id) ? new Set([...on, ...links.get(id)!].filter((x) => x !== id)) : on]))
  const rest = withoutLinksTo(id, doc.taskOverrides)
  delete rest[id]
  return relinked({ ...doc, taskOverrides: generatedTasks(doc).some((t) => t.id === id) ? { ...rest, [id]: null } : rest }, joined)
}

// Adds a Task by hand, linked to no Change, under a fresh id of the caller's choosing (as `replaceElement` takes one).
export function addTask(doc: ProjectDocument, id: string, task: TaskOverride): ProjectDocument {
  return withOverrides(doc, { [HAND_ADDED + id]: task })
}

// Adds a Punch Item, under a fresh id as `addTask` does.
export function addPunchItem(doc: ProjectDocument, id: string, item: Pick<TaskOverride, 'name' | 'trade' | 'subcontractorId' | 'end' | 'about'>): ProjectDocument {
  return addTask(doc, id, { ...item, phase: 'finish', punch: true })
}

// Keeps an Orphaned Task as a Task in its own right, so it stays whatever becomes of the Proposed Plan. Its links stay with it.
export function keepTask(doc: ProjectDocument, id: string): ProjectDocument {
  const t = task(doc, id)
  if (!t?.orphaned) return doc
  const renamed = (x: string) => (x === id ? HAND_ADDED + id : x)
  const links = new Map([...linksOf(doc)].map(([x, on]) => [renamed(x), new Set([...on].map(renamed))]))
  const overrides = withoutLinksTo(id, doc.taskOverrides)
  delete overrides[id]
  // Quotes follow the Task to its new id, so its accepted Quote still covers it.
  const quotes = doc.quotes?.map((q) => ({ ...q, taskIds: q.taskIds.map(renamed) }))
  return relinked({ ...doc, taskOverrides: { ...overrides, [HAND_ADDED + id]: asOverride(t) }, ...(quotes && { quotes }) }, links)
}

// An id that stays the same when an Orphaned Task is kept, for a list to follow it by.
export const lastingId = (id: string) => (id.startsWith(HAND_ADDED) ? id.slice(HAND_ADDED.length) : id)

// The Tasks scheduled out of Phase order: each Task, keyed by id, that starts before a Task of an earlier Phase for
// the same Change, mapped to that Task. Only a warning: nothing stops the Owner-Builder saving such a schedule. Where it waits
// on that Task, `waitWarnings` says so instead.
export function phaseOrderWarnings(doc: ProjectDocument): Map<string, Task> {
  const all = tasks(doc).filter((t) => t.changeId && t.start)
  const rank = (t: Task) => PHASES.indexOf(t.phase)
  const waited = waitWarnings(doc)
  const warnings = new Map<string, Task>()
  for (const t of all) {
    const before = all.find((u) => u.changeId === t.changeId && rank(u) < rank(t) && t.start! < u.start! && !waited.get(t.id)?.some((w) => w.id === u.id))
    if (before) warnings.set(t.id, before)
  }
  return warnings
}

// The links between Tasks: what each waits on, by id. A Punch Item has none.
type Links = Map<string, Set<string>>

// Where a step comes in its Change's template, by its name there: an Orphaned Task's template is gone, but its id still says
// which step it was. Every template goes in this order.
const STEP_ORDER = [/^Structural engineer$/, /^Permit$/, /^Remove /, /rough-in$|^Fram|^Change |^Move /, /^Inspection$/, /^Install |^Close up$/, /inish$/]
const stepRank = (t: Task) => STEP_ORDER.findIndex((step) => step.test(t.id.slice(t.id.lastIndexOf('/') + 1)))

// The automatic links, as [a Task, one it waits on], whatever the Owner-Builder made of them: each step of a Change waits on
// the step before it, a Permit's rough-in Inspection on the rough-in Tasks of the Changes it covers, and their close-up Tasks
// on that Inspection. In place of a deleted Task is whatever that one would wait on.
function automaticLinks(doc: ProjectDocument): [string, string][] {
  const overrides = doc.taskOverrides ?? {}
  const made = generatedTasks(doc)
  const every = [...made.map((t) => ({ ...t, ...overrides[t.id] })), ...tasks(doc).filter((t) => t.orphaned)]
  const direct = new Map(every.map((t) => [t.id, [] as string[]]))
  const last = new Map<string, string>() // by Change, the step before
  for (const t of every.filter((t) => t.changeId).sort((a, b) => stepRank(a) - stepRank(b))) {
    const before = last.get(t.changeId!)
    last.set(t.changeId!, t.id)
    // An unedited step goes with its Change: a Task that was made not to wait on it doesn't wait on the step before it either.
    const cut = Object.entries(t.waits ?? {}).some(([on, added]) => !added && on.startsWith(`${t.changeId}/`) && !direct.has(on))
    if (before && !cut) direct.get(t.id)!.push(before)
  }
  for (const p of doc.permits ?? []) {
    const inspection = inspectionTaskId(p.id, 'rough-in')
    for (const t of every) {
      if (!t.changeId || !p.changeIds.includes(t.changeId)) continue
      if (t.phase === 'rough-in') direct.get(inspection)!.push(t.id)
      if (t.phase === 'close-up') direct.get(t.id)!.push(inspection)
    }
  }
  return every.filter((t) => overrides[t.id] !== null).flatMap(({ id }) => {
    const found = new Set(direct.get(id))
    for (const on of found) if (overrides[on] === null) for (const next of direct.get(on)!) found.add(next)
    return [...found].filter((on) => overrides[on] !== null).map((on): [string, string] => [id, on])
  })
}

// A Task and everything it waits on, directly or through others.
function chainOf(links: Links, id: string): Set<string> {
  const chain = new Set([id])
  for (const x of chain) for (const on of links.get(x) ?? []) chain.add(on)
  return chain
}

// Every link as it stands: the Owner-Builder's own, then the automatic ones they haven't removed, less any to a Task that
// isn't there and any that would complete a loop.
function linksOf(doc: ProjectDocument): Links {
  const all = new Map(tasks(doc).filter((t) => !t.punch).map((t) => [t.id, t]))
  const links: Links = new Map([...all.keys()].map((id) => [id, new Set()]))
  const link = (id: string, on: string) => {
    if (links.has(id) && links.has(on) && !chainOf(links, on).has(id)) links.get(id)!.add(on)
  }
  for (const t of all.values()) for (const [on, added] of Object.entries(t.waits ?? {})) if (added) link(t.id, on)
  for (const [id, on] of automaticLinks(doc)) if (all.get(id)?.waits?.[on] !== false) link(id, on)
  return links
}

// What each Task waits on, by its id, in the order of the Tasks.
export function waitsOn(doc: ProjectDocument): Map<string, Task[]> {
  const all = tasks(doc)
  return new Map([...linksOf(doc)].map(([id, on]) => [id, all.filter((t) => on.has(t.id))]))
}

// The Tasks that a Task could be made to wait on: those it doesn't already, less any that would make a loop.
export function mayWaitOn(doc: ProjectDocument, id: string): Task[] {
  const links = linksOf(doc)
  return tasks(doc).filter((t) => links.has(id) && links.has(t.id) && !links.get(id)!.has(t.id) && !chainOf(links, t.id).has(id))
}

const setWait = (doc: ProjectDocument, t: Task, on: string, added?: boolean): ProjectDocument => {
  const waits = { ...t.waits }
  if (added === undefined) delete waits[on]
  else waits[on] = added
  return withOverrides(doc, { [t.id]: { ...asOverride(t), waits } })
}

// Makes a Task wait on another; one it may not wait on leaves the document as it was.
export function addWait(doc: ProjectDocument, id: string, on: string): ProjectDocument {
  return mayWaitOn(doc, id).some((t) => t.id === on) ? setWait(doc, task(doc, id)!, on, true) : doc
}

// Stops a Task waiting on another. An automatic link stays removed.
export function removeWait(doc: ProjectDocument, id: string, on: string): ProjectDocument {
  if (!linksOf(doc).get(id)?.has(on)) return doc
  return setWait(doc, task(doc, id)!, on, automaticLinks(doc).some(([a, b]) => a === id && b === on) ? false : undefined)
}

// The Owner-Builder's edits without the links they added to a Task that is going.
const withoutLinksTo = (id: string, overrides: TaskOverrides = {}): TaskOverrides =>
  Object.fromEntries(Object.entries(overrides).map(([x, o]) => {
    if (!o?.waits?.[id]) return [x, o]
    const { [id]: _, ...waits } = o.waits
    return [x, { ...o, waits }]
  }))

// The document with its links as `wanted`, storing only where they would be otherwise.
function relinked(doc: ProjectDocument, wanted: Links): ProjectDocument {
  const links = linksOf(doc)
  const patch: TaskOverrides = {}
  for (const t of tasks(doc)) {
    const [want, have] = [wanted.get(t.id), links.get(t.id)]
    if (!want || !have) continue
    const differ = [...[...want].filter((on) => !have.has(on)).map((on) => [on, true]), ...[...have].filter((on) => !want.has(on)).map((on) => [on, false])]
    if (differ.length) patch[t.id] = { ...asOverride(t), waits: { ...t.waits, ...Object.fromEntries(differ) } }
  }
  return Object.keys(patch).length ? withOverrides(doc, patch) : doc
}

// The Tasks that start before one they wait on ends (or starts, if it has no end), by id, each mapped to those. Only a warning.
export function waitWarnings(doc: ProjectDocument): Map<string, Task[]> {
  const starts = new Map(tasks(doc).map((t) => [t.id, t.start]))
  return new Map([...waitsOn(doc)].flatMap(([id, on]) => {
    const start = starts.get(id)
    const late = start ? on.filter((t) => start < (t.end ?? t.start ?? '')) : []
    return late.length ? [[id, late]] : []
  }))
}

// The Tasks waiting on a Task, directly or through others, that can move by some days, with their new dates. One in progress
// or done stays where it is, as does one that would go past any date the calendar can hold.
function waitingMoves(doc: ProjectDocument, id: string, days: number): [Task, Pick<Task, 'start' | 'end'>][] {
  const links = linksOf(doc)
  return tasks(doc).flatMap((t): [Task, Pick<Task, 'start' | 'end'>][] => {
    if (t.id === id || t.status === 'in progress' || t.status === 'done' || !(t.start || t.end) || !chainOf(links, t.id).has(id)) return []
    const start = t.start && daysAfter(t.start, days)
    const end = t.end && daysAfter(t.end, days)
    return (t.start && !start) || (t.end && !end) ? [] : [[t, { start, end }]]
  })
}

// What to offer once an edit has moved a Task's end (or its start, if it has no end): by how many days, and how many of the
// Tasks waiting on it can move as far. Undefined if none can, or the date was only now set or is cleared.
export function moveOffer(before: ProjectDocument, after: ProjectDocument, id: string): { days: number; count: number } | undefined {
  const [was, is] = [task(before, id), task(after, id)]
  const [from, to] = was?.end || is?.end ? [was?.end, is?.end] : [was?.start, is?.start]
  const days = from && to ? daysBetween(from, to) : 0
  const count = days ? waitingMoves(after, id, days).length : 0
  return count ? { days, count } : undefined
}

// Moves the Tasks waiting on a Task, as `moveOffer` offers.
export const moveWaiting = (doc: ProjectDocument, id: string, days: number): ProjectDocument =>
  withOverrides(doc, Object.fromEntries(waitingMoves(doc, id, days).map(([t, dates]) => [t.id, { ...asOverride(t), ...dates }])))
