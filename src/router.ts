import { createElement, useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'
import type { PlanName } from './domain/project.ts'

// ponytail: hand-rolled router; every route is `/`, `/help`, `/help/:section`, `/compare/:id/:id` or `/projects/:id/:screen`. Switch to a library if that stops holding.
// The screens in the sidebar's order, under its headings.
export const SCREEN_GROUPS = [
  { title: 'Overview', screens: ['overview'] },
  { title: 'Plans', screens: ['existing', 'proposed', 'change-plan', 'elevations', '3d-model'] },
  { title: 'Work', screens: ['tasks', 'subcontractors', 'permits', 'attachments'] },
  { title: 'Money', screens: ['cabinets', 'selections', 'purchases', 'warranties', 'budget'] },
  { title: 'Project Packet', screens: ['packet'] },
] as const
export type Screen = (typeof SCREEN_GROUPS)[number]['screens'][number]
export const SCREENS = SCREEN_GROUPS.flatMap<Screen>((g) => g.screens)
export const SCREEN_TITLES: Record<Screen, string> = { overview: 'Overview', existing: 'Existing Plan', proposed: 'Proposed Plan', 'change-plan': 'Change Plan', elevations: 'Elevations', '3d-model': '3D Model', cabinets: 'Cabinets', tasks: 'Tasks', subcontractors: 'Subcontractors', selections: 'Selections', purchases: 'Purchases', warranties: 'Warranties', permits: 'Permits', attachments: 'Attachments', budget: 'Budget', packet: 'Project Packet' }

// The sections of Help: getting started, the Project list, then one for each screen.
export type HelpSection = 'start' | 'projects' | Screen
export const HELP_SECTIONS: HelpSection[] = ['start', 'projects', ...SCREENS]

export type Route =
  | { name: 'list' }
  | { name: 'help'; section?: HelpSection } // no section: the Contents
  | { name: 'compare'; projectIds: [string, string] }
  | { name: 'project'; projectId: string; screen: Screen }
  | { name: 'redirect'; to: string }

export const projectPath = (projectId: string, screen: Screen = 'overview') =>
  `/projects/${encodeURIComponent(projectId)}/${screen}`

export const helpPath = (section: HelpSection) => `/help/${section}`

// The Comparison of two Projects, the first on the left.
export const comparisonPath = (first: string, second: string) => `/compare/${encodeURIComponent(first)}/${encodeURIComponent(second)}`

// An Elevation of a plan, by its id, or the first if none is given.
export const elevationPath = (projectId: string, plan: PlanName, id?: string) =>
  `${projectPath(projectId, 'elevations')}?${new URLSearchParams({ plan, ...(id && { elevation: id }) })}`

export function parseRoute(path: string): Route {
  if (path === '/') return { name: 'list' }
  if (/^\/help\/?$/.test(path)) return { name: 'help' }
  const help = /^\/help\/(.+?)\/?$/.exec(path)
  if (help) {
    const section = HELP_SECTIONS.find((s) => s === help[1])
    return section ? { name: 'help', section } : { name: 'redirect', to: '/help' }
  }
  const pair = /^\/compare\/([^/]+)\/([^/]+)\/?$/.exec(path)
  if (pair) return { name: 'compare', projectIds: [decodeURIComponent(pair[1]), decodeURIComponent(pair[2])] }
  const m = /^\/projects\/([^/]+)(?:\/([^/]*))?\/?$/.exec(path)
  if (!m) return { name: 'redirect', to: '/' }
  const projectId = decodeURIComponent(m[1])
  const screen = SCREENS.find((s) => s === m[2])
  return screen ? { name: 'project', projectId, screen } : { name: 'redirect', to: projectPath(projectId) }
}

export function navigate(to: string, { replace = false } = {}) {
  const from = location.pathname
  history[replace ? 'replaceState' : 'pushState'](null, '', to)
  dispatchEvent(new PopStateEvent('popstate'))
  if (location.pathname !== from) scrollTo(0, 0) // another page starts at its top, where the whole page scrolls; a filter stays put
}

const subscribe = (cb: () => void) => {
  addEventListener('popstate', cb)
  return () => removeEventListener('popstate', cb)
}
export const usePath = () => useSyncExternalStore(subscribe, () => location.pathname)
// The query string, where a list keeps its search and filters (useFilters.tsx).
export const useSearch = () => useSyncExternalStore(subscribe, () => location.search)

// A real <a href> (bookmarkable, middle-click opens a tab) that navigates in-app on a plain click.
export function Link({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const { pathname, hash } = e.currentTarget
    if (hash && pathname === location.pathname) return // a place on this page, which the browser goes to by itself
    e.preventDefault()
    navigate(href)
  }
  return createElement('a', { href, onClick, ...rest })
}
