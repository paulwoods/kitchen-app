import { useState } from 'react'
import { QuietInput } from './BlurInput.tsx'
import { typedAddress } from './domain/cabinetLines.ts'
import { WebLink } from './useScreen.tsx'

// The company's page for something to buy: a field for its address until there is one, then Open and Edit. An address that
// can't be used is refused with a message, until the field is gone back to or what it is `about`, such as a SKU, changes.
// `locked` says why it can't be typed yet.
export function LinkField({ of, address, about, locked, onCommit }: { of: string; address?: string; about?: string; locked?: string; onCommit: (address: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [refused, setRefused] = useState<{ about?: string; typed: string }>()
  return (
    <div onFocus={() => setRefused(undefined)} onBlur={(e) => e.target instanceof HTMLInputElement && setEditing(false)}>
      {address && !editing ? (
        <><WebLink href={address} label={`Open the page for ${of}`}>Open</WebLink> <button aria-label={`Edit the link of ${of}`} onClick={() => setEditing(true)}>Edit</button></>
      ) : (
        <QuietInput
          label={`Link of ${of}`} inputMode="url" autoFocus={editing} readOnly={!!locked} title={locked} value={address}
          onCommit={(typed = '') => {
            if (!typed.trim() && !address) return false // only spaces: nothing to clear
            if (typed.trim() && !typedAddress(typed)) {
              setRefused({ about, typed })
              return false
            }
            onCommit(typed)
          }}
        />
      )}
      {refused && refused.about === about && <p role="alert" className="error">Link not changed: “{refused.typed}” can't be used here. Type an http or https address.</p>}
    </div>
  )
}
