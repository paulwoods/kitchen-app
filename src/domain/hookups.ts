import { circuitText, proposedPlan, SERVICES, servedElements, utilityPointsOf, type Hookups, type Point, type ProjectDocument, type Service, type UtilityPoint } from './project.ts'

// A Hookup of an item on the Proposed Plan that no Utility Point linked to it provides. `ids` is the item alone, and `id` tells its
// Hookup too. `at` is where its marker goes. `measurement` is what was found: accepted, it stays so until that differs.
export type HookupWarning = { id: string; rule: 'hookup'; ids: [string]; hookup: 'circuit' | Service; takes: Hookups; linked: UtilityPoint[]; measurement: string; at: Point }

// Nominal volts that are the same service under other names; any others match only themselves.
const VOLT_FAMILIES = [[110, 115, 120, 125], [220, 230, 240, 250]]
const sameVolts = (a: number, b?: number) => a === b || VOLT_FAMILIES.some((f) => f.includes(a) && f.includes(b!))

// Whether an outlet provides a circuit. Only what the circuit gives is checked, and what isn't known of the outlet provides nothing.
const provides = (outlet: UtilityPoint, { volts, amps }: Hookups) =>
  (volts === undefined || sameVolts(volts, outlet.volts)) && (amps === undefined || (outlet.amps ?? 0) >= amps)

export const outletsOf = (linked: UtilityPoint[]) => linked.filter((u) => u.kind === 'outlet')

// Every Hookup Warning on the Proposed Plan, accepted or not. Worked out from it, never stored, and nothing is refused.
function allWarnings(doc: ProjectDocument): HookupWarning[] {
  const plan = proposedPlan(doc)
  return servedElements(plan).flatMap((item) => {
    const takes = item.hookups ?? {}
    const linked = utilityPointsOf(plan, item.id)
    const outlets = outletsOf(linked)
    const circuit = circuitText(takes)
    const warning = (hookup: HookupWarning['hookup'], measurement: string): HookupWarning =>
      ({ id: `hookup-${hookup}:${item.id}`, rule: 'hookup', ids: [item.id], hookup, takes, linked, measurement, at: item.position })
    return [
      ...(circuit && !outlets.some((o) => provides(o, takes)) ? [warning('circuit', `${circuit}: ${outlets.map((o) => circuitText(o) ?? '?').sort().join(', ')}`)] : []),
      ...SERVICES.filter((s) => takes[s] && !linked.some((u) => u.kind === s)).map((s) => warning(s, 'none')),
    ]
  })
}
const isAccepted = (doc: ProjectDocument, w: HookupWarning) => doc.acceptedHookups?.[w.id] === w.measurement

// Those that show on the plan and the Overview, then those the Owner-Builder accepted.
export const hookupWarnings = (doc: ProjectDocument) => allWarnings(doc).filter((w) => !isAccepted(doc, w))
export const acceptedHookups = (doc: ProjectDocument) => allWarnings(doc).filter((w) => isAccepted(doc, w))

// Accepts a Hookup Warning as it now stands, or takes that back; one the plan doesn't have is left alone.
export function acceptHookup(doc: ProjectDocument, id: string, accept: boolean): ProjectDocument {
  const warning = allWarnings(doc).find((w) => w.id === id)
  if (!warning) return doc
  const accepted = { ...doc.acceptedHookups }
  if (accept) accepted[id] = warning.measurement
  else delete accepted[id]
  return { ...doc, acceptedHookups: accepted }
}
