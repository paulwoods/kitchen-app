// The Projects API over Postgres (ADR-0005): one row per Project, its Project document in `document`.
// A save names the version it started from; a stale one is refused with 409, never merged.
import type { IncomingMessage, ServerResponse } from 'node:http'
import pg from 'pg'
import { checkProject } from '../src/domain/projectFile.ts'

// Connection from the standard PGHOST, PGPORT, PGUSER, PGPASSWORD and PGDATABASE variables.
// Time limits, so a stuck Postgres answers 500 rather than leaving a save hanging.
const pool = new pg.Pool({ connectionTimeoutMillis: 5000, query_timeout: 10000 })
pool.on('error', console.error) // an idle connection dropping (Postgres restarted) must not take the server down
// Created on first use, and tried again on the next request if Postgres wasn't up yet.
let ready: Promise<unknown> | undefined
const createTable = () => pool.query(`CREATE TABLE IF NOT EXISTS projects (
  id text PRIMARY KEY,
  name text NOT NULL,
  version integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  document jsonb NOT NULL
)`).catch((error) => { ready = undefined; throw error })

const LIMIT = 5_000_000 // bytes: a Project is tens of KB

// Handles /api/* requests; false for anything else.
export async function handleApi(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://x')
  if (!url.pathname.startsWith('/api/')) return false
  try {
    await (ready ??= createTable())
    const one = url.pathname.match(/^\/api\/projects\/([^/]+)$/)
    const id = one && decodeURIComponent(one[1])
    if (url.pathname === '/api/projects' && req.method === 'GET') {
      const { rows } = await pool.query('SELECT version, document AS project FROM projects ORDER BY name, id')
      return send(res, 200, rows)
    }
    if (id && req.method === 'PUT') {
      const body = JSON.parse(await read(req))
      let project
      try {
        project = checkProject(body?.project)
      } catch (error) {
        return send(res, 400, { error: (error as Error).message })
      }
      if (project.id !== id || !Number.isInteger(body.version)) return send(res, 400, { error: 'bad request' })
      const { rows } = body.version === 0
        ? await pool.query('INSERT INTO projects (id, name, version, document) VALUES ($1, $2, 1, $3) ON CONFLICT DO NOTHING RETURNING version',
          [id, project.name, project])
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

function send(res: ServerResponse, status: number, body?: unknown): true {
  res.writeHead(status, body === undefined ? {} : { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(body === undefined ? undefined : JSON.stringify(body))
  return true
}

async function read(req: IncomingMessage): Promise<string> {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (text.length > LIMIT) throw new SyntaxError('too large')
  }
  return text
}
