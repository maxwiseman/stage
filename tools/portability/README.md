# Comparing native and WebAssembly decks

The browser and desktop players run the same Blood source. This check runs all eight example decks through the native and WebAssembly builds. It compares the physics snapshots byte for byte and verifies every command, numeric argument and text string. Run [the physics tests](../check-physics.sh) separately for physical outcomes and hot reload.

Run `./tools/portability/check.sh` from the repository root on an Apple silicon Mac or x86-64 Linux with Blood 0.0.22, the pinned packages, Clang (or set `CC`), Node and the [web build tools](../../README.md#run-a-deck-in-a-browser) installed. The script builds the decks in a new temporary workspace and prints its path. No graphics device or Coast asset pack is needed.

The [probe](probe.mjs) visits every slide and sends its inputs and outputs to [the native comparison](compare.c). Both runs use the SDK's estimated font metrics. The probe exercises Inertia’s split-view replay, Circular’s car and partial orbits, Kinematics’ draggable car and projectiles, and the plots in both Calculus decks. It also pours Respiration’s beads, picks a time of day, changes a light ray’s path in Lensing and switches between Coast’s three cameras.

The check stops at the [drawing command interface](../../host/native/stage.h). It cannot verify actual pixels, native controls or GPU timing. Inspect the same slides with `./stage web decks/inertia` and `./stage web decks/lensing` for the browser rendering check.
