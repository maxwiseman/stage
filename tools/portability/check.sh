#!/bin/bash
# Local comparison. Deck builds use a fresh scratch directory.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/stage-portability.XXXXXXXX")
work=$(cd "$work" && pwd)
echo "Scratch workspace $work"
# Run both engines on the same inputs and verify the motion snapshots.
python3 "$root/tools/bindings.py"
python3 "$root/tools/gpu/build.py" web
python3 "$root/tools/gpu/build.py" engine
cd "$work"
decks=(inertia circular kinematics calculus calculus_forge respiration lensing coast)
cp -R "$root/sdk" "$root/package.lock" .
# Compare command streams. GPU assets, including Coast's pack, stay in place.
{
    printf 'Workspace { members: ["sdk"'
    for deck in "${decks[@]}"; do
        mkdir "$deck"
        cp -R "$root/decks/$deck/"*.blood "$root/decks/$deck/slides" "$deck/"
        printf ', "%s"' "$deck"
    done
    printf '], toolchain: "0.0.22" }\n'
} > workspace.blood
if [[ $(uname -s) == Darwin ]]; then
    ext=dylib
    libs=(-Wl,-rpath,"$root/.stage/gpu" -Wl,-rpath,@loader_path)
else
    ext=so
    libs=(-lm)
fi
for deck in "${decks[@]}"; do
    BLOOD_OBJ_CACHE="$work/obj-$deck" blood --no-color build "$deck" --emit cdylib --target wasm32-unknown-unknown -o "$deck.wasm"
    BLOOD_OBJ_CACHE="$work/obj-native-$deck" blood --db "$work/db-$deck" --no-color build "$deck" --emit cdylib --emit-header deck-native.h -o "$work/$deck-native.$ext"
    "${CC:-clang}" -Wall -O2 -I. -I"$root/.stage/gpu" "-DDeckState=${deck}_State" "$here/compare.c" "$root/.stage/gpu/engine.$ext" "$work/$deck-native.$ext" "${libs[@]}" -o compare
    node "$here/probe.mjs" "$deck.wasm" --trace | ./compare
done
# A failed comparison leaves its scratch builds available for inspection.
cd "$root"
rm -rf -- "$work"
