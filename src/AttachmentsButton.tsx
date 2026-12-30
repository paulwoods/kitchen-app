import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { addAttachments, attachmentAddress, deleteAttachment, dismissUpload, loadAttachments, renameAttachment, retryUpload, useAttachments } from './attachmentStore.ts'
import { QuietInput } from './BlurInput.tsx'
import { PDF, type Attachment } from './domain/attachments.ts'
import { Icon } from './Icon.tsx'
import { localDay } from './useScreen.tsx'

// Attachments on the screens: the paperclip button each record has, with the panel it opens, and the pieces that panel
// shares with the Attachments screen.

type One = { projectId: string; attachment: Attachment }

export const addedOn = (a: Attachment) => localDay(new Date(a.added))

// Opens an Attachment in a new tab: a photo's thumbnail, or a tile that says PDF.
export const AttachmentLink = ({ projectId, attachment: a }: One) => (
  <a className="thumbnail" href={attachmentAddress(projectId, a)} target="_blank" rel="noopener noreferrer" title="Opens in a new tab" aria-label={`Open ${a.name}`}>
    {a.type === PDF ? 'PDF' : <img src={attachmentAddress(projectId, a)} alt="" loading="lazy" />}
  </a>
)

export function AttachmentName({ projectId, attachment: a }: One) {
  const [failed, setFailed] = useState(false)
  return (
    <>
      <QuietInput
        label={`Name of ${a.name}`} required maxLength={200} value={a.name}
        onCommit={(typed) => {
          const name = typed!.trim()
          if (name === a.name) return false
          renameAttachment(projectId, a, name).then((done) => setFailed(!done))
        }}
      />
      {failed && <p role="alert" className="error">Not renamed: the server could not be reached.</p>}
    </>
  )
}

// Deleting is for good, as Undo doesn't reach Attachments, so it asks once more.
export function AttachmentDelete({ projectId, attachment: a }: One) {
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!asking) return <button className="danger" aria-label={`Delete ${a.name}`} onClick={() => setAsking(true)}>Delete</button>
  return (
    <>
      <button className="confirm" aria-label={`Delete ${a.name} for good`} onClick={() => deleteAttachment(projectId, a.id).then((done) => setFailed(!done))}>Delete for good</button>{' '}
      <button aria-label={`Keep ${a.name}`} onClick={() => { setAsking(false); setFailed(false) }}>Keep</button>
      {failed && <p role="alert" className="error">Not deleted: the server could not be reached.</p>}
    </>
  )
}

export const LoadTrouble = ({ projectId, trouble }: { projectId: string; trouble: string }) => (
  <p role="alert" className="error">{trouble} <button onClick={() => loadAttachments(projectId)}>Try again</button></p>
)

type Of = { projectId: string; record: string; name: string } // `record` is its key (see `attachmentRecords`), `name` what the screen calls it

// The paperclip of a Task, Permit, Inspection, Quote, Purchase, Payment or Warranty, with how many Attachments it has, if any.
export function AttachmentsButton(props: Of) {
  const [open, setOpen] = useState(false)
  const count = useAttachments(props.projectId).list?.filter((a) => a.record === props.record).length
  return (
    <>
      <button className="clip" title="Attachments" aria-haspopup="dialog" aria-label={`Attachments of ${props.name}${count ? `: ${count}` : ''}`} onClick={() => setOpen(true)}>
        <Icon name="attachments" />{count || ''}
      </button>
      {/* Out of the table it is in, whose styles are for its own fields. */}
      {open && createPortal(<AttachmentsPanel {...props} onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}

function AttachmentsPanel({ projectId, record, name, onClose }: Of & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal()
  }, [])
  const { list, trouble, uploads } = useAttachments(projectId)
  const mine = list?.filter((a) => a.record === record)
  const choose = (label: string, camera: boolean) => (
    <label className={`import${camera ? ' camera' : ''}`}>
      {label}
      <input type="file" multiple={!camera} accept={camera ? 'image/*' : 'image/*,application/pdf'} capture={camera ? 'environment' : undefined} onChange={(e) => {
        addAttachments(projectId, record, [...e.target.files!])
        e.target.value = '' // so the same file can be chosen again
      }} />
    </label>
  )
  return (
    <dialog
      ref={dialog}
      className="attachments"
      aria-label={`Attachments of ${name}`}
      onMouseDown={(e) => e.target === e.currentTarget && e.currentTarget.close()} // outside it, which lands on the dialog itself; not a click, which selecting a name's text may end there
      onKeyDown={(e) => e.stopPropagation()} // Ctrl+Z here must not undo an edit to the screen behind
      onClose={onClose}
    >
      <div>
        <h2>Attachments</h2>
        <p>{name}</p>
        {trouble ? <LoadTrouble projectId={projectId} trouble={trouble} /> : !mine ? <p>Loading…</p> : !mine.length && <p className="hint">None yet.</p>}
        <ul className="quiet">
          {mine?.map((a) => (
            <li key={a.id}>
              <AttachmentLink projectId={projectId} attachment={a} />
              <div><AttachmentName projectId={projectId} attachment={a} /><small>Added {addedOn(a)}</small></div>
              <div className="deletes"><AttachmentDelete projectId={projectId} attachment={a} /></div>
            </li>
          ))}
        </ul>
        {uploads.filter((u) => u.record === record).map((u) => (u.error ? (
          <p key={u.id} role="alert" className="error">
            {u.file.name} was not added: {u.error}.
            {u.retry && <button aria-label={`Retry ${u.file.name}`} onClick={() => retryUpload(projectId, u)}>Retry</button>}
            <button aria-label={`Dismiss ${u.file.name}`} onClick={() => dismissUpload(projectId, u.id)}>Dismiss</button>
          </p>
        ) : <p key={u.id} role="status">Adding {u.file.name}…</p>))}
        <div className="choices">
          {choose('Take a photo…', true)}
          {choose('Add photos or PDFs…', false)}
          <button onClick={() => dialog.current!.close()}>Close</button>
        </div>
      </div>
    </dialog>
  )
}
