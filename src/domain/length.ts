// Lengths are stored as whole sixteenths of an inch (ponytail: imperial only; metric is a display concern later).
export const INCH = 16
export const FOOT = 12 * INCH

// [feet'] [inches] [num/den] ["]  — e.g. 10' 4 1/2", 124.5", 3/16", 36
const LENGTH = /^(?:(\d+(?:\.\d+)?)\s*')?\s*(\d+(?:\.\d+)?)?\s*(?:(\d+)\s*\/\s*(\d+))?\s*"?$/

// Returns a positive whole number of sixteenths, or null for anything that isn't a usable length.
export function parseLength(text: string): number | null {
  const m = LENGTH.exec(text.trim())
  if (!m) return null
  const [, feet, inches, num, den] = m
  const total =
    Number(feet ?? 0) * 12 + Number(inches ?? 0) + (num !== undefined ? Number(num) / Number(den) : 0)
  const sixteenths = Math.round(total * INCH)
  return Number.isFinite(sixteenths) && sixteenths > 0 ? sixteenths : null
}

export function formatLength(sixteenths: number): string {
  const s = Math.round(sixteenths)
  const feet = Math.floor(s / FOOT)
  const inches = Math.floor((s % FOOT) / INCH)
  let num = s % INCH
  let den = INCH
  while (num && num % 2 === 0) {
    num /= 2
    den /= 2
  }
  return `${feet}' ${inches}${num ? ` ${num}/${den}` : ''}"`
}
