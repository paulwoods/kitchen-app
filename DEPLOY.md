# Deploying kitchen-app

kitchen-app runs on the DigitalOcean droplet as one service in the shared Docker Compose stack in `~/caddy`, alongside the other apps. That folder is a git repo (`~/Projects/caddy` locally); setting up the droplet itself — Docker, the firewall, cloning that repo, the base `postgres` and `caddy` services — is covered there, and this guide assumes it is already running.

The pieces kitchen-app adds, all in `~/caddy`:

| What | Where |
|---|---|
| Postgres role and database `kitchenapp` | `postgres.env`, created by `init-app-db.sh` |
| The app's connection settings | `kitchen-app.env` |
| HTTPS and the login | the `kitchen-app.mrpaulwoods.com` block in `Caddyfile`, hash in `caddy.env` |
| The container | the `kitchen-app` service in `docker-compose.yml` |
| The deploy script CI runs | `deploy-kitchen-app.sh` (a copy of the one in this repo) |

Real `*.env` files live only on the droplet; the repo holds `*.env.example` files.

## 1. DNS

Add an A record for `kitchen-app.mrpaulwoods.com` pointing at the droplet's IP. Caddy fetches the certificate on its own once the name resolves and the site block exists.

## 2. Environment variables

### `kitchen-app.env`

```sh
PGHOST=postgres        # the compose service name
PGUSER=kitchenapp
PGPASSWORD=<strong password>
PGDATABASE=kitchenapp
```

