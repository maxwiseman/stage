# Comparing native and WebAssembly decks

The browser and desktop players run the same Blood source. This check runs the WebAssembly Avian engine once per committed Inertia frame and feeds identical poses to both decks. It compares their commands and text. Run the [browser module test](../../README.md#run-a-deck-in-a-browser) separately for Avian physics and hot reload.

Run `./tools/portability/check.sh` from the repository root on an Apple silicon Mac with Blood 0.0.19, the pinned packages, Clang, Node and the [web build tools](../../README.md#run-a-deck-in-a-browser) installed. The script builds both decks in a new temporary workspace and prints its path. Node is only used for this check.

The [probe](probe.mjs) drives all eight Inertia slides, including a brake, a prediction, split-view scrubbing, the mass slider, a push and steering. It passes the inputs and outputs to [the native comparison](compare.c), which checks command headers, numeric arguments and text. Both runs use the SDK's estimated font metrics. Lensing gets a separate nine-slide WebAssembly smoke test.

The check stops at the [drawing command interface](../../host/native/stage.h). It cannot verify actual pixels, native controls or GPU timing. Inspect the same slides with `./stage web decks/inertia` and `./stage web decks/lensing` for the browser rendering check.
