// The date some days after another (before it, if `days` is negative), both `YYYY-MM-DD`; undefined if it is past any the
// calendar can hold.
export function daysAfter(date: string, days: number): string | undefined {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return dayOf(d)
}

// The same day of the month, some months after a date, or that month's last day if it is too short; undefined as for `daysAfter`.
export function monthsAfter(date: string, months: number): string | undefined {
  const d = new Date(`${date}T00:00:00Z`)
  const day = d.getUTCDate()
  d.setUTCMonth(d.getUTCMonth() + months + 1, 0) // the last day of that month
  d.setUTCDate(Math.min(day, d.getUTCDate()))
  return dayOf(d)
}

function dayOf(d: Date): string | undefined {
  if (Number.isNaN(d.getTime())) return undefined
  const [day] = d.toISOString().split('T')
  return day.length === 10 ? day : undefined // a year of more than four digits has a sign too
}

// How many days after the date `from` the date `to` is: negative if it is before it, NaN if either can't be read.
export const daysBetween = (from: string, to: string) => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000
