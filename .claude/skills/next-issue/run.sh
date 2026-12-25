#!/bin/sh
# Run /next-issue headless. Exit 0: issue pushed and closed. Exit 2: anything else.
# Extra arguments go to claude, e.g. run.sh --permission-mode auto
cd "$(dirname "$0")/../../.." || exit 2
out=$(claude -p "/next-issue" "$@") || { printf '%s\n' "$out"; exit 2; }
printf '%s\n' "$out"
[ "$(printf '%s\n' "$out" | tail -n 1)" = "next-issue exit: 0" ] || exit 2
