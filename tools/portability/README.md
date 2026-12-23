# Comparing native and WebAssembly decks

Stage runs native Blood decks. This optional experiment checks whether the same source can produce the same drawing instructions in a WebAssembly runtime. Both players (`./stage` and `./stage-bevy`) still use AppKit and Metal.

Run `./tools/portability/check.sh` from the repository root on an Apple silicon Mac with Blood 0.0.19, the pinned packages, Clang, wasm-ld and Node installed. The script builds both decks in a new temporary workspace and prints its path. Node is only used for this check.

The [probe](probe.mjs) drives all eight Inertia slides, including a brake, a prediction, split-view scrubbing, the mass slider, a push and steering. It passes the inputs and outputs to [the native comparison](compare.c), which checks command headers, numeric arguments and text. Both runs use the SDK's estimated font metrics. Lensing gets a separate nine-slide WebAssembly smoke test.

The check stops at the [drawing command interface](../../host/native/stage.h). It cannot verify actual pixels, native controls or GPU timing. A Windows or Linux player would still need window management, input, model loading, text and 2D drawing, and a portable replacement for the raw Metal handles in [the Bevy bridge](../../bevy/src/lib.rs). Lensing also sends [a Metal shader](../../decks/lensing/sky.blood) that needs a portable equivalent. The four GLB assets for Inertia and the images for Lensing remain external to the modules.
