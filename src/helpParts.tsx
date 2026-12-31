import type { ReactNode } from 'react'
import { Link, SCREEN_TITLES, helpPath, type Screen } from './router.ts'

// The pieces every Help section is written with.

// A link to a screen's section, by its name unless the sentence needs other words.
export const To = ({ screen, children }: { screen: Screen; children?: ReactNode }) => <Link href={helpPath(screen)}>{children ?? SCREEN_TITLES[screen]}</Link>
// Something that may surprise the Owner-Builder.
export const Note = ({ children }: { children: ReactNode }) => <p className="help-note"><b>Note:</b> {children}</p>

// The whole of a Project in order, for Help and for a new Project's Overview, which link to its screens in their own ways.
export const STEPS_TITLE = 'From plans to a finished kitchen'
export function Steps({ link }: { link: (to: Screen | 'projects', name: string) => ReactNode }) {
  const to = (screen: Screen) => link(screen, SCREEN_TITLES[screen])
  return (
    <ol>
      <li>Create a Project on the {link('projects', 'Project list')}. One Project is one kitchen remodel.</li>
      <li>Measure your kitchen and draw it on the {to('existing')}.</li>
      <li>Turn the {to('proposed')} into the kitchen you want. Each difference between the two plans becomes a Change, such as a Wall removed or a sink moved.</li>
      <li>Check every Change on the {to('change-plan')}.</li>
      <li>On {to('cabinets')}, compare what different companies charge for your new Cabinets, and choose one.</li>
      <li>Schedule your {to('tasks')}, which the app makes from your Changes. Then record your {to('subcontractors')} and the Quotes they give you.</li>
      <li>On {to('selections')}, compare options for the things you're buying, such as three faucets. When you choose one, its Purchase is filled in for you.</li>
      <li>Order your {to('purchases')} and apply for your {to('permits')} in good time. Your Changes make the Purchases and suggest the Permits.</li>
      <li>Watch the {to('budget')}, which adds up the accepted Quotes, prices and fees, and record what you pay there. When you want the whole Project in one document, open the {to('packet')}.</li>
    </ol>
  )
}
