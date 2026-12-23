import { useSyncExternalStore } from 'react'

// The theme on screen is <html data-theme>, which index.html sets before the first paint. It follows the device until
// the theme button is first used; that choice is kept in this browser, under the key index.html reads.
const THEME = 'kitchen-app.theme'
const root = document.documentElement

let chosen = false
try {
  chosen = ['light', 'dark'].includes(localStorage.getItem(THEME) ?? '')
} catch { /* unavailable: nothing was kept */ }

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
  if (!chosen) root.dataset.theme = e.matches ? 'dark' : 'light'
})

const onTheme = (changed: () => void) => {
  const observer = new MutationObserver(changed)
  observer.observe(root, { attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}
export const useTheme = () => useSyncExternalStore(onTheme, () => root.dataset.theme)

export function chooseTheme(theme: 'light' | 'dark') {
  chosen = true
  root.dataset.theme = theme
  try {
    localStorage.setItem(THEME, theme)
  } catch { /* unavailable: the choice lasts until the page is reloaded */ }
}
