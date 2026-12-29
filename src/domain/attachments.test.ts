import { expect, it } from 'vitest'
import { acceptedType } from './attachments.ts'

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))

it.each([
  ['\xff\xd8\xff\xe0\x00\x10JFIF', 'image/jpeg'],
  ['\x89PNG\r\n\x1a\n\x00\x00', 'image/png'],
  ['GIF89a\x01', 'image/gif'],
  ['RIFF\x24\x00\x0a\x00WEBPVP8 ', 'image/webp'],
  ['%PDF-1.7\n', 'application/pdf'],
  ['\r\n%PDF-1.4', 'application/pdf'],
])('knows an accepted file by its first bytes: %j', (start, type) => {
  expect(acceptedType(bytes(start))).toBe(type)
})

it.each(['', '<svg xmlns="http://www.w3.org/2000/svg">', '<!doctype html>', 'RIFF\x24\x00\x00\x00WAVEfmt ', 'plain words', `${' '.repeat(1024)}%PDF-1.7`])('accepts nothing else: %j', (start) => {
  expect(acceptedType(bytes(start))).toBeUndefined()
})
