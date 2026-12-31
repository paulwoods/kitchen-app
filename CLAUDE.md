## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Git facts

- Before making claims about branch names, run `git branch -a` and `git remote show origin`. Don't assume a 'main' branch exists.
- Close issues by name in commit messages, or close them with `gh issue close` and a summary comment.

## Running locally

Start (the `PG*` variables are not set in the shell, and without them the API can't reach the database):

```sh
docker compose -f ../room-layout/docker-compose.yml up -d postgres   # Postgres, shared with room-layout
PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres PGDATABASE=kitchenapp npm run dev   # http://localhost:5173/
```

Check it with `curl -s -o /dev/null -w '%{http_code}\n' http://localhost:5173/api/projects`: 200 means the app and the database are both up. If the `kitchenapp` database is missing, create it as described in `README.md`.

Stop:

- Dev server: Ctrl+C, or stop the background task if Claude started it.
- Postgres: `docker compose -f ../room-layout/docker-compose.yml stop postgres`. Room-layout uses it too, so leave it running unless asked. Use `stop`, not `down -v`, which deletes the data.

## Before pushing

- The pre-push hook (`.githooks/pre-push`, turned on by `npm install`) runs `npm run typecheck` and `npm test`, not the browser tests: run `npm run e2e` yourself after a feature, with Postgres up. Never push with `--no-verify`, and never push while any of them fails.
- When a change alters what a screenshot shows, update the baselines across the whole suite (`npm run e2e -- --update-snapshots=changed`), not only the tests you ran, and look at every image it rewrote, at both widths and in both colour schemes.

## Help page

- A change to what the Owner-Builder can see or do (a screen, button, field, message or shortcut) updates the Help page (`src/HelpSections.tsx`, `src/HelpPlans.tsx`, `src/HelpLists.tsx`) in the same commit. Try each instruction in the running app before writing it.

## Design Process

### Design Q&A (grill-me) conventions
- Ask one question at a time and ground each question in the actual code.
- Phrase questions so a plain yes/no answer can't be misread. Avoid negated questions like 'no modifier key?'
- Default rule: printed and downloaded output (PDF, PNG, print) follows the on-screen settings (font size, legend, label toggles) unless I say otherwise.
- Record settled terminology in the glossary file.
- If a session may end mid-design, write the decisions so far into the issue or a notes file.
- When done grilling, default to writing the design up as GitHub issues. Don't build it, or offer to, unless I ask.
