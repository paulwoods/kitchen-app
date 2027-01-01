// What moves in the 3D Model and what waits for what, without knowing what draws it. Each door, drawer and Roll-out Tray, by its
// id: how far open it is and is going to be, from 0 to 1, and for a tray the ids of the doors it is `behind`. A tray slides only
// while all of those are fully open, and a door closes only once no tray behind it is out.
export type Moving = { at: number; to: number; behind?: string[] }

// Opens what is clicked, or closes it, and with a door whatever is out behind it. A tray does nothing unless its doors are open, or opening.
export function toggle(all: Map<string, Moving>, id: string) {
  const m = all.get(id)!
  if (m.behind?.some((door) => !all.get(door)!.to)) return
  m.to = m.to ? 0 : 1
  if (!m.to) for (const tray of all.values()) if (tray.behind?.includes(id)) tray.to = 0
}

// Moves each by up to `step`, except what has to wait. True until all are where they are going.
export function advance(all: Map<string, Moving>, step: number): boolean {
  for (const [id, m] of all) {
    const waits = m.to ? m.behind?.some((door) => all.get(door)!.at < 1) : [...all.values()].some((tray) => tray.at > 0 && tray.behind?.includes(id))
    if (!waits) m.at = m.to > m.at ? Math.min(m.to, m.at + step) : Math.max(m.to, m.at - step)
  }
  return [...all.values()].some((m) => m.at !== m.to)
}
