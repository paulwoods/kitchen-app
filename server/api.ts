// The Projects API over Postgres (ADR-0005): one row per Project, its Project document in `document`.
// A save names the version it started from; a stale one is refused with 409, never merged.
// A Project's Attachments are in a table of their own (ADR-0006), and changing one leaves the Project's version alone.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { pipeline } from 'node:stream/promises'
import pg from 'pg'
import { ATTACHMENT_LIMIT, acceptedType } from '../src/domain/attachments.ts'
import { checkProject } from '../src/domain/projectFile.ts'

// Connection from the standard PGHOST, PGPORT, PGUSER, PGPASSWORD and PGDATABASE variables.
// Time limits, so a stuck Postgres answers 500 rather than leaving a save hanging.
const pool = new pg.Pool({ connectionTimeoutMillis: 5000, query_timeout: 10000 })
pool.on('error', console.error) // an idle connection dropping (Postgres restarted) must not take the server down
// Created on first use, and tried again on the next request if Postgres wasn't up yet.
let ready: Promise<unknown> | undefined
const createTables = () => pool.query(`CREATE TABLE IF NOT EXISTS projects (
  id text PRIMARY KEY,
  name text NOT NULL,
  version integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  document jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS attachments (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  record text NOT NULL,
  name text NOT NULL,
  type text NOT NULL,
  added timestamptz NOT NULL DEFAULT now(),
  bytes bytea NOT NULL
);
CREATE INDEX IF NOT EXISTS attachments_project_id ON attachments (project_id)`).catch((error) => { ready = undefined; throw error })

const LIMIT = 5_000_000 // bytes: a Project is tens of KB

// Handles /api/* requests; false for anything else.
export async function handleApi(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://x')
  if (!url.pathname.startsWith('/api/')) return false
  try {
    await (ready ??= createTables())
    const attached = url.pathname.match(/^\/api\/projects\/([^/]+)\/attachments(?:\/([^/]+))?$/)
    if (attached) return await handleAttachments(req, res, url, decodeURIComponent(attached[1]), attached[2] && decodeURIComponent(attached[2]))
    const one = url.pathname.match(/^\/api\/projects\/([^/]+)$/)
    const id = one && decodeURIComponent(one[1])
    if (url.pathname === '/api/projects' && req.method === 'GET') {
      const { rows } = await pool.query('SELECT version, document AS project FROM projects ORDER BY name, id')
      return send(res, 200, rows)
    }
    if (id && req.method === 'PUT') {
      const body = await readJson(req)
      let project
      try {
        project = checkProject(body?.project)
      } catch (error) {
        return send(res, 400, { error: (error as Error).message })
      }
      if (project.id !== id || !Number.isInteger(body.version)) return send(res, 400, { error: 'bad request' })
      // A duplicate names the Project it is a `copyOf`, and is saved with copies of its Attachments or not at all.
      const create: pg.QueryConfig & { query_timeout: number } = {
        text: `WITH saved AS (
            INSERT INTO projects (id, name, version, document) VALUES ($1, $2, 1, $3) ON CONFLICT DO NOTHING RETURNING id, version
          ), copied AS (
            INSERT INTO attachments (id, project_id, record, name, type, added, bytes)
            SELECT gen_random_uuid(), saved.id, record, a.name, type, added, bytes FROM attachments a, saved WHERE project_id = $4
          ) SELECT version FROM saved`,
        values: [id, project.name, project, body.copyOf],
        query_timeout: 120_000, // there is no limit on how much there is to copy
      }
      const { rows } = body.version === 0
        ? await pool.query(create)
        : await pool.query('UPDATE projects SET name = $2, document = $3, version = version + 1, updated_at = now() WHERE id = $1 AND version = $4 RETURNING version',
          [id, project.name, project, body.version])
      return rows.length ? send(res, 200, rows[0]) : send(res, 409, { error: 'changed elsewhere' })
    }
    if (id && req.method === 'DELETE') {
      const { rowCount } = await pool.query('DELETE FROM projects WHERE id = $1 AND version = $2', [id, Number(url.searchParams.get('version'))])
      if (rowCount) return send(res, 204)
      const { rows } = await pool.query('SELECT 1 FROM projects WHERE id = $1', [id])
      return send(res, rows.length ? 409 : 204) // already gone is fine
    }
    return send(res, 404, { error: 'not found' })
  } catch (error) {
    console.error(error)
    return send(res, error instanceof SyntaxError ? 400 : 500, { error: 'server error' })
  }
}

