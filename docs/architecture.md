# How Stage runs a talk

Stage is a desktop presenter. A deck is a small program that draws a whole frame from the current input, its own state and the last physics poses. The desktop app owns the windows, GPU, native controls and event loop. A separate web player can use the same compiled deck.

```text
Editable deck + SDK ──► build worker ──► deck.wasm + layout + assets
                                                 │
Saved .stage presentation ───────────────────────┤
                                                 ▼
                                     deck_frame(state, input)
                                                 │
                                    drawing commands + frame plan
                                                 │
                                     shared Blood engine
                               2D plan · 3D passes · physics
                                                 │
                                  platform drawing and controls
                                                 │
                                            audience view
```

## From source to a presentation

1. `stage new` copies the [starter](../starter). Author the state, order and slides in Blood. The [entry generator](../author/entry.blood) adds the three exported functions to a temporary copy. The default director runs the active scene and its controls. A custom deck such as [Inertia](../decks/inertia/deck.blood) exports its own entry points and owns its transitions.
2. The [worker](../author/build.blood) snapshots the deck, checks its source, SDK, toolchain and lockfile against the build cache, and compiles for `wasm32-unknown-unknown` on a miss. It derives [state layout](../author/layout.blood) from the compiler’s header. The [model importer](../modelpack/pack.blood) bakes GLB files separately. Proposals build in isolation. Failed edits leave the last successful module available.
3. `stage build` uses the [presentation writer](../author/presentation.blood) to put a complete talk in a new `.stage` folder. The manifest declares its format, interface version, state fields, original model names and SHA-256 file hashes. `deck.layout` contains reflection information for rehearsal. The folder also includes `deck.wasm`, optional `models.sgm`, image assets and deck-specific GPU files.
4. A player can open the saved folder directly. It checks hashes and compatibility and needs no source checkout or compiler. An incompatible package needs rebuilding from source. The editable and saved forms both carry executable content, so use trusted decks. Keep the source separately.

The [web publisher](../author/web.blood) takes the same module from the worker or a saved presentation and adds the browser player. The web server runs only for the `web` command.

## One frame

A player keeps a state buffer per view. It supplies time, dimensions, pointer and keyboard events, controls, text metrics and physics poses. The [Blood SDK](../sdk/runtime.blood) returns the drawing commands and a plan specifying whether fonts need measuring, whether a scene is present and which command range goes to physics.

A font measurement can trigger a retry from the original state. The limit is four passes. Only the committed pass advances the state and simulation. The solver also receives an empty range when bodies need retiring. A presenter thumbnail gets its own copy of the state and never steps the live world.

The [2D planner](../engine/canvas.blood) validates command sizes and nested scopes. It calculates rounded corners, gradient endpoints, arc geometry and picture opacity, pairs each clip, panel, scene and layer with its end, and chooses the panel beneath each control. These results live beside the current frame. They never enter a saved deck. The platform draws the pixels, shapes text and creates controls. AppKit can put a control inside its Liquid Glass view while WinUI can apply the same panel’s light or dark theme to a native widget.

When source changes, the player compares ordered field descriptors including nested fields. Appending state preserves the old values and initializes the new fields from the new module. The copy stops before the old struct’s trailing padding. Incompatible layouts start with fresh state.

## What each platform owns

| Player | Runs the deck with | UI and graphics |
| --- | --- | --- |
| [macOS](macos.md) | [JavaScriptCore](../host/runtime/wasm.c) | AppKit, Liquid Glass, Metal and wgpu-native |
| [Linux](linux.md) | The same adapter through JavaScriptCoreGTK | GTK 3, Cairo, Pango, EGL and wgpu-native |
| [Windows](windows.md) | [Wasmtime](../host/windows/Playback.cs) | WinUI 3, Mica, Acrylic, Win2D and wgpu-native |
| [Browser](../web/deck.js) | Browser WebAssembly | DOM, Canvas 2D, WebGL 2 and WebGPU |

Mac and Linux share [view management](../host/runtime/view.c) and the [presenter controller](../host/app.blood). Windows owns its [WinUI windows](../host/windows/Presenter.cs) and loads the same native Blood canvas planner, solver and renderer through their C interfaces. All desktop players use the [Blood engine](../engine) and [shared shaders](rendering.md). The browser builds the engine itself to WebAssembly.

## Changing an interface

- Edit the Blood types in [input.blood](../sdk/input.blood) or the constants in [wire.blood](../sdk/wire.blood). Run `python3 tools/bindings.py --write`. The [generator](../tools/bindings.py) compiles a probe deck, calculates offsets and verifies record sizes against the emitted C header. It writes C, C#, JavaScript, the [engine command constants](../engine/wire.blood) and the SDK’s compatibility identifier.
- Keep command payloads in sync with their decoders. The generator covers record layout, command numbers, minimum argument counts and capacities. Update the minimum alongside the opcode when a payload grows. Verify the generated files with `python3 tools/bindings.py` and exercise the actual commands with `./tools/portability/check.sh`. Native deck compilation exists for this comparison.
- Test the [saved format](../tools/check-presentations.py), [rehearsal](rehearsal.md), [physics and graphics](rendering.md#native-host-integration) and each desktop archive separately. Matching commands do not guarantee identical fonts, native controls or final pixels.
