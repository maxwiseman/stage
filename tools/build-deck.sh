#!/bin/sh
# Builds a deck into a library the app can load, without touching the deck's own folder.
#   build-deck.sh ROOT DECK WORK OUT [PROPOSAL]
# PROPOSAL holds `files/` (what an agent wants changed) and `base/` (the deck as the agent saw it).
# Its changes are merged into the deck as it is now, so two suggestions can both add a slide.
set -eu
root=$1 deck=$2 work=$3 out=$4 proposal=${5:-}
mkdir -p "$work"
rsync -a --delete --exclude .blood --exclude .git --exclude node_modules "$root/sdk/" "$work/sdk/"
rsync -a --delete --exclude .blood --exclude .git --exclude node_modules --exclude proposals --exclude /gpu "$deck/" "$work/deck/"
cp "$root/package.lock" "$work/package.lock"
printf 'Workspace { members: ["sdk", "deck"], toolchain: "0.0.22" }\n' > "$work/workspace.blood"
if [ -n "$proposal" ]; then
    (cd "$proposal/files" && find . -type f) | while IFS= read -r f; do
        mkdir -p "$(dirname "$work/deck/$f")"
        if [ -f "$work/deck/$f" ] && [ -f "$proposal/base/$f" ]; then
            git merge-file --union -q "$work/deck/$f" "$proposal/base/$f" "$proposal/files/$f"
        else
            cp "$proposal/files/$f" "$work/deck/$f"
        fi
    done
fi
name=$(sed -n 's/^ *name: *"\([^"]*\)".*/\1/p' "$deck/package.blood" | head -1)
python3 "$root/tools/gpu/models.py" "$work/deck" "$root/.stage/models" "$out.models"
cd "$work"
# Rebuild even when an edit only reorders similar slide calls.
rm -rf .blood objs && mkdir objs
BLOOD_OBJ_CACHE="$work/objs" blood --no-color build "$name" --emit cdylib --emit-header deck.h -o "$out"
# How the running state is laid out, which decides whether another build can go on from it.
sed -n '/^typedef struct/,/^}/p' deck.h > "$out.layout"
if [ -n "$proposal" ]; then
    # Run the exact merged library in this background job before the presenter can load it.
    python3 "$root/tools/rehearsal" validate --built "$out" "$work/deck.h" \
        --checks "$proposal/checks.json" -- "$deck" "$(cat "$proposal/slide")" || {
        status=$?
        if [ "$status" -eq 142 ]; then echo "stage: slide validation timed out" >&2; fi
        exit "$status"
    }
fi
