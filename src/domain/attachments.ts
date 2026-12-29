// A photo or PDF kept with something in the Project, but not in its Project document (ADR-0006). `record` names what it is
// attached to (see `attachmentRecords`), `type` is its media type and `added` the moment it was added, in ISO form.
export type Attachment = { id: string; record: string; name: string; type: string; added: string }

export const ATTACHMENT_LIMIT = 10_000_000 // bytes
export const PDF = 'application/pdf'

// The media type of a file by its own first bytes, whatever it says it is; `undefined` for one that isn't accepted.
// SVG isn't, as it can carry scripts. A PDF may have up to 1 KB before its heading, as other PDF readers allow.
export function acceptedType(bytes: Uint8Array): string | undefined {
  const start = String.fromCharCode(...bytes.subarray(0, 1024))
  if (start.startsWith('\xff\xd8\xff')) return 'image/jpeg'
  if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
  if (/^GIF8[79]a/.test(start)) return 'image/gif'
  if (/^RIFF[^]{4}WEBP/.test(start)) return 'image/webp'
  if (start.includes('%PDF-')) return PDF
}
