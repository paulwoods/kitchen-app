import type { InputHTMLAttributes } from 'react'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'onBlur'> & {
  label: string
  value?: string
  onCommit: (v: string | undefined) => void | false
}

// An input committed once the Owner-Builder leaves it (or presses Enter), not on every keystroke: half-typed values
// would otherwise re-sort lists under them and each fill an Undo step. Keyed by value so Undo shows through. An
// emptied input commits `undefined`, unless it is `required`: then the saved value is put back, as it is if `onCommit`
// returns false to refuse one.
export function BlurInput({ label, value, onCommit, ...rest }: Props) {
  return (
    <input
      {...rest}
      key={value}
      aria-label={label}
      defaultValue={value ?? ''}
      onBlur={(e) => {
        // A number the browser can't read shows as '': put the saved value back rather than clear it.
        if (e.target.validity.badInput || (rest.required && !e.target.value.trim())) e.target.value = value ?? ''
        else if (e.target.value !== (value ?? '') && onCommit(e.target.value || undefined) === false) e.target.value = value ?? ''
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

// A quiet field for several lines of text, where Enter starts a new one. Space around the text is dropped. If `onCommit`
// returns false to refuse it, the saved text is put back. With `oneLine` it only wraps: Enter commits, and pasted lines run on.
export function QuietTextarea({ label, value = '', oneLine, onCommit }: { label: string; value?: string; oneLine?: boolean; onCommit: (v: string) => void | false }) {
  return (
    <textarea
      key={value}
      aria-label={label}
      placeholder="–"
      defaultValue={value}
      onBlur={(e) => {
        const tidy = (s: string) => (oneLine ? s.trim().replace(/\s+/g, ' ') : s.trim())
        const text = tidy(e.target.value)
        if (text === tidy(value) || onCommit(text) === false) e.target.value = value
      }}
      onKeyDown={(e) => {
        if (!oneLine || e.key !== 'Enter') return
        e.preventDefault()
        e.currentTarget.blur()
      }}
    />
  )
}

// A date in a table of quiet fields: while empty it reads "Set date", which index.css draws over it.
export const DateInput = (props: Omit<Props, 'type'>) => <span className="date"><BlurInput type="date" {...props} /></span>

// Any other field in such a table: while empty it reads "–", or what it stands for if that is known.
export const QuietInput = (props: Props) => <BlurInput {...props} placeholder={props.placeholder || '–'} />
