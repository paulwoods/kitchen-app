import { useSyncExternalStore } from 'react'
import { Icon } from './Icon.tsx'

// The width at which index.css stacks the page for a phone, where the sidebar opens from the header's menu button.
const phone = () => matchMedia('screen and (max-width: 700px)')
const onPhone = (changed: () => void) => {
  const query = phone()
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}
export const usePhone = () => useSyncExternalStore(onPhone, () => phone().matches)

// Opens the sidebar on a phone, from the header of every page.
export function MenuButton() {
  return usePhone() && (
    <button className="menu" aria-label="Menu" aria-haspopup="dialog" onClick={() => document.querySelector<HTMLDialogElement>('dialog.sidebar')?.showModal()}>
      <Icon name="menu" />
    </button>
  )
}
