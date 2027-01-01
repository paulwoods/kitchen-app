// Makes the browser tests' database afresh, so nothing is left from a run that was killed. playwright.config.ts runs this
// before it starts the server. The name is fixed here, so this can never drop the database with the real Projects.
import pg from 'pg'

const client = new pg.Client({ database: 'postgres', connectionTimeoutMillis: 5000 })
try {
  await client.connect()
} catch (error) {
  console.error(`The browser tests need Postgres, and can't connect to it at ${client.host}:${client.port}. Is it up? (${[error.code, error.message].filter(Boolean).join(': ')})`)
  process.exit(1)
}
await client.query('DROP DATABASE IF EXISTS kitchenapp_e2e WITH (FORCE)') // even if something is still connected
await client.query('CREATE DATABASE kitchenapp_e2e')
await client.end()
