# Stage rendering proposal

**Superseded.** The approved Blood engine and its current implementation are described in [rendering.md](rendering.md). The original Bevy proposal below is retained for context.

Build a new, opt-in 3D pipeline inside Stage’s existing Rust engine. Keep Blood in charge of the presentation, Bevy in charge of rendering and Avian in charge of rigid bodies. Write the new GPU effects once in WGSL and run them through wgpu. Start with one convincing stretch of coastline and a low flyby.

**The first proof is a moving shot.** From just above the wet sand, watch a wave drain back through a ragged line of foam. A plane banks past the dunes. Its shadow crosses the shallows, its reflection breaks into streaks, and a moment later two faint bands of rough water catch the sun. The plane leaves the frame. The disturbed water stays behind and settles. Now move the camera inland and play it again.

## Why this boundary

Stage already [reuses meshes and materials](../bevy/src/scene.rs) and [shares the Metal queue with the Mac compositor](../bevy/src/metal.rs). The limits are more specific. [The sky](../bevy/src/scenery.rs) is a gradient on a sphere. Camera tone mapping is disabled. [The GLB loader](../bevy/src/assets.rs) reads base color textures but leaves out normal, roughness and other surface maps. [Inertia](../decks/inertia/world.blood) still walks the scenery for each view. Changing GPU libraries alone would leave those limits in place.

