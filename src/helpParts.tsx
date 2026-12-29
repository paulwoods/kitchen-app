import type { ReactNode } from 'react'
import { SCREEN_TITLES, type Screen } from './router.ts'

// The pieces every Help section is written with.

// A link to a screen's section, by its name unless the sentence needs other words.
export const To = ({ screen, children }: { screen: Screen; children?: ReactNode }) => <a href={`#${screen}`}>{children ?? SCREEN_TITLES[screen]}</a>
// Something that may surprise the Owner-Builder.
export const Note = ({ children }: { children: ReactNode }) => <p className="help-note"><b>Note:</b> {children}</p>

// The whole of a Project in order, for Help and for a new Project's Overview, which link to its screens in their own ways.
export const STEPS_TITLE = 'From plans to a finished kitchen'
export function Steps({ link }: { link: (to: Screen | 'projects', name: string) => ReactNode }) {
  const to = (screen: Screen) => link(screen, SCREEN_TITLES[screen])
  return (
    <ol>
      <li>On the {link('projects', 'Project list')}, create a Project: one kitchen remodel.</li>
      <li>Measure your kitchen and draw it on the {to('existing')}.</li>
      <li>Turn the {to('proposed')} into the kitchen you want. Each difference between the two plans becomes a Change, such as a Wall removed or a sink moved.</li>
      <li>Check every Change on the {to('change-plan')}.</li>
      <li>Compare what your new Cabinets cost from different companies on {to('cabinets')}, and choose one.</li>
      <li>The Changes make your {to('tasks')}. Schedule them, then record {to('subcontractors')} and the Quotes they give you.</li>
      <li>Compare options for what you are buying, such as three faucets, on {to('selections')}. Choosing one fills in its Purchase.</li>
      <li>The Changes also make your {to('purchases')} and suggest {to('permits')}. Order the one and apply for the other in good time.</li>
      <li>The accepted Quotes, prices and fees add up in the {to('budget')}. Record what you pay there. The {to('packet')} puts the whole Project in one document.</li>
    </ol>
  )
}
