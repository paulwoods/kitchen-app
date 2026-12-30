import type { Screen } from './router.ts'

// Each icon's lines, in a 24-unit square.
const ICONS = {
  overview: 'M4 4h7v9H4zM15 4h5v5h-5zM15 13h5v7h-5zM4 17h7v3H4z',
  existing: 'M4 4h16v16H4zM4 13h6M13 4v7',
  proposed: 'M4 4h16v16H4zM12 8.5v7M8.5 12h7',
  'change-plan': 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  elevations: 'M3 4h18v16H3zM3 9h7V4M14 9h7M10 20v-7H3M17.5 13v7M10 13h11',
  '3d-model': 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  tasks: 'M4 4h16v16H4zM8 12l3 3 5-6',
  subcontractors: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5a6.5 6.5 0 0 1 3.5 5.5',
  permits: 'M6 3h8l4 4v14H6zM9 14l2 2 4-4',
  attachments: 'M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5',
  cabinets: 'M4 3h16v18H4zM12 3v18M9 11v3M15 11v3',
  selections: 'M6.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.5 20a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.5 7h.01M13 7h7.5M13 17h7.5',
  purchases: 'M3 4h2.5L8 15h10l2-8H6.2M9.5 19.5h.01M16.5 19.5h.01',
  warranties: 'M12 3l7.5 3v5.5c0 4.5-3 7.7-7.5 9.5-4.5-1.8-7.5-5-7.5-9.5V6zM8.5 11.8l2.5 2.5 4.5-4.8',
  budget: 'M12 3v18M16.5 7.7C16 6.2 14.3 5.5 12 5.5c-2.6 0-4.5 1.1-4.5 3.2 0 4.6 9.2 2.2 9.2 6.8 0 2.1-2.1 3-4.7 3-2.4 0-4.3-.8-4.8-2.4',
  packet: 'M4 5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-2zM8.5 8H16M8.5 12H16',
  back: 'M19 12H5M11 6l-6 6 6 6',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.7a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.7h.01',
  dark: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
  light: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4',
  collapse: 'M4 4h16v16H4zM9 4v16M16 9l-3 3 3 3',
  expand: 'M4 4h16v16H4zM9 4v16M13 9l3 3-3 3',
  menu: 'M4 6h16M4 12h16M4 18h16',
} satisfies Record<Screen, string> & Record<string, string>
export type IconName = keyof typeof ICONS

// Always beside a name, seen or spoken, so it says nothing itself.
export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
)
