import type { ReactNode } from 'react'
import { SCREEN_TITLES, type Screen } from './router.ts'

// The pieces every Help section is written with.

// A link to a screen's section, by its name unless the sentence needs other words.
export const To = ({ screen, children }: { screen: Screen; children?: ReactNode }) => <a href={`#${screen}`}>{children ?? SCREEN_TITLES[screen]}</a>
// Something that may surprise the Owner-Builder.
export const Note = ({ children }: { children: ReactNode }) => <p className="help-note"><b>Note:</b> {children}</p>
