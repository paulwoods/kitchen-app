import type { InputHTMLAttributes } from 'react'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'onBlur'> & {
  label: string
  value?: string
  onCommit: (v: string | undefined) => void
}

// An input committed once the Owner-Builder leaves it (or presses Enter), not on every keystroke: half-typed values
// would otherwise re-sort lists under them and each fill an Undo step. Keyed by value so Undo shows through. An
// emptied input commits `undefined`.
export function BlurInput({ label, value, onCommit, ...rest }: Props) {
  return (
    <input
      {...rest}
      key={value}
      aria-label={label}
      defaultValue={value ?? ''}
      onBlur={(e) => {
        // A number the browser can't read shows as '': put the saved value back rather than clear it.
        if (e.target.validity.badInput) e.target.value = value ?? ''
        else if (e.target.value !== (value ?? '')) onCommit(e.target.value || undefined)
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}
