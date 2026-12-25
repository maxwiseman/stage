#!/bin/sh
# Builds a deck into a library the app can load, without touching the deck's own folder.
#   build-deck.sh ROOT DECK WORK OUT [PROPOSAL]
# PROPOSAL holds `files/` (what an agent wants changed) and `base/` (the deck as the agent saw it).
# Its changes are merged into the deck as it is now, so two suggestions can both add a slide.
set -eu
root=$1 deck=$2 work=$3 out=$4 proposal=${5:-}
mkdir -p "$work"
rsync -a --delete --exclude .blood "$root/sdk/" "$work/sdk/"
rsync -a --delete --exclude .blood --exclude proposals "$deck/" "$work/deck/"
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
cd "$work"
# Always from nothing. Blood 0.0.19 reuses an earlier build when all that changed is the order of similar calls, so
# moving a slide in the running order would do nothing. A whole build takes about a second.
rm -rf .blood objs && mkdir objs
BLOOD_OBJ_CACHE="$work/objs" blood --no-color build "$name" --emit cdylib --emit-header deck.h -o "$out"
# How the running state is laid out, which decides whether another build can go on from it.
sed -n '/^typedef struct/,/^}/p' deck.h > "$out.layout"
