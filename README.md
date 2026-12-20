# Kitchen Remodel

Helps an Owner-Builder plan and run their own kitchen remodel, from a floor plan of the existing kitchen through to finished work. The words used throughout are defined in [GLOSSARY.md](GLOSSARY.md).

Projects are stored on the server, in Postgres, so the app needs a connection to load and save them. See [docs/adr/0005-postgres-storage.md](docs/adr/0005-postgres-storage.md).

## Development

Requires Node.js and a Postgres to talk to, found through the standard `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` and `PGDATABASE` variables. The docker-compose Postgres listens on host port 5433, so it can run beside another on 5432:

```sh
docker compose up -d   # Postgres, from docker-compose.yml
export PGHOST=localhost PGPORT=5433 PGUSER=postgres PGPASSWORD=postgres PGDATABASE=kitchenapp

npm install
npm run dev        # app and Projects API at http://localhost:5173/
npm test           # unit tests (Vitest)
npm run e2e        # browser tests (Playwright), against the dev server and Postgres
npm run typecheck
npm run lint
```

The app is React and TypeScript, built with Vite. Domain logic lives in `src/domain/` as pure functions with tests alongside; the screens are in `src/`. The Projects API (`server/api.ts`) runs inside Vite's dev server and creates its one table on first use.
