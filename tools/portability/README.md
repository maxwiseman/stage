# Comparing native and WebAssembly decks

The browser and desktop players run the same Blood source. This check runs the native and WebAssembly physics engines independently for each committed Inertia and Circular frame. It compares poses, commands and text byte for byte. Run the [browser module test](../../README.md#run-a-deck-in-a-browser) separately for motion and hot reload.

Run `./tools/portability/check.sh` from the repository root on an Apple silicon Mac with Blood 0.0.22, the pinned packages, Clang, Node and the [web build tools](../../README.md#run-a-deck-in-a-browser) installed. The script builds all three decks in a new temporary workspace and prints its path. Node is only used for this check.

The [probe](probe.mjs) drives all eight Inertia slides, including a brake, a prediction, split-view scrubbing, the mass slider, a push and steering. It also runs all thirteen Circular slides, including a rope release, turntable slide and loop fall. It passes the inputs and outputs to [the native comparison](compare.c), which checks command headers, numeric arguments and text. Both runs use the SDK's estimated font metrics. Lensing gets a separate nine-slide WebAssembly smoke test.

The check stops at the [drawing command interface](../../host/native/stage.h). It cannot verify actual pixels, native controls or GPU timing. Inspect the same slides with `./stage web decks/inertia` and `./stage web decks/lensing` for the browser rendering check.
