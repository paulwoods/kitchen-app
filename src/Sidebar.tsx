import { useEffect, useRef, useState, type ReactNode } from 'react'
import { version } from '../package.json'
import { Icon, type IconName } from './Icon.tsx'
import { MenuButton, usePhone } from './MenuButton.tsx'
import { Link, SCREEN_GROUPS, SCREEN_TITLES, helpPath, parseRoute, projectPath, usePath } from './router.ts'
import { chooseTheme, useTheme } from './theme.ts'

// Whether the sidebar is collapsed, kept in this browser once for the two plans you edit, which need the width, and once
// for every other screen.
type Place = 'plans' | 'others'
const KEY = 'kitchen-app.sidebar.'
function readCollapsed(place: Place) {
  try {
    const kept = localStorage.getItem(KEY + place)
    if (kept) return kept === 'collapsed'
  } catch { /* unavailable: nothing was kept */ }
  return place === 'plans'
}
function useCollapsed(place: Place) {
  const [collapsed, setCollapsed] = useState(() => ({ plans: readCollapsed('plans'), others: readCollapsed('others') }))
  const toggle = () => {
    const next = !collapsed[place]
    setCollapsed({ ...collapsed, [place]: next })
    try {
      localStorage.setItem(KEY + place, next ? 'collapsed' : 'expanded')
    } catch { /* unavailable: the choice lasts until the page is reloaded */ }
  }
  return [collapsed[place], toggle] as const
}

// Holds one link or button. Collapsed, its label is only spoken, so it is shown beside it on hover and keyboard focus.
// It is placed in the window, as the list it is in scrolls and would clip it.
function Item({ label, collapsed, children }: { label: string; collapsed: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState<number | null>(null)
  const show = () => setTop(ref.current!.getBoundingClientRect().top)
  const hide = () => setTop(null)
  const shown = top !== null
  useEffect(() => {
    if (!shown) return
    window.addEventListener('scroll', show, true) // the list's own scrolling too, as Tab brings a link into view
    return () => window.removeEventListener('scroll', show, true)
  }, [shown])
  const focused = () => !!ref.current!.querySelector(':focus-visible')
  return (
    <div ref={ref} onMouseEnter={show} onMouseLeave={() => focused() || hide()} onFocus={() => focused() && show()} onBlur={hide}>
      {children}
      {collapsed && shown && <span className="tip" aria-hidden="true" style={{ top }}>{label}</span>}
    </div>
  )
}

const Labelled = ({ icon, label }: { icon: IconName; label: string }) => <><Icon name={icon} /><span className="label">{label}</span></>

// The links to the screens of the Project the address names, unless what it names is `missing`; then Help, at this screen's section,
// the theme button, the version and, given `toggle`, the collapse button.
function SidebarItems({ collapsed, toggle, missing }: { collapsed: boolean; toggle?: () => void; missing?: boolean }) {
  const route = parseRoute(usePath())
  const other = useTheme() === 'dark' ? 'light' : 'dark'
  const project = route.name === 'project' && !missing ? route : null
  const help = project ? helpPath(project.screen) : route.name === 'list' ? helpPath('projects') : route.name === 'compare' && !missing ? `${helpPath('projects')}#compare` : '/help'
  const onList = route.name === 'list'
  const themeLabel = `Switch to ${other} mode`
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar'
  return (
    <>
      <nav aria-label="Screens">
        <Item label="Projects" collapsed={collapsed}>
          <Link href="/" aria-current={onList ? 'page' : undefined}><Labelled icon={onList ? 'list' : 'back'} label="Projects" /></Link>
        </Item>
        {project && SCREEN_GROUPS.map(({ title, screens }) => (
          <div key={title} className="group">
            {screens.length > 1 && <p aria-hidden="true">{title}</p>}
            <ul aria-label={title}>
              {screens.map((s) => (
                <li key={s}>
                  <Item label={SCREEN_TITLES[s]} collapsed={collapsed}>
                    <Link href={projectPath(project.projectId, s)} aria-current={s === project.screen ? 'page' : undefined}><Labelled icon={s} label={SCREEN_TITLES[s]} /></Link>
                  </Item>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="foot">
        <Item label="Help" collapsed={collapsed}>
          {/* In a new tab, so nothing on this page is lost. */}
          <a href={help} target="_blank" title={collapsed ? undefined : 'Opens in a new tab'} aria-current={route.name === 'help' ? 'page' : undefined}>
            <Labelled icon="help" label="Help" />
          </a>
        </Item>
        {/* Shows the theme it switches to. */}
        <Item label={themeLabel} collapsed={collapsed}>
          <button onClick={() => chooseTheme(other)}><Labelled icon={other} label={themeLabel} /></button>
        </Item>
        <small className="version">v{version}</small>
        {toggle && (
          <Item label={toggleLabel} collapsed={collapsed}>
            <button onClick={toggle}><Labelled icon={collapsed ? 'expand' : 'collapse'} label={toggleLabel} /></button>
          </Item>
        )}
      </div>
    </>
  )
}

function Sidebar({ missing }: { missing?: boolean }) {
  const route = parseRoute(usePath())
  const phone = usePhone()
  const [collapsed, toggle] = useCollapsed(route.name === 'project' && ['existing', 'proposed'].includes(route.screen) ? 'plans' : 'others')
  if (!phone)
    return (
      <div className={`sidebar${collapsed ? ' collapsed' : ''}`}>
        <SidebarItems collapsed={collapsed} toggle={toggle} missing={missing} />
      </div>
    )
  return (
    <dialog
      className="sidebar"
      aria-label="Menu"
      // A link closes it, as does a tap outside, which lands on the dialog itself.
      onClick={(e) => (e.target === e.currentTarget || (e.target as Element).closest('a')) && e.currentTarget.close()}
      // The plan's shortcuts listen on the window: Esc here only closes the menu, and Delete does nothing.
      onKeyDown={(e) => e.stopPropagation()}
      // The screen it was opened from may be gone, and its menu button with it.
      onClose={() => document.querySelector<HTMLElement>('.menu')?.focus()}
    >
      <SidebarItems collapsed={false} missing={missing} />
    </dialog>
  )
}

// Every page of the app: the sidebar, then what it holds. `missing`: a Project the address names is not there.
export function Shell({ children, missing }: { children: ReactNode; missing?: boolean }) {
  return (
    <div className="shell">
      <Sidebar missing={missing} />
      <div className="content">{children}</div>
    </div>
  )
}

// A page that is not a Project's screen, with the same header and panel: the menu button on a phone, its title and its
// own `actions`, if any. It has no title while it is loading.
export function Page({ title, actions, className = '', children }: { title?: string; actions?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className="editor page">
      <header>
        <MenuButton />
        {title && <h1>{title}</h1>}
        {actions}
      </header>
      <main className={`tasks ${className}`}>{children}</main>
    </div>
  )
}
