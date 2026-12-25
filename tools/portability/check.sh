#!/bin/bash
# Local macOS comparison. Deck builds use a fresh scratch directory.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/stage-portability.XXXXXXXX")
echo "Scratch workspace $work"
# Run both engines on the same inputs and verify the motion snapshots.
python3 "$root/tools/gpu/build.py" web
python3 "$root/tools/gpu/build.py" engine
cd "$work"
cp -R "$root/sdk" "$root/decks/inertia" "$root/decks/circular" "$root/decks/lensing" "$root/package.lock" .
printf 'Workspace { members: ["sdk", "inertia", "circular", "lensing"], toolchain: "0.0.22" }\n' > workspace.blood
for deck in inertia circular lensing; do
    BLOOD_OBJ_CACHE="$work/obj-$deck" blood --no-color build "$deck" --emit cdylib --target wasm32-unknown-unknown -o "$deck.wasm"
done
for deck in inertia circular; do
    BLOOD_OBJ_CACHE="$work/obj-native-$deck" blood --db "$work/db-$deck" --no-color build "$deck" --emit cdylib --emit-header deck-native.h -o "$work/$deck-native.dylib"
    clang -Wall -O2 -I. -I"$root/.stage/gpu" "-DDeckState=${deck}_State" "$here/compare.c" "$root/.stage/gpu/engine.dylib" -Wl,-rpath,"$root/.stage/gpu" "./$deck-native.dylib" -Wl,-rpath,@loader_path -o compare
    node "$here/probe.mjs" "$deck.wasm" --trace | ./compare
done
node "$here/probe.mjs" lensing.wasm --lensing
