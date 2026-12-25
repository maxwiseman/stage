#!/bin/bash
# Local macOS comparison. Only writes into a fresh scratch directory.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/stage-portability.XXXXXXXX")
echo "Scratch workspace $work"
# Feed the same Avian motion snapshots to both compiled decks.
python3 -B -c 'import sys; sys.path.insert(0, sys.argv[1]+"/tools"); import web; web.engine()' "$root"
cd "$work"
cp -R "$root/sdk" "$root/decks/inertia" "$root/decks/lensing" "$root/package.lock" .
printf 'Workspace { members: ["sdk", "inertia", "lensing"], toolchain: "0.0.22" }\n' > workspace.blood
for deck in inertia lensing; do
    BLOOD_OBJ_CACHE="$work/obj-$deck" blood --no-color build "$deck" --emit cdylib --target wasm32-unknown-unknown -o "$deck.wasm"
done
BLOOD_OBJ_CACHE="$work/obj-native" blood --db "$work/db-native" --no-color build inertia --emit cdylib --emit-header inertia-native.h -o "$work/inertia-native.dylib"
clang -Wall -O2 -I. "$here/compare.c" ./inertia-native.dylib -Wl,-rpath,@loader_path -o compare
node "$here/probe.mjs" inertia.wasm --trace | ./compare
node "$here/probe.mjs" lensing.wasm --lensing
