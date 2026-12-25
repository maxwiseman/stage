#!/bin/sh
# Build all the decks against the same engine before checking their motion.
set -eu
cd "$(dirname "$0")/.."
for name in inertia circular kinematics calculus calculus_forge lensing respiration; do
    ./stage export "decks/$name" --web
done
node tools/check-web.mjs
node tools/check-physics.mjs
