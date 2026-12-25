---
name: all-issues
description: Run next-issue in a loop, one fresh subagent per issue, until a run doesn't exit 0.
disable-model-invocation: true
---

Run `next-issue` over and over, each time in a fresh subagent, until a run ends with anything other than `next-issue exit: 0`. Runs share the `develop` branch, so each one starts only after the one before has finished.

The log is `.claude/all-issues.log` at the repo root. Git ignores it through `*.log`; keep that name, because `next-issue` won't start while `git status` shows a file.

## 1. Open the log

Append a heading with the current date and time: `## all-issues 2026-12-25 14:30`. Earlier calls stay in the file.

## 2. Run one issue

Note the start time, then start one new `general-purpose` subagent with this prompt:

> Read `.claude/skills/next-issue/SKILL.md` in this repo and follow it for one issue. You are the session it refers to: run its commands yourself. Your final message goes back in full to the user, so make it the complete report the skill asks for, ending with its `next-issue exit:` line.

Wait until the subagent finishes. If it ends its turn while its own background work is still running, it hasn't finished: wait for its final report.

## 3. Show and store the result

As soon as the run finishes, before anything else:

1. Fill in the row:

   | Run | Issue | Exit | Commits | Duration | Summary |
   |---|---|---|---|---|---|

   - **Run**: counts from 1 in each `all-issues` call.
   - **Issue**: number and title, or `none`.
   - **Exit**: the number on the report's last line, or `?` if the last line isn't a `next-issue exit:` line.
   - **Commits**: short hashes, or `none`.
   - **Duration**: from the start time to now.
   - **Summary**: one line. What changed on exit 0; otherwise why the run stopped, or the last thing known about it.

2. Append `### Run <n>`, the row on a line starting `Row: `, and the subagent's full report, word for word, to the log.
3. Show the user the row and the full report.

## 4. Continue or stop

- **Exit 0**: go back to step 2.
- **Any other number**: go to step 5.
- **Exit `?`**: show the user `git status`, `git log --oneline origin/develop..develop`, and the open issues assigned to them (`gh issue list --assignee @me`). Leave all of it as it is, with no retry or cleanup, then go to step 5.

## 5. Show all the runs

Read the `Row: ` lines under this call's heading in the log and show them as one table with the header from step 3. Below it, say why the loop stopped.
