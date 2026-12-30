import { AttachmentDelete, AttachmentLink, AttachmentName, LoadTrouble, addedOn } from './AttachmentsButton.tsx'
import { useAttachments } from './attachmentStore.ts'
import type { ProjectDocument } from './domain/project.ts'
import { Notes } from './PacketLists.tsx'
import { useFilters } from './useFilters.tsx'
import { ScreenHeader } from './useScreen.tsx'
import { attachmentRows } from './wording.ts'

// Every Attachment in the Project and what it is attached to, those whose record is gone first. They are added on the
// records themselves. There is no Undo here, as it never touches Attachments.
export function AttachmentScreen({ project }: { project: ProjectDocument }) {
  const { list, trouble } = useAttachments(project.id)
  const { bar, shows } = useFilters('attachments', project, () => {}, list)
  const listed = attachmentRows(project, list).filter((a) => shows(a.id))
  return (
    <div className="editor">
      <ScreenHeader project={project} screen="attachments" />
      <main className="tasks">
        {trouble ? <LoadTrouble projectId={project.id} trouble={trouble} /> : !list && <p>Loading…</p>}
        {bar}
        {list && !list.length && <p className="hint">No Attachments yet: press the paperclip on a Task, Permit, Inspection, Quote, Purchase, Payment or Warranty to add a photo or PDF to it.</p>}
        {listed.length > 0 && (
          <section className="few-columns">
            <table className="purchases quiet attachment-table" aria-label="Attachments">
              <thead>
                <tr><th>Open</th><th>Name</th><th>Added</th><th>Attached to</th><th className="actions">Actions</th></tr>
              </thead>
              <tbody>
                {listed.map((a) => (
                  <tr key={a.id}>
                    <td className="open"><AttachmentLink projectId={project.id} attachment={a} /></td>
                    <th scope="row"><AttachmentName projectId={project.id} attachment={a} /></th>
                    <td data-label="Added">{addedOn(a)}</td>
                    <td data-label="Attached to">{a.gone ? <Notes notes={[{ tone: 'warning', text: a.to }]} /> : a.to}</td>
                    <td className="actions"><AttachmentDelete projectId={project.id} attachment={a} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>
    </div>
  )
}
