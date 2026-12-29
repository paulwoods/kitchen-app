import { useMemo, useRef, useState } from 'react'
import { LISTS, describeFilters, matches, readFilters, writeFilters, type FilteredScreen, type Filters } from './filters.ts'
import type { Attachment } from './domain/attachments.ts'
import type { ProjectDocument } from './domain/project.ts'
import { lastingId } from './domain/tasks.ts'
import { SCREEN_TITLES, navigate, useSearch } from './router.ts'
import { UNLINKED } from './wording.ts'

// A list's search and filters, which the address keeps: the `bar` above it, which of its rows it `shows`, by id, and
// whether that is all of them (`filtered` if anything is set). `add` applies a command that adds a row, and clears the
// filters if they would hide it. `attachments` are the Project's, for the list of them, as they are no part of `doc`.
export function useFilters(screen: FilteredScreen, doc: ProjectDocument, run: (cmd: (d: ProjectDocument) => ProjectDocument) => void, attachments?: Attachment[]) {
  const { one, many, rows, choices: choicesOf } = LISTS[screen]
  const choices = choicesOf(doc)
  const filters = readFilters(useSearch(), choices)
  const count = useRef<HTMLParagraphElement>(null)
  const all = useMemo(() => rows(doc, attachments), [rows, doc, attachments])

  // Every row that has matched since the filters last changed, so one edited until it no longer does stays in place.
  // An Orphaned Task kept is the same row under a new id.
  const key = writeFilters(filters)
  const [held, setHeld] = useState<{ key: string; ids: string[] }>({ key, ids: [] })
  const before = held.key === key ? held.ids : []
  const fresh = all.filter((r) => matches(r, filters)).map((r) => lastingId(r.id)).filter((id) => !before.includes(id))
  if (held.key !== key || fresh.length) setHeld({ key, ids: [...before, ...fresh] })
  const showing = new Set([...before, ...fresh])
  const shows = (id: string) => showing.has(lastingId(id))

  // Typing in the search box replaces the address, so Back doesn't undo it a letter at a time.
  const set = (change: Filters, replace = false) => navigate(location.pathname + writeFilters({ ...filters, ...change }), { replace })
  const clearAll = () => navigate(location.pathname)
  const clear = () => {
    clearAll()
    count.current?.focus() // the button just pressed goes
  }
  const add = (cmd: (d: ProjectDocument) => ProjectDocument) => {
    const next = cmd(doc)
    run(() => next)
    // A Payment can bring the Budget's line for untied money with it, which isn't what was added.
    const added = rows(next).filter((r) => r.id !== UNLINKED && !all.some((x) => x.id === r.id))
    if (added.some((r) => !matches(r, filters))) clearAll()
  }

  const said = describeFilters(filters, choices)
  const filtered = said.length > 0
  const shown = all.filter((r) => shows(r.id)).length
  const total = `${all.length} ${all.length === 1 ? one : many}`
  const counted = filtered ? `${shown} of ${total}` : total
  const bar = all.length > 0 && (
    <>
      <div className="filters" role="search">
        <input type="search" aria-label={`Search ${SCREEN_TITLES[screen]}`} placeholder={`Search ${SCREEN_TITLES[screen]}`} value={filters.q ?? ''} onChange={(e) => set({ q: e.target.value }, true)} />
        {choices.map(({ name, label, options }) =>
          options.length === 1 && options[0][1] === label ? (
            <label key={name}>
              <input type="checkbox" checked={!!filters[name]} onChange={(e) => set({ [name]: e.target.checked ? options[0][0] : '' })} />
              {label}
            </label>
          ) : (
            <select key={name} aria-label={`Filter by ${label}`} value={filters[name] ?? ''} onChange={(e) => set({ [name]: e.target.value })}>
              <option value="">Any {label}</option>
              {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          ),
        )}
        <p ref={count} role="status" tabIndex={-1}>{counted}</p>
        {filtered && <button onClick={clear}>Clear</button>}
      </div>
      {filtered && <p className="filtered">Showing {counted}. {said.join(' · ')}</p>}
      {filtered && !shown && <p className="no-match">No {many} match. <button onClick={clear}>Clear search and filters</button></p>}
    </>
  )
  return { bar, shows, filtered, add }
}

// Beside a total while a filter is on.
export const COUNTS_ALL = 'everything, not only what is shown'