// The Attachments of a Project, or the one with an `id`.
async function handleAttachments(req: IncomingMessage, res: ServerResponse, url: URL, project: string, id?: string): Promise<true> {
  if (!id && req.method === 'GET') {
    const { rows } = await pool.query('SELECT id, record, name, type, added, octet_length(bytes) AS size FROM attachments WHERE project_id = $1 ORDER BY added, id', [project])
    return send(res, 200, rows)
  }
  if (id && req.method === 'GET') return sendAttachment(req, res, project, id)
  // The browser makes the id, so trying again an upload whose answer was lost doesn't add it twice.
  if (id && req.method === 'PUT') {
    const [record, name] = [url.searchParams.get('record'), url.searchParams.get('name')?.trim()]
    const added = new Date(url.searchParams.get('added') ?? Date.now()) // an imported one keeps the date it had
    const bytes = await read(req, ATTACHMENT_LIMIT)
    if (!bytes) return send(res, 413, { error: 'it is over the limit of 10 MB' })
    const type = acceptedType(bytes)
    if (!type) return send(res, 415, { error: 'it is not a photo or PDF the app can keep' })
    if (!record || !name || Number.isNaN(added.getTime())) return send(res, 400, { error: 'bad request' })
    try {
      await pool.query('INSERT INTO attachments (id, project_id, record, name, type, added, bytes) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING', [id, project, record, name, type, added, bytes])
    } catch (error) {
      if ((error as { code?: string }).code === '23503') return send(res, 404, { error: 'no such Project' })
      throw error
    }
    const { rows } = await pool.query('SELECT id, record, name, type, added, octet_length(bytes) AS size FROM attachments WHERE project_id = $1 AND id = $2', [project, id])
    return rows.length ? send(res, 200, rows[0]) : send(res, 409, { error: 'this id is taken' })
  }
  if (id && req.method === 'PATCH') {
    const name = (await readJson(req))?.name
    if (typeof name !== 'string' || !name.trim()) return send(res, 400, { error: 'bad request' })
    const { rowCount } = await pool.query('UPDATE attachments SET name = $3 WHERE project_id = $1 AND id = $2', [project, id, name.trim()])
    return rowCount ? send(res, 204) : send(res, 404, { error: 'not found' })
  }
  if (id && req.method === 'DELETE') {
    await pool.query('DELETE FROM attachments WHERE project_id = $1 AND id = $2', [project, id])
    return send(res, 204) // already gone is fine
  }
  return send(res, 404, { error: 'not found' })
}

const PART = 1_000_000 // bytes: pg holds a part several times over, and the container has only 128 MB
async function sendAttachment(req: IncomingMessage, res: ServerResponse, project: string, id: string): Promise<true> {
  const { rows } = await pool.query('SELECT name, type, octet_length(bytes) AS size FROM attachments WHERE project_id = $1 AND id = $2', [project, id])
  if (!rows.length) return send(res, 404, { error: 'not found' })
  const { name, type, size } = rows[0]
  // Its bytes never change, so the browser may show the copy it has once it has asked whether it is still there.
  const headers = { ETag: `"${id}"`, 'Cache-Control': 'private, no-cache' }
  if (req.headers['if-none-match'] === headers.ETag) {
    res.writeHead(304, headers).end()
    return true
  }
  res.writeHead(200, {
    ...headers, 'Content-Type': type, 'Content-Length': size, 'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
  })
  try {
    await pipeline(async function* () {
      for (let at = 1; at <= size; at += PART) {
        const part = await pool.query('SELECT substring(bytes FROM $3 FOR $4) AS bytes FROM attachments WHERE project_id = $1 AND id = $2', [project, id, at, PART])
        if (!part.rows.length) throw new Error('deleted while it was being sent')
        yield part.rows[0].bytes
      }
    }, res)
  } catch (error) {
    if ((error as { code?: string }).code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error(error) // that one is the browser going away
    res.destroy() // too late for another status
  }
  return true
}

function send(res: ServerResponse, status: number, body?: unknown): true {
  res.writeHead(status, body === undefined ? {} : { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(body === undefined ? undefined : JSON.stringify(body))
  return true
}

// A request's body, or `undefined` if it is over `limit` bytes. That much is read and dropped, or the answer might not get through.
async function read(req: IncomingMessage, limit: number): Promise<Buffer | undefined> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) chunks.length = 0
    else chunks.push(chunk)
  }
  return size > limit ? undefined : Buffer.concat(chunks)
}

async function readJson(req: IncomingMessage) {
  const body = await read(req, LIMIT)
  if (!body) throw new SyntaxError('too large')
  return JSON.parse(body.toString())
}
