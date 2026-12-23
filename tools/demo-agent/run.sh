#!/bin/sh
# Presents a scratch copy of the inertia deck with a pretend agent listening, so accepted slides never reach the
# real deck. Options are passed on to `stage present`.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
copy="$root/.stage/demo/inertia-demo"
mkdir -p "$copy"
rsync -a --delete --exclude .blood "$root/decks/inertia/" "$copy/"
rm -f "$root/.stage/inertia-demo/agent.sock"
python3 "$here/agent.py" "$root/.stage/inertia-demo/agent.sock" >"$root/.stage/demo/agent.log" 2>&1 &
trap 'kill $! 2>/dev/null' EXIT
"$root/stage" present "$copy" "$@"
