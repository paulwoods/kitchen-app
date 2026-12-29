import { useEffect, useRef, useState } from 'react'
import { readAttachments } from './attachmentStore.ts'
import { megabytes, type Attachment } from './domain/attachments.ts'
import type { ProjectDocument } from './domain/project.ts'
import type { FileAttachment } from './domain/projectFile.ts'

// The longest text Chrome can hold is about 537 million characters, and an Import reads the file as one text. This is as
// many bytes as fit in that as base64, with room left for the Project.
const LIMIT = 390_000_000

type Props = {
  project: ProjectDocument
  attachments: Attachment[]
  onDownload: (attachments?: FileAttachment[]) => void // throws if the browser can't build the file
  onClose: () => void
}

// Asks whether a Project's export is to include its Attachments, and reads them if so.
export function ExportDialog({ project, attachments, onDownload, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const reading = useRef<AbortController>(null)
  const [step, setStep] = useState(0) // the number of the Attachment being read
  const [trouble, setTrouble] = useState<string | null>(null)
  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal()
    return () => reading.current?.abort()
  }, [])
  const count = attachments.length
  const size = attachments.reduce((sum, a) => sum + a.size, 0)

  const include = async () => {
    const tooLarge = 'With its Attachments, this Project is too large for one file. You can still export it without them.'
    setTrouble(null)
    if (size > LIMIT) return setTrouble(tooLarge)
    const { signal } = (reading.current = new AbortController())
    let read: FileAttachment[]
    try {
      read = await readAttachments(project.id, attachments, setStep, signal)
    } catch {
      if (!signal.aborted) setTrouble('The Attachments could not be read from the server. Leave them out, or press Cancel and export again.')
      return setStep(0)
    }
    if (signal.aborted) return
    try {
      onDownload(read)
      onClose()
    } catch {
      setTrouble(tooLarge)
      setStep(0)
    }
  }

  return (
    <dialog ref={dialog} className="attachments" aria-label={`Export ${project.name}`} onClose={onClose}>
      <div>
        <h2>Export {project.name}</h2>
        <p>It has {count === 1 ? '1 Attachment' : `${count} Attachments`}, {megabytes(size)} in all. Include {count === 1 ? 'it' : 'them'} in the file?</p>
        {step > 0 && <p role="status">Reading Attachment {step} of {count}…</p>}
        {trouble && <p role="alert" className="error">{trouble}</p>}
        <div className="choices">
          <button className="primary" disabled={step > 0} onClick={include}>Include Attachments</button>
          <button disabled={step > 0} onClick={() => { onDownload(); onClose() }}>Leave them out</button>
          <button onClick={() => dialog.current!.close()}>Cancel</button>
        </div>
      </div>
    </dialog>
  )
}
