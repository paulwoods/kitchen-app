// The date some days after another (before it, if `days` is negative), both `YYYY-MM-DD`; undefined if it is past any the
// calendar can hold.
export function daysAfter(date: string, days: number): string | undefined {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  if (Number.isNaN(d.getTime())) return undefined
  const [day] = d.toISOString().split('T')
  return day.length === 10 ? day : undefined // a year of more than four digits has a sign too
}

// How many days after the date `from` the date `to` is: negative if it is before it, NaN if either can't be read.
export const daysBetween = (from: string, to: string) => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000