| Decision | Reason |
| --- | --- |
| Keep Blood for the SDK, scene descriptions, interactions and direction | Authors can share reusable environments and choreograph any transition. Blood 0.0.19’s GPU package leaves the hardware drivers to the host. Moving the renderer into Blood would put the backend bindings and rendering stack on our plate. [Blood GPU package](https://raw.githubusercontent.com/anomalyco/blood/v0.0.19/pkg/gpu/README.md) |
| Extend Bevy 0.18.1 with Stage materials and render passes | Keep its visibility, shadows, mesh batching and physically based shading. Use custom passes for the shoreline, water and reflection views. The pinned engine includes examples of [custom passes](https://github.com/bevyengine/bevy/blob/v0.18.1/examples/README.md#shaders) and [atmospheric lighting](https://github.com/bevyengine/bevy/blob/v0.18.1/examples/3d/atmosphere.rs). |
| Use the existing wgpu 27.0.1 device | One shader library serves the four targets. [vgpu](https://vgpu.sh/) targets browsers, Node and serverless runtimes. Using it here would add a second rendering path for the web. Use direct wgpu inside a Bevy pass if a specific effect needs finer control. |

Keep the [current pins](../bevy/Cargo.toml) for the first proof. If profiling finds a blocker, isolate that pass in a small reproduction before changing dependencies or replacing the renderer.

## What a deck author does

The beach is a reusable collection of terrain, water, plants, lighting, models and motion paths. It ships as content. The engine has no beach-specific slide type. An author can use the same water in a harbor or the same aircraft in an aerodynamics lesson.

| Author’s choice | Example for this shot | Work the application does |
| --- | --- | --- |
| World and conditions | Coastal dunes, afternoon, light onshore breeze | Load the terrain and materials, distribute plants, align sky, wind and swell |
| Actor and path | Propeller plane on a low banking pass | Sample the path, orient the plane, animate the propeller, cast shadows and disturb the water |
| Camera and cue | Waterline view, pass at 4 seconds | Evaluate the shot at deck time, reuse the same scene across views |
| Interaction | Scrub time or raise the path | Recompute the visible moment and reduce the disturbance with altitude |

**Author once, reference every frame.** A reusable Blood helper selects a named scene package and supplies a small set of overrides. The package holds static descriptions, asset references, defaults and named paths. A deck can also compose the same components explicitly. A normal frame sends a world key, time, camera and current control values. It never enumerates grass blades, wave vertices or reflection draws. Keep [`tick`, `shot`, `set`, `draw`, `ui` and `physics`](../sdk/deck.blood) and the three existing deck exports.

## One world, multiple views

```text
Blood deck ──── world, time, poses, shots ──────┐
Scene assets ── models, textures, paths ────────┤
                                                ▼
                                      Stage runtime in Rust
                                persistent worlds and resources
                                      │                   │
                              Avian fixed steps     visual effects
                                      └─────────┬─────────┘
                                                ▼
                                   Bevy views and GPU passes
                                     WGSL on one wgpu device
                                    ┌───────────┴───────────┐
                                    ▼                       ▼
                             audience texture       isolated previews
                                    │
                   full-resolution text and controls
                                    │
                          audience and live mirror
```

1. **Prepare.** Extend the existing build and web export to prepare a versioned asset manifest from GLB scenes, textures and typed Blood declarations. Keep authors in Blood and their modeling tools. Generate missing tangents, mipmaps, mesh detail levels and texture variants offline. Cache by content hash, account for decoded and GPU bytes, preload the current and likely next shot, and warm the required shader variants before a cut. Stream finer detail within a budget. Preserve the small startup path for 2D decks.
2. **Commit once.** Keep the frame-by-frame Blood interface. Add length-prefixed commands alongside [today’s wire format](../sdk/wire.blood) and one shared Rust decoder for new 3D work. Accept only the final successful layout pass. Carry an explicit frame number and stable world, actor and view keys. Keep GPU handles out of copyable deck state. Preserve the existing physics step and pose feedback contract.
3. **Evaluate once per world and time.** Resolve visible worlds, update changed instances, then evaluate waves and disturbances once. The Mac currently [updates the app inside a scene draw](../bevy/src/metal.rs). The browser [queues the latest submission](../bevy/src/browser.rs). Neither a draw nor a browser animation callback should serve as the simulation clock. Sample motions from deck time so skipped draws cannot lose a flyby.
4. **Render each view.** Share world data across split screens and reflection cameras. Reuse shadow maps where coverage allows. Keep culling, exposure history and antialiasing history per view. Respect shifted projections and the ordering of 2D layers used as 3D panels. A presenter mirror reuses the audience result. Next-slide and proposal previews can sample another time in isolation.
5. **Reload safely.** Prepare changed assets off the live path and swap at a frame boundary only after validation. Reuse unchanged worlds by stable key across compatible edits. A failed edit leaves the previous presentation running. Camera cuts and seeks invalidate affected histories. Release unused resources after GPU completion. On device loss, rebuild from the manifest and current deck state.

## Platform boundary

| Player | GPU target | Platform responsibilities |
| --- | --- | --- |
| macOS | Metal | Retain the shared queue, texture handoff, AppKit windows, native controls and presenter |
| Web | WebGPU via Wasm | Select the engine build at startup, drive a single presentation clock, retain Canvas text and HTML controls |
| Windows | Direct3D 12, with Vulkan as an option | Future native surface, window, text and input adapter |
| Linux | Vulkan | Future native surface, window, text and input adapter |

These are [wgpu backend targets](https://docs.rs/wgpu/27.0.1/wgpu/#backends). Windows and Linux can exercise an offscreen Rust renderer before they have full players. Keep raw Metal handles and browser types inside adapters. Use GPU textures between passes, with no CPU readback of the 3D frame during playback. Keep existing Metal slide effects and their web compatibility path working separately. New 3D effects use WGSL throughout.

**Browser risk comes first.** [Bevy 0.18.1 marks WebGPU experimental](https://github.com/bevyengine/bevy/blob/v0.18.1/examples/README.md#webgl2-and-webgpu) and enabling it overrides WebGL 2. Produce separate Wasm builds from the same source. Probe for an adapter before downloading the engine. Fall back to the WebGL 2 build if the adapter is unavailable or WebGPU initialization fails. Give that build analytic waves, a prepared sky and simplified materials. Keep the deck module independent of both builds.

## How the beach earns the detail

Start with reference photos and footage at matching lens height, light and sea state. Match a low shoreline view, a reverse angle through the dune grass and a higher oblique view that exposes repeated textures. Use original or licensed assets with provenance in the package. Model in meters with +Y up.

| Pass | Proposed work |
| --- | --- |
| Light and surface preparation | Use one sun, sky and wind direction across the scene. Derive diffuse skylight and glossy reflections from the same environment. Start with a measured HDR sky and aligned sun. Add atmospheric scattering where it improves the moving shot. |
| Terrain and plants | Use a sculpted height field continuous under the water. Combine broad sand color variation, wind ridges and fine grain at different scales. Place clustered, wind-bent dune grass by elevation and slope. Use detailed silhouettes nearby and simpler clumps at distance. |
| Opaque geometry and shadows | Start with forward physically based shading and stable cascaded sun shadows. Load color, normal, roughness, metallic, occlusion and emissive maps with the correct color spaces. Give the aircraft panel seams, varying paint roughness, glass and moving parts. |
| Reflections | Draw a clipped, mirrored camera at reduced resolution for the plane and nearby coast. Exclude the water itself. Distort this reflection with the wave normals and blend into the prefiltered sky. This keeps the passing plane visible in the water when it leaves the main camera’s view. |
| Water and shoreline | Read opaque color and depth into the water pass for refraction and depth-dependent absorption. Blend reflection by viewing angle. Drive run-up, broken foam, wet-sand darkening and the fading sheen from the same changing waterline. |
| Final image | Keep lighting in linear HDR, resolve antialiasing, roll off bright highlights and convert once for display. Keep titles, equations, glass and controls outside the scene’s exposure, blur and resolution changes. Preserve alpha for transparent scene cards. |

**Waves.** Start with [directional Gerstner swells plus fine normal detail](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models). Vary speed and steepness near shore using the seabed. Evaluate a small GPU grid over the visible surf for the moving edge, foam and wetness. Use a bounded history of recent wave samples, following the idea of [coupling foam to terrain wetness](https://pub.ista.ac.at/~chafner/JeschkeWaveCagesSupp.pdf). Spend more on a shallow-water solver or spectral ocean only if reference comparisons show a gap.

**Flyby.** Attach two disturbance sources to the aircraft. Sample their recent paths at fixed time offsets, delay the effect beneath the flight path, and attenuate it with height and age. Perturb surface slope and roughness first, height only slightly. Wind carries the disturbance after the aircraft passes. Reuse this visual interaction for other moving objects. It approximates air moving over water and makes no aerodynamic predictions.

**Seeking.** For this authored path, the GPU can reconstruct the disturbance and wetness from a bounded interval ending at the requested time. Reuse the result across cameras. A scrub or replay evaluates that interval directly, without replaying from the beginning. For an interactive actor, use a short recorded pose history. Keep these fields separate from authoritative Avian state.

## Scaling and frame pacing

Start in **Auto** with a manual quality lock. Inspect actual adapter limits, supported texture formats, compute and texture compression. Choose compatible techniques first, then scale the work to measured frame time. A capable browser can select High. A slow native device can select Low.

| Quality | Water and reflections | Terrain, light and detail |
| --- | --- | --- |
| High | Dense near-shore grid, fine ripples, half-width and half-height reflection view | Full materials, longer shadows, dense near plants, temporal filtering where stable |
| Balanced | Smaller grid, reduced reflection view focused on moving objects | Shorter shadows, earlier mesh simplification, fewer distant plants |
| Low | Analytic waves, path-based roughness, sky reflection and simple shoreline foam | Prepared lighting, lower texture mip levels, sparse clusters, inexpensive edge smoothing |

Avoid a second competing controller. Extend the [current Mac timing and scale logic](../host/native/host.m) into one shared policy. Reduce one expensive setting after sustained misses, restore it more slowly after sustained headroom, and reuse nearby target sizes during transitions. Lower reflection cost before softening the main image. If CPU work dominates, reduce instance work and preview frequency. Never slow the deck clock or change the physics step. A locked capture always uses the requested resolution.

Track memory separately. Two full-resolution RGBA16F buffers, one 32-bit depth buffer and a half-size color/depth reflection cost about **45.5 MiB at 1080p** and **182 MiB at 4K**, before shadow maps, history or assets. Pool temporary targets and limit texture residency. Give the live view priority over previews and prefetching.

## Delivery and acceptance

1. **Prove portability first.** Record the current Inertia split transition and Respiration garden. Run one textured shore, moving plane and reflection on Mac Metal and browser WebGPU using the same asset inputs and WGSL. Force WebGL 2 fallback. Verify shader compilation, color, depth, alpha, device initialization and the presenter mirror before expanding scope.
2. **Prove reuse.** Move the shore into a persistent scene package and expose the small Blood interface. Open a second view, jump slides mid-flight, scrub, and insert a slide live. Verify one world evaluation per time, no duplicate live render, no repeat static uploads and recovery from a broken edit.
3. **Iterate on realism.** Compare synchronized stills and moving clips with the reference views. Inspect the waterline, aircraft silhouette, moving shadow, off-camera reflection, grass shimmer and wet sand. Raise the plane and confirm that the disturbance weakens. Remove it entirely and confirm the underlying sea is unchanged. Keep each comparison reproducible with a fixed clock, seed, camera and quality.
4. **Measure and ship.** Repeat cold starts, a warm 60-second flyby loop, interrupted transitions and presenter playback. Run existing render, physics and [command parity](../tools/portability/README.md) checks plus actual GPU captures, including Respiration separately. Exercise the shared renderer offscreen on Windows and Linux as hardware becomes available. Report untested platforms explicitly.

**Proposed targets, pending measurement.** Aim for 1080p High at 60 fps on the M3 Pro with 18 GiB, then 720p Low at 30 fps on a weaker integrated GPU. Test browsers separately at matched settings. For warm runs, target a 95th-percentile display gap within 10% of the frame interval and fewer than 1% missed intervals. Log the longest gap, CPU and GPU times where available, rendering scale, memory and cold-start stalls. Browser animation callback gaps are a proxy for display timing. Report fixed quality and Auto separately.

Keep the new path opt-in until the moving shot and performance checks pass. Existing decks keep their current appearance unless their authors choose the new lighting and materials.
