#!/bin/sh
# Exercise all eight Inertia scenes and retain the frames for visual review.
set -eu
cd "$(dirname "$0")/.."
python3 tools/gpu/bindings.py
mkdir -p .stage
out=$(mktemp -d .stage/gpu-inertia.XXXXXX)
printf 'Saving WebGPU frames in %s\n' "$out"
steps="wait 1, snap $out/hook.png"
steps="$steps, tap right, wait 2, snap $out/stop.png, use brake, wait 1, snap $out/braking.png, wait 3, snap $out/landing.png"
steps="$steps, tap right, wait 2, snap $out/guess.png, use left, wait 5.6, snap $out/turn.png, wait 1.3, snap $out/flight.png"
steps="$steps, tap right, wait 3, use time 1.95, wait 0.06, snap $out/above.png, use sides 1, wait 0.2, use time 1.95, wait 0.06, snap $out/sides.png"
steps="$steps, tap right, wait 2, use heavy 8, snap $out/push.png, use push, wait 0.8, snap $out/pushing.png"
steps="$steps, go space, wait 3, snap $out/space.png"
steps="$steps, go game, wait 3, hold d, wait 0.3, free d, snap $out/game.png, go belt, wait 2.2"

if ! ./stage shot decks/inertia "$out/belt.png" "$steps" >"$out/run.log" 2>&1; then
    cat "$out/run.log" >&2
    exit 1
fi
cat "$out/run.log"
# Stage can save the previous frame and exit successfully if a slide traps.
if grep -Eq 'slide trapped|scene render failed|GPU error|missing model' "$out/run.log" ||
   ! grep -q '^stage: WebGPU rendered ' "$out/run.log" ||
   ! grep -q 'slide 8 of 8' "$out/run.log"; then
    echo "The WebGPU run did not complete the deck cleanly." >&2
    exit 1
fi
for frame in hook stop braking landing guess turn flight above sides push pushing space game belt; do
    test -s "$out/$frame.png" || { echo "Missing frame $frame" >&2; exit 1; }
done
python3 tools/renderer/check.py "$out"

# One full view and four inset cameras. A four-view cap drops the last card.
./stage shot decks/circular "$out/pulls.png" "go pulls, wait 2.4" >"$out/pulls.log" 2>&1
cat "$out/pulls.log"
if grep -Eq 'slide trapped|scene render failed|GPU error|missing model' "$out/pulls.log" ||
   ! grep -Fq 'What does the pulling?' "$out/pulls.log"; then
    echo "Check Circular's five views in $out/pulls.png" >&2
    exit 1
fi
