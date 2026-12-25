---
name: next-issue
description: Implement the lowest-numbered ready-for-agent issue, push develop, and close the issue.
disable-model-invocation: false
---

Take one `ready-for-agent` issue from GitHub to pushed and closed, then stop. Leave any other issues for the next run.

Run every command yourself, in this session, so the user can see each one and its result. Don't hand the run to a script or a separate `claude` process.

If steps 1-3 can't be completed, report why and stop: nothing has been claimed or changed. From step 4 on, a problem you can't resolve goes to **Blocked**.

## 1. Check the starting state

- The current branch is `develop`.
- `git status --porcelain` prints nothing.
- `git pull --ff-only` succeeds.
- `git log --oneline origin/develop..develop` prints nothing. If it lists commits, show them: the push in step 6 would send them too.

Leave any mess as you found it for the user to sort out; stashing, resetting and switching branches are their call.

## 2. Find the implement instructions

`/implement` can't be called through the Skill tool, so locate its file:

```sh
ls ~/.claude/plugins/cache/*/mattpocock-skills/*/skills/*/implement/SKILL.md | sort -V | tail -1
```

Read the file it prints. If it prints nothing, stop.

## 3. Pick the issue

```sh
gh api --paginate 'repos/{owner}/{repo}/issues?state=open&labels=ready-for-agent&per_page=100' \
  --jq '.[] | select(.pull_request | not) | {number, title, assignees: [.assignees[].login], blocked_by: .issue_dependencies_summary.blocked_by, body}'
```

Go up from the lowest number and take the first issue that is free. An issue is free when all of these hold:

- it has no assignee;
- `blocked_by` is 0 (GitHub counts open blockers only);
- every issue named in the body's `Blocked by` section or line is closed. Check each with `gh issue view <n> --json state`.

Name each issue you skipped and why. If none is free, stop.

## 4. Claim and implement

1. `gh issue edit <n> --add-assignee @me`
2. Read the issue with its comments, and state its number and title.
3. Follow the implement instructions from step 2 for this issue, with `origin/develop` as the fixed point for the code review. Put `(#<n>)` in the commit subject; step 6 does the closing, so leave out closing keywords such as `Closes #<n>`.

## 5. Pass the gate

Fix every real problem the review found and commit the fixes. Say which findings you set aside and why.

Then, on the final commit, all of these pass:

```sh
npm run typecheck
npm test
npm run e2e
```

`npm run e2e` needs Postgres and the `PG*` variables: see "Running locally" in `CLAUDE.md`. A changed screenshot baseline is updated only when the issue calls for that visual change.

The gate is passed when all three commands exit 0 with no changes made since, and `git status --porcelain` prints nothing.

## 6. Push and close

1. `git push origin develop`, as a plain push. If GitHub rejects it, go to **Blocked**; merging or rebasing is the user's call.
2. `gh issue close <n> --comment "<summary>"`, with what changed and the commit hashes.
3. Report the issue, the commits, the test results and any review findings you set aside.

## Blocked

1. Keep the work local and unpushed. Leave the issue open and assigned, so the next run skips it.
2. `gh issue comment <n> --body "<what blocked it>"`, noting that the work so far is local only.
3. Show the user the failing output and where the work stands: commits, uncommitted files. Tell them that `/next-issue` won't start again until `develop` is clean and has no unpushed commits, and that unassigning the issue makes it available again.

If the push succeeded and only the close failed, the work is not blocked: report that the issue still needs closing.

## Exit status

However the run ends, make the last line of the final message exactly one of these, as plain text with nothing after it.

- `next-issue exit: 0`: the issue is pushed and closed.
- `next-issue exit: 2`: everything else, including no free issue, a stop in steps 1-3, **Blocked**, and a push whose close failed.
