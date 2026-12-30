import type { ProjectDocument } from './project.ts'
import { expectedDelivery, purchases, type Purchase } from './purchases.ts'
import { PHASES, tasks, tasksIn, type Phase, type Task } from './tasks.ts'

const DAY = 86_400_000
const dayOf = (date?: string) => Date.parse(`${date}T00:00:00Z`) / DAY // NaN without a date that can be read
const dateOf = (day: number) => new Date(day * DAY).toISOString().split('T')[0]
const monday = (day: number) => day - ((((day + 3) % 7) + 7) % 7) // day 0, in 1970, was a Thursday
const MOST_WEEKS = 400

// Where each thing on the Timeline falls: `at` is in days after `from`, the first day shown.
export type Bar = { task: Task; at: number; days: number }
export type Delivery = { purchase: Purchase; date: string; at: number }
export type Timeline = {
  from: string
  to: string
  days: number // from the first to the last
  weeks: { date: string; at: number }[]
  today?: number
  phases: { phase: Phase; bars: Bar[] }[]
  deliveries: Delivery[]
  undated: Task[]
}

// The Timeline of the Tasks that `shows` lets by, but for the Punch Items, and of every Purchase with a date it is expected: whole weeks, Monday to
// Sunday, from the first date to the last. A Task with one date is a day long, and one whose dates are the wrong way
// round covers both. With no Task dated there are no `phases`, and so nothing to draw.
export function timeline(doc: ProjectDocument, today: string, shows: (id: string) => boolean = () => true): Timeline {
  const all = tasks(doc).filter((t) => !t.punch && shows(t.id))
  const spans = new Map(all.flatMap((t) => {
    const days = [dayOf(t.start), dayOf(t.end)].filter((d) => !Number.isNaN(d))
    return days.length ? [[t, { first: Math.min(...days), last: Math.max(...days) }] as const] : []
  }))
  const due = purchases(doc).flatMap((purchase) => {
    const date = expectedDelivery(purchase)
    return date && !Number.isNaN(dayOf(date)) ? [{ purchase, date, day: dayOf(date) }] : []
  }).sort((a, b) => a.day - b.day)
  const undated = PHASES.flatMap((phase) => tasksIn(phase, all)).filter((t) => !spans.has(t))
  if (!spans.size) return { from: today, to: today, days: 1, weeks: [], phases: [], deliveries: [], undated }

  const from = monday(Math.min(...[...spans.values()].map((s) => s.first), ...due.map((d) => d.day)))
  const to = monday(Math.max(...[...spans.values()].map((s) => s.last), ...due.map((d) => d.day))) + 6
  const days = to + 1 - from
  const count = days / 7
  const step = Math.ceil(count / MOST_WEEKS) // a mistyped year, such as 0207, would give more lines than a browser can draw
  const now = dayOf(today)
  return {
    from: dateOf(from),
    to: dateOf(to),
    days,
    weeks: Array.from({ length: Math.ceil(count / step) }, (_, i) => ({ date: dateOf(from + i * step * 7), at: i * step * 7 })),
    today: now >= from && now <= to ? now - from : undefined,
    phases: PHASES.map((phase) => ({
      phase,
      bars: tasksIn(phase, all).flatMap((task) => {
        const span = spans.get(task)
        return span ? [{ task, at: span.first - from, days: span.last - span.first + 1 }] : []
      }),
    })).filter(({ bars }) => bars.length),
    deliveries: due.map(({ purchase, date, day }) => ({ purchase, date, at: day - from })),
    undated,
  }
}
