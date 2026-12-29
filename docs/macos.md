# Packaging Stage.app

To [create or present a deck](../README.md#run-it-on-macos), install Stage.app. The tools below are for **building the app** on Apple silicon with macOS 26 or later.

## Build and check

Install Xcode 26 or newer with the macOS 26 SDK or later, Python 3.12 or newer for the packaging script, and the complete Blood 0.0.22 macOS arm64 distribution. Install LLVM’s `wasm-ld` for the browser engine build. Use the Blood directory containing `blood`, `std-store` and the license files. The packager defaults to `~/.blood/toolchains/v0.0.22`. Pass `--blood /path/to/distribution` for a different location. The first packaging run needs network access to fetch the pinned dependencies.

Edit [Stage.icon](../tools/macos/Stage.icon) in Icon Composer. It contains separate SVG layers for the stage, spotlight, curtains and play symbol. Check the default, dark and monochrome previews at small sizes. Packaging uses Xcode’s `actool` to compile the layered asset catalog and the `.icns` fallback, then merges the generated icon keys into `Info.plist`.

```sh
python3 tools/macos/package.py
ditto -x -k .stage/dist/stage-macos-arm64.zip ".stage/Applications Test"
python3 tools/macos/check_app.py ".stage/Applications Test/Stage.app" --render
```

The outputs are `Stage.app` in the repository root and `.stage/dist/stage-macos-arm64.zip`. Use `--no-zip` while iterating on the app. The [release job](../.github/workflows/release.yml) checks the extracted app without `--render` so it can run on a machine without a GPU. The test uses an empty home, unavailable developer tools and no normal PATH. It creates a new deck, adds a slide, validates both slides, records and replays navigation, and verifies the app signature. An edited copy of Inertia exercises cold compilation, cached opens, recovery from a broken edit, model baking and both successful and failed proposal checks.

For an interactive pass, launch the extracted app in Finder. Choose New Presentation, name the deck folder, and edit `slides/title.blood` while an [agent](agent-protocol.md) is connected. Check the live title. Use ⌘O to open Inertia, move to the second slide, press Brake, enter Present and leave with Escape. Open presenter notes with ⌘P and close them. Save a new `.stage` presentation with ⌘S and open the saved copy. Check that it plays without a source watcher or agent socket. Use ⌘W to return to the picker and check Open Recent. Test the audience display and restoration on a two-screen Mac before a public release.

## What the app runs

**Build Stage once.** The release machine compiles the native Mac host, graphics renderer and physics engine. The packager includes Blood and its matching standard library, the Stage SDK and the pinned math, motion and noise packages. It verifies a [WASI SDK 27 archive](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-27) and takes only the WebAssembly builds of Clang and LLD and their two shared libraries. There is no Zig installation, WASI sysroot or Apple SDK in the app.

**Compile only the deck on the author's Mac.** Both New Presentation and `Stage new FOLDER` copy the same editable [starter](../starter). A private worker copies Blood source into a temporary workspace. Blood emits LLVM intermediate code. Clang and LLD turn it into a self-contained `wasm32-unknown-unknown` module using the same format as the browser player. Blood runs offline with explicit paths to every tool and package. The [Blood worker](../author/main.blood) handles compilation, caching, [model import](../modelpack/pack.blood), rehearsal and proposal validation. A small [native bridge](../author/native.c) loads the player and physics libraries. Stage.app ships without Python. The developer CLI uses the same worker, Wasm modules and [JavaScriptCore adapter](../host/runtime/wasm.c).

**Export or preview in a browser.** File → Export for Web… and `Stage export DECK --web [--out DIR]` use the same [Blood publisher](../author/web.blood). Without `--out`, the app writes a sibling folder named `DECK Web`. It includes the deck module, prebuilt engine, browser player, shaders, presenter notes and supported assets. `Stage web DECK [--port PORT]` serves on 127.0.0.1 and keeps the last working revision available during edits. Both commands use the bundled toolchain offline.

**Run that same module for rehearsal and presentation.** JavaScriptCore runs it inside the native host or the rehearsal worker. The host retains the Metal renderer, native controls, shared physics, speaker notes and live editing. Opening a deck starts no web server. `check`, `validate`, `shot` and the live window share the last successful build. A pending suggestion builds separately until the presenter accepts it.

The two executables hosting JavaScriptCore use Apple's [JIT entitlement](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.cs.allow-jit). [WebKit checks this permission on Mac](https://github.com/WebKit/WebKit/blob/main/Source/JavaScriptCore/jit/ExecutableAllocator.cpp#L126-L135). Without it, complex decks can play slowly and the two-camera slide in `inertia_real` can exceed the rehearsal time limit. Verify both signatures after packaging.

Keep source assets with the deck, including GLB models and any prepared `gpu/assets.stagepack`. The worker builds the SGM2 model cache automatically. Importing arbitrary native libraries, fetching other packages or generating assets with external programs falls outside the bundled toolchain. Treat decks and proposals as executable code and only use trusted sources.

`~/Library/Caches/Stage` holds compiled modules, models, compiler caches and local sockets. A canonical path distinguishes folders with the same name. The deck source, SDK and toolchain inputs determine when to rebuild. The bundled example opens an editable copy in `~/Library/Application Support/Stage/Examples/Inertia`. Opening the example again preserves changes to that copy.

### Saved presentations

The [presentation reader](../author/presentation.blood) verifies the manifest and prepares `deck.wasm` and baked assets without invoking Blood. The [desktop picker](../host/native/desktop.m) accepts the folder package and editable decks. A compiled talk stays read-only. `check_app.py --render` compares an identical scripted shot of the editable and saved versions and checks the package contents after playback.

## Distribution status

The packager checks the minimum OS and linked libraries of every bundled executable. It rejects dependencies outside the app and system libraries, and checks for stray Python source or runtimes. Packaging and test scripts run on the build machine.

The packager creates an ad-hoc signed build for local testing. It does not use a developer identity, submit anything for notarization or install the app. A downloaded build can be blocked by macOS. See [Apple’s checks for downloaded apps](https://support.apple.com/en-us/102445) and [notarization guide](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution).

Keep the Blood compiler and standard library paired. In 0.0.22 re-signing the compiler changes the identity used to load its prebuilt standard library, causing a sysroot mismatch on the first uncached deck. The packager preserves the original compiler signature. A future Developer ID build needs a matching standard library for the signed compiler. Repeat the cold build test on the final download.
