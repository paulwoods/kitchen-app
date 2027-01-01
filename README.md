# Kitchen Remodel

Helps an Owner-Builder plan and run their own kitchen remodel, from a floor plan of the existing kitchen through to finished work. The words used throughout are defined in [GLOSSARY.md](GLOSSARY.md).

Projects are stored on the server, in Postgres, so the app needs a connection to load and save them. See [docs/adr/0005-postgres-storage.md](docs/adr/0005-postgres-storage.md).

## Development

Requires Node.js and a Postgres to talk to, found through the standard `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` and `PGDATABASE` variables. In development it shares room-layout's docker-compose Postgres (in `../room-layout`), with its own `kitchenapp` database, as on the droplet:

```sh
(cd ../room-layout && docker compose up -d)   # the shared Postgres, on 5432
docker compose -f ../room-layout/docker-compose.yml exec postgres createdb -U postgres kitchenapp   # once
export PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres PGDATABASE=kitchenapp

npm install
npm run dev        # app and Projects API at http://localhost:5173/
npm test           # unit tests (Vitest)
npm run e2e        # browser tests (Playwright), against a build of their own and Postgres
npm run typecheck
npm run lint
npm run build      # production build: the app into dist/, the server into dist-server/
npm start          # serve both, on $PORT (default 8080)
```

`npm install` also turns on the repo's pre-push hook (`.githooks/pre-push`): every `git push` first runs the typecheck and the unit tests, and stops the push if any fail. It leaves out the browser tests, so run `npm run e2e` yourself, with Postgres up. They use a database of their own, `kitchenapp_e2e`, dropped and created again at the start of each run, and never touch `kitchenapp`. CI runs them all, and its screenshots are the ones that count: a desktop draws about 1% differently, so a screenshot can pass here and still fail there.

The app is React and TypeScript, built with Vite. Domain logic lives in `src/domain/` as pure functions with tests alongside; the screens are in `src/`. The Projects API (`server/api.ts`) runs inside Vite's dev server and creates its two tables, for Projects and their Attachments, on first use. In production `server/index.ts` serves the built app and the same API.

## Docker

The `Dockerfile` builds the app and the server and runs them with Node on port 8080, connecting to Postgres from the `PG*` variables:

```sh
docker build -t paulwoods/kitchen-app:<version> .
docker run -p 8080:8080 -e PGHOST=... -e PGPORT=... -e PGUSER=... -e PGPASSWORD=... -e PGDATABASE=... paulwoods/kitchen-app:<version>
```

## Releasing

Releasing is pushing a new version (ADR-0005). A push to `develop` whose `package.json` version is not yet on Docker Hub builds and pushes `paulwoods/kitchen-app:<version>` and deploys it to the droplet, once the unit and browser tests pass (`.github/workflows/ci.yml`); any other push only runs the tests. So to release, bump the version (`npm version patch --no-git-tag-version`), commit and push.

The deploy runs over SSH with a key whose `authorized_keys` entry forces `~/caddy/deploy-kitchen-app.sh`, a copy of [deploy-kitchen-app.sh](deploy-kitchen-app.sh). It sets the image tag in the droplet's `docker-compose.yml`, recreates the container, commits the tag change there, and checks the new container answers `/api/projects` within 30 seconds. The repo secrets it needs are listed at the top of the workflow. Setting up the droplet side (env vars, Postgres, Caddy, compose, the deploy key) is in [DEPLOY.md](DEPLOY.md).
