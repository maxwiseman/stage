# Comparing native and WebAssembly decks

All production players run WebAssembly decks. This check also compiles eight reference decks to native code for comparison. It checks the generated bindings and the frame plan for every call, including measurement retries and physics ranges. It compares physics snapshots byte for byte, verifies every command, numeric argument and text string, and compares all defined fields in the native and WebAssembly [2D plans](../../engine/canvas.blood) for committed frames. Run [the physics tests](../check-physics.sh) separately for physical outcomes and hot reload.

Run `./tools/portability/check.sh` from the repository root on an Apple silicon Mac or x86-64 Linux with Blood 0.0.22, the pinned packages, Clang (or set `CC`), Node and the [web build tools](../../README.md#run-a-deck-in-a-browser) installed. The script prints its temporary workspace path and removes that directory on success. If a comparison fails, inspect the binaries there. No graphics device or Coast asset pack is needed.

The [probe](probe.mjs) visits every slide and sends its inputs and outputs to [the native comparison](compare.c). Both runs use the SDK's estimated font metrics. The probe exercises Inertia’s split-view replay, Circular’s car and partial orbits, Kinematics’ draggable car and projectiles, and the plots in both Calculus decks. It also pours Respiration’s beads, picks a time of day, changes a light ray’s path in Lensing and switches between Coast’s three cameras.

The comparison ends before the platform draws the planned frame. It cannot verify actual pixels, native controls or GPU timing. Inspect the same slides with `./stage web decks/inertia` and `./stage web decks/lensing` for the browser rendering check.

## Timing the deck and solver

Run `python3 tools/portability/benchmark.py`, optionally with `--stage PATH` for a particular executable. Use the same machine, deck sources and power settings for comparisons. Each session warms up for 240 ticks and reports the median of five 240-tick batches. Both Inertia decks run the two-camera `above` view. Respiration Real and Calculus Forge use their opening slides. This measures headless execution with the native solver and includes one command round trip per batch. Use the [frame pacing check](../../README.md#check-the-player) in the live player to measure rendering and display timing.
