import { ATTACHMENT_LIMIT, PDF, acceptedType } from './domain/attachments.ts'

const LONGEST = 2560 // pixels

// A photo's size once its long side is at most LONGEST pixels; a smaller one keeps its own.
export function shrunk(width: number, height: number): [number, number] {
  const scale = Math.min(1, LONGEST / Math.max(width, height))
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))]
}

// A file that can't be attached, however often it is tried.
export class Refusal extends Error {}

// What to upload for a chosen file: a PDF as it is, and any photo the browser can read as a JPEG, shrunk and the right way up.
export async function toUpload(file: File): Promise<Blob> {
  const type = acceptedType(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))
  const upload = type === PDF ? file : await toJpeg(file)
  if (upload.size > ATTACHMENT_LIMIT) throw new Refusal(`it is ${(Math.ceil(upload.size / 100_000) / 10).toFixed(1)} MB, and the limit is 10 MB`)
  return upload
}

async function toJpeg(file: File): Promise<Blob> {
  const photo = await createImageBitmap(file).catch(() => {
    throw new Refusal('it is not a PDF, or a photo this browser can read')
  })
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = shrunk(photo.width, photo.height)
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff' // a JPEG has no transparency: what is see-through would come out black
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(photo, 0, 0, canvas.width, canvas.height)
  photo.close()
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Refusal('this browser could not shrink it'))), 'image/jpeg', 0.85))
}
