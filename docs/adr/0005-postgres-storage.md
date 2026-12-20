# Projects stored in Postgres behind a small Node server

Supersedes [0002](0002-local-first-browser-storage.md). Projects now live only in Postgres, following room-layout's ADR-0002: the shared `postgres` container on the droplet, its own `kitchenapp` database, one row per Project holding its Project document as `jsonb` with a version number, so a save started from an older version is refused (409) rather than silently overwriting work from another device. A small Node/TypeScript server in this repo serves both the app and the API, checking every Project with the same validator the browser's Import uses. Access is a single Caddy `basic_auth` login, since there is one Owner-Builder.

## Consequences

- The app needs a connection to load and save; a failed save keeps the edit on screen and retries, but nothing is kept on the device. Printing still covers the job site.
- No offline cache or sync: that would be the largest and riskiest part of the change, for one user.
- Projects saved in IndexedDB before this are moved by hand: Export each from the old app, Import into the new one. No migration code ships.
- e2e runs against a real Postgres (docker compose locally, a service container in CI), each test seeding its own Project id through the API.
- JSON Export/Import stays for hand backups; `pg_dumpall` backs up the server.