The server reads the standard `PG*` variables (node-postgres). `PGPORT` defaults to 5432 and `PORT` (the app's listen port) to 8080; neither needs setting.

### `postgres.env`

Besides `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB`, it holds each app's role. For kitchen-app:

```sh
KITCHENAPP_DB_USERNAME=kitchenapp    # optional, this is the default; also the database name
KITCHENAPP_DB_PASSWORD=<the same password as PGPASSWORD above>
```

`init-app-db.sh` needs every app's `*_DB_PASSWORD` set, not just kitchen-app's; see `postgres.env.example`.

### `caddy.env`

```sh
KITCHEN_APP_PASSWORD_HASH='$2a$14$...'
```

Make the hash with `docker run --rm -it caddy:2-alpine caddy hash-password`. Keep the single quotes: Compose would otherwise expand the `$` signs in the bcrypt hash.

## 3. Postgres

The `postgres` service mounts `init-app-db.sh` into `/docker-entrypoint-initdb.d`. It creates each app's role (with LOGIN and its password) and a database of the same name owned by it, and is safe to rerun: an existing role just has its password reset.

**Existing volume (the usual case).** The entrypoint only runs init scripts on an empty volume, so run it by hand after adding the `KITCHENAPP_DB_*` lines:

```sh
cd ~/caddy
docker compose up -d postgres      # recreates the container so it sees the new postgres.env
docker compose exec postgres bash /docker-entrypoint-initdb.d/init-app-db.sh
```

**Fresh volume.** Nothing to do: `docker compose up -d postgres` runs the script on first start.

The app creates its two tables (`projects` and `attachments`) itself on first use, so there are no migrations to run.

## 4. Caddyfile

```caddy
kitchen-app.mrpaulwoods.com {
	encode zstd gzip

	# One login; the bcrypt hash lives in caddy.env.
	basic_auth {
		kitchenapp {$KITCHEN_APP_PASSWORD_HASH}
	}

	# Cache-Control comes from the app's Node server: hashed /assets/ are
	# immutable, everything else is no-cache.
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		X-Content-Type-Options "nosniff"
		Referrer-Policy "strict-origin-when-cross-origin"
		X-Robots-Tag "noindex, nofollow"
	}

	reverse_proxy kitchen-app:8080
}
```

Caddy terminates TLS and talks plain HTTP to the container over the compose network; the app's port is never published. The login is user `kitchenapp` with the password you hashed. After editing, reload Caddy:

```sh
docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile
```

## 5. docker-compose.yml

The three services kitchen-app touches (the file also defines the shared `x-logging` anchor and the other apps):

```yaml
services:
  postgres:
    image: postgres:18
    env_file:
      - postgres.env
    volumes:
      - ./postgres-data:/var/lib/postgresql
      - ./init-app-db.sh:/docker-entrypoint-initdb.d/init-app-db.sh:ro
    restart: unless-stopped
    logging: *default-logging
    healthcheck:
      test: [ "CMD-SHELL", "pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB" ]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 10s

  caddy:
    image: caddy:2-alpine
    ports:
      - "80:80"
      - "443:443"
    env_file:
      - caddy.env
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - ./caddy_data:/data
      - ./caddy_config:/config
    restart: unless-stopped
    logging: *default-logging

  kitchen-app:
    image: paulwoods/kitchen-app:0.1.2
    container_name: kitchen-app
    env_file:
      - kitchen-app.env
    restart: unless-stopped
    logging: *default-logging
    deploy:
      resources:
        limits:
          memory: 128m
```

- `image` — the tag is what `deploy-kitchen-app.sh` rewrites on every release. Its `sed` matches the exact four-space indent of `    image: paulwoods/kitchen-app:`, so keep it.
- `container_name` — the Caddyfile reaches it as `kitchen-app`.
- No `ports` — only Caddy reaches it.
- `postgres` has no published port either; the app reaches it as `postgres:5432` on the compose network.

## 6. Continuous deployment (one-time setup)

Releasing is pushing a new `package.json` version to `develop` (see the README). Once the unit and browser tests pass, `.github/workflows/ci.yml` builds and pushes `paulwoods/kitchen-app:<version>` and SSHes to the droplet with a key that can only run the deploy script.

**On the droplet**, install the script beside the compose file (the user needs to be in the `docker` group):

```sh
cp deploy-kitchen-app.sh ~/caddy/      # from this repo; the caddy repo keeps a copy
chmod +x ~/caddy/deploy-kitchen-app.sh
```

**Make a key** (anywhere, no passphrase):

```sh
ssh-keygen -t ed25519 -N '' -C kitchen-app-deploy -f kitchen-app-deploy
```

**Lock it to the script** by adding the public key to the droplet user's `~/.ssh/authorized_keys` with a forced command:

```
restrict,command="/home/<user>/caddy/deploy-kitchen-app.sh" ssh-ed25519 AAAA... kitchen-app-deploy
```

Whatever command the client sends arrives in `SSH_ORIGINAL_COMMAND`; the script accepts only a `major.minor.patch` version and refuses anything else.

**Add the repo secrets** (GitHub → Settings → Secrets and variables → Actions):

| Secret | Value |
|---|---|
| `DOCKERHUB_USERNAME` | Docker Hub user |
| `DOCKERHUB_TOKEN` | Docker Hub access token, read/write |
| `DEPLOY_SSH_KEY` | contents of the private key `kitchen-app-deploy` |
| `DEPLOY_TARGET` | `<user>@<droplet IP or hostname>` |
| `DEPLOY_KNOWN_HOSTS` | output of `ssh-keyscan -t ed25519 <droplet>` — pins the host key so a deploy can't go elsewhere |

Then delete the local copy of the private key.

## 7. Operations

All from `~/caddy` on the droplet.

- **First deploy / any version by hand:** `./deploy-kitchen-app.sh 0.1.2` — sets the tag, pulls, recreates the container, commits the tag change locally, and waits up to 30 s for `/api/projects` to answer.
- **Roll back:** the same, with the previous version. There is no automatic rollback; a failed health check leaves the new container running and exits 1.
- **Logs:** `docker compose logs -f kitchen-app`
- **Backups:** `backup.sh` dumps every database with `pg_dumpall` into `pg-backups/`, keeping the latest 30. Run it nightly from cron: `0 1 * * * $HOME/caddy/backup.sh >> $HOME/caddy/backup.log 2>&1`
- **Restore** (onto an empty Postgres volume): `gunzip -c pg-backups/<timestamp>.sql.gz | docker compose exec -T postgres psql -U postgres -d postgres`
