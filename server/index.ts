// The production server (ADR-0005): the built app from dist/ plus the Projects API, on port 8080 behind Caddy.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { handleApi } from './api.ts'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.json': 'application/json',
}

createServer(async (req, res) => {
  if (await handleApi(req, res)) return
  // Any path without an extension is a route inside the app: serve index.html.
  let file = join(root, 'index.html')
  let path = '/'
  try {
    path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname))
    if (extname(path)) file = join(root, path)
    if (!file.startsWith(root)) throw new Error('outside dist')
    const body = await readFile(file)
    res.writeHead(200, {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream',
      // Vite content-hashes /assets, so they can be cached forever; index.html and the favicon keep their names.
      'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    })
    res.end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(Number(process.env.PORT ?? 8080))
