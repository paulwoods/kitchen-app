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

## Help page

- A change to what the Owner-Builder can see or do (a screen, button, field, message or shortcut) updates the Help page (`src/HelpSections.tsx`, `src/HelpPlans.tsx`, `src/HelpLists.tsx`) in the same commit. Try each instruction in the running app before writing it.

## Design Process

### Design Q&A (grill-me) conventions
- Ask one question at a time and ground each question in the actual code.
- Phrase questions so a plain yes/no answer can't be misread. Avoid negated questions like 'no modifier key?'
- Default rule: printed and downloaded output (PDF, PNG, print) follows the on-screen settings (font size, legend, label toggles) unless I say otherwise.
- Record settled terminology in the glossary file.
- If a session may end mid-design, write the decisions so far into the issue or a notes file.
