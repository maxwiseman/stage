# Stage renderer

Stage compiles its [Blood engine](../engine/package.blood) independently of decks. Both native and web players send the same SDK commands to it. The engine plans the 2D canvas and 3D passes and runs the physics simulation. The browser loads `engine.wasm` alongside the deck. A 2D deck can draw and run physics without starting WebGPU.

- [Canvas preparation](../engine/canvas.blood) runs `stage_canvas` on the command stream. A reusable float buffer mirrors the command offsets. A rectangle’s header offset holds the radius, gradient vector and inset border geometry. A stroke stays inside the declared rectangle. An arc holds its centreline radius, start, sweep and cap centres. A control points to the last onscreen panel containing its centre. A block points to its closing command. Both offsets are relative to the opening command or control. A zero-length output requests validation only. The plan stays in the player, so saved presentations keep the same format.
- [Metal](../host/native/render.m), [Cairo](../host/linux/render.c), [Win2D](../host/windows/Painter.cs) and [Canvas 2D](../web/art.js) use that plan. Each backend retains platform text metrics, rasterization, compositing and effects.
- [Scene preparation](../engine/scene.blood) resolves model parts, cameras, lighting, culling and draw order. The engine [groups adjacent instances](../engine/batches.blood) once per view. Each batch lists the passes that can draw it. The [pass planner](../engine/plan.blood) selects batches for shadows, ground masks, reflections and visible surfaces. [WGSL](../engine/scene.wgsl) runs unchanged on both devices.
- [Model preparation](../modelpack/pack.blood) compiles a deck’s GLBs into a content-addressed SGM2 file. It stores geometry, transforms, material factors and embedded PNG or JPEG images for base color, normals, occlusion, roughness and metal. An image shared by several materials is stored once. An edit to a GLB rebuilds the pack on the next deck reload.
- [Physics](../engine/physics.blood) runs once per committed frame. Keep one zeroed `stage_worlds_size()` allocation per live deck. Preserve it on a compatible reload, clear it for a reset and omit previews and measurement retries. Pass the command stream to `stage_simulate` even on an empty frame to retire omitted worlds. Its result is a count of 11-float poses for the next input, up to 32. The solver supports upright boxes and cylinders, rolling spheres, driven surfaces, free particles, tethers, gravity and XY rails. Flat faces transmit torque through friction. Planar bodies can pitch and tumble, using up to six local discs to contact the rail. A moving object’s facing comes from its rotation, while a travel arrow follows velocity.
- **Host integration.** Forward physics commands unchanged using the length in each header. A [BODY](../sdk/physics.blood) payload contains 27 floats, followed by five more for an optional tether or three per contact disc for a planar body (shape flag 8). Rebuild the engine and decks together when the command layout changes. Allocate fresh world storage after replacing the engine.

## Choosing the cost of a scene

Use `g.scene` or `g.scene_card` for every camera. [World](../sdk/scene.blood) defaults to Auto quality, analytic sky lighting, a shadow map for geometry, temporal antialiasing and a neutral display transform. Text and controls are composited after 3D. Enable just the effects that contribute to the picture.

```blood
let world = stage.World { focus: target, reach: 12.0, crease: 0.8, contact_shadows: true }
g.scene(g.full(), camera, world) { mut space =>
    space.ball(target, 1.0, stage.glossy(stage.WHITE))
}
```

| Setting | Work it enables |
| --- | --- |
| `crease` and `crease_radius` | Screen-space ambient occlusion accumulated across frames. A radius above 1 also darkens the broad space under cars and bushes |
| `contact_shadows` | Short rays toward the sun to shade small gaps |
| `near_shadows` | A second shadow map around the central third of `reach` |
| `far_shadows` | A third shadow map six times as wide as `reach`, for trees and buildings around the subject |
| `canopy` | A world-space grid that estimates sky visibility at four heights and shares it across surfaces, grass and reflections. Enabling it also filters distant tree shadows across gaps in the leaves while keeping contact shadows tight. |
| `sky_shadows` | With a probe and positive `canopy`, measure the sky overhead and in four side directions independently of the sun. Useful under roofs and in courtyards. |
| `surroundings` | The scene drawn once more around `focus`, for reflections and shade that match it |
| `shafts` and `fog` | Quarter-resolution light shafts in mist. With `far_shadows` they are measured through shadow maps and filtered across nearby rays of similar length. Otherwise they are read from the picture |
| `bloom` | Three downsampled glare levels, with halation when film is enabled |
| `film`, `vignette`, `grain` | AgX tone mapping, edge falloff and adjustable film texture |
| `shutter` | Motion blur is off by default. Set a positive exposure in seconds to opt in. |
| `Camera.blur` and `Camera.sharp` | Aperture sampling outside the focus distance. Above 6 a wider pass takes over, up to 120, for macro shots |
| `Camera.focus_range(front, back)` | Keep a whole subject sharp between two depths along the view axis. Blur grows from the nearer edge of that interval. |
| `probe` | HDR sky, diffuse irradiance and rough reflections |

With `shutter: 0`, the renderer fades out temporal antialiasing as motion approaches half a display pixel per frame. Faster motion uses only samples from the current frame. Even at rest, opaque views check the previous depth against the current surface to catch newly exposed ground. A large change in colour also reduces the contribution of earlier frames when shadows move. `Camera.blur` controls depth of field independently.

Use the front and back of the subject over its full motion when choosing focus. For example, `cam.focus_range(2.05, 2.79)` covers the gas molecules, leaves and roots on Respiration’s Day slide. Use the z values from `Camera.project` for off-axis objects. The returned camera sets `sharp` to the midpoint and `focus_radius` to half the span. The default radius of zero keeps a single focus plane. `Camera.mix` interpolates both limits during a flight.

Models and meshes cast sun shadows by default. Set `casts: false` on a model or its material to omit it from the shadow map. It can still receive shadows if shaded. The map covers the area around `World.focus` set by `reach`. A larger reach spreads the same pixels over more ground, so thin or distant details can disappear. Point lamps add light without casting shadows.

The [shadow cache](../engine/shadows.blood) checks each map separately against the last submission to its actual depth texture. It compares the projection, resolution and visible casters in light space, including their transforms, masks and animated wind. Camera movement alone can reuse the maps. A change outside the near map can still require a new wide or far map. Different scenes, reloaded model textures and failed submissions invalidate reuse. Native previews have their own scratch textures.

To diagnose a stale shadow, repeat the same `./stage shot` with `STAGE_SHADOW_CACHE=0`. On native builds `STAGE_SHADOW_STATS=1` prints active and reused masks per view. Bits 1, 2, 4, 8 and 16 represent wide, near, far, sun-based canopy and directional sky. The browser adapter exposes the same masks in `gpu.shadowStats` and accepts `gpu.shadowCache = false`.

On macOS and Linux, `STAGE_SHOT_TIMING=1` measures each batch of render samples through readback, excluding PNG encoding. Warm up with a first `snap` before comparing matching poses. [Benchmark shadow reuse](../tools/renderer/benchmark.py) on a still, then on a scene that changes between pictures.

```sh
python3 tools/renderer/benchmark.py decks/inertia_real "step 60" --pairs 10
python3 tools/renderer/benchmark.py decks/inertia_real "go push, step 180" --advance 1 --batches 12
```

Each pair starts two fresh players, alternating which one uses the cache first. The benchmark compares every picture, excludes the first picture from each timing run, then reports the median time per batch and the median percentage saved across pairs. A still takes 24 samples per batch. With `--advance 1` the deck steps one tick between batches and takes one sample each time. Wind moves the leaves, so sun maps can require a redraw even when the camera stays still. On macOS, check live display gaps separately with `STAGE_FRAME_STATS=trace ./stage present decks/inertia_real` at a fixed quality and window size.

A pixel mismatch saves the first differing pictures and makes the benchmark exit with an error after the remaining pairs finish. For each affected batch, check whether full redraws also produced the same PNGs. A difference with `reused=0` can occur even when every shadow pass ran. Recheck the pose before attributing it to the cache.

[History](../engine/history.blood) tracks each view independently. The engine keeps previous transforms in source order before sorting by material and depth. Submit moving instances in a stable order. For a stationary floor you reposition under the camera each frame, set `recentered: true` on its material. This excludes horizontal recentering from motion vectors. `Space.lawn` and `Space.meadow` do that automatically. Leave the default on moving platforms. Camera cuts, seeks, changes of probe and resizes discard history. Stills repeat the same commands without advancing the script or physics.

## Lighting assets

Install NumPy and OpenCV for Python and run `python3 tools/gpu/probes.py sky.hdr --out decks/example/gpu/assets.stagepack` with a 2048 × 1024 floating point panorama. Supply multiple input paths to bake several skies. The tool prints each index, sun vector and horizontal coordinate. Set `World.sun` and `probe: .Some(stage.Probe { index: 0, sun_u: 0.5 })` with the printed values. The brightest point must be the sun. When combining other assets, call `skies` on the same `Pack` before saving it.

For a photoreal scene use a panorama up to 4096 × 2048. A sky with a visible landscape is fine: haze and trees cover its horizon.

## Photoreal scenes

A `probe` switches ordinary models and materials to physically based shading. [Inertia in a forest](../decks/inertia_real/README.md) and [Respiration](../decks/respiration_real/README.md) use everything below without any shader of their own.

```blood
let air = stage.World {
    probe: .Some(stage.Probe { index: 0, sun_u: 0.6 }), ambient: 1.0, sun, sun_soft: 0.016
    focus: target, reach: 22.0, near_shadows: true, far_shadows: true, contact_shadows: true
    canopy: 0.9, surroundings: true, fog: 0.0024, shafts: 1.6, crease: 0.9, crease_radius: 1.5, film: true, time: g.t
}
```

- **Models** keep their normal, roughness, metal and occlusion maps, clear coat and masked leaves. Put `"extras": {"soft": 0.9, "sway": 1}` on a glTF material to let light through its leaves and to let the wind move it. Use one UV map for all textures of a material.
- **Ground** wears the maps of a model. `stage.skinned(stage.skin("models/ground.glb", "gravel", 2.6))` repeats the material of the part named `gravel` every 2.6 m. A second, turned copy hides the repeat. `Mesh.ribbon` takes `fade` to break up the edges of a road and `cover` below 1 for worn paint.
- **Grass** is `Space.meadow`: blades in four overlapping rings that taper into one another. The presets share a world grid, so increasing detail fills the gaps between existing blades. To grow it on banks, mark the land mesh `hill: true` and give `Meadow.rise`, the highest it gets. Land takes on the color of its grass from afar.
- **Reflections.** `surroundings` captures the scene from 1.3 m above `focus`, out to 126° from straight up, and blurs it for rough surfaces. A second product is the light that arrives from every side, which shades the subject. It leaves out whatever stands within 3.7 m, so a car does not reflect itself. Things up to 12 m away shift as a reflection moves across the subject, and beyond that the capture is used as it is.
- **Mirrors.** `Mat.mirror` suits water, ice and polish that lie level. The composite follows each reflected ray through the depth picture, and takes the capture where the ray leaves the screen.
- **Glass, jelly and water.** `Mat.inside: stage.Inside { glass: 1.0 }` makes a closed shape solid. It bends the picture behind it by `bend` and takes on the material's color with depth, and `rough` frosts it. Build a tank or a jar from separate panes. Glass shows only what is on the screen, and not other glass behind it. It casts a thin shadow.
- **Flesh, leaves and wax.** `Inside { soak: 0.2 }` lets sunlight travel that far through a shape, so thin parts glow against the sun. The thickness comes from the shadow maps. The shape has to cast shadows and lie within `reach`.
- **Wet ground.** `Inside { wet: .Some(y) }` darkens and polishes everything below a height, for a rising tide or a flooded pot.
- **Time of day.** `Probe { index, to, fade }` fades between two captured skies. Bake them with the sun in the same column, turn `World.sun` along, and set the exposure for both. See `light_at` in [the garden](../decks/respiration_real/garden.blood).
- **A place of its own.** A sky can be painted too. Give it color where the camera looks and plain light behind the camera, as `painted` in [sky.py](../tools/respiration_real/sky.py) does. `World.sun` must point at the sun in the picture.
- **Exposure** is yours to set. A camera that turns from the sun towards it needs about twice as much. See `world` in [the forest deck](../decks/inertia_real/world.blood).

Each of `far_shadows` and `surroundings` draws the scene's geometry again, so give distant trees few triangles. The capture shrinks to 256² at Low.

### Directional sky shade

The default `canopy` estimate uses the sun maps. For a low sun shining under a roof, add `sky_shadows: true` to the world above. Stage renders five 512² depth views, including alpha-cutout foliage. It measures the open sky on a 2 m grid over 256 m around `focus`, at four heights 3 m apart. Each cell stores overhead light, average side light and the direction of the brighter side. Faces looking toward an opening receive more ambient light.

The [sky grid](../engine/shaders/sky-shadows.wgsl) uses the resting shape of foliage, so the sun and wind can change without another five draws. Moving a blocker, changing its mask, crossing a grid cell or changing the focus height can rebuild the grid. Use `blocks_sky: false` on a moving model or material that should still cast a sun shadow. `casts: false` excludes a surface from both. Prefer the default estimate in constantly changing scenes. Small gaps and thin roofs are approximated at the grid scale. The [renderer test](../tools/renderer/check.py) uses a white sky to check a roof under two sun directions, then moves the roof away.

### Making models from numbers

Three tools in `tools/gpu` serve any deck. [`surface.py`](../tools/gpu/surface.py) turns a block of distances into a smooth mesh and reduces it. [`write_glb.py`](../tools/gpu/write_glb.py) saves arrays as a `.glb`; `Glb(compact=True)` packs positions and normals into a third of the space. [`sources.py`](../tools/gpu/sources.py) downloads pinned files. [`cell.py`](../tools/respiration_real/cell.py) and [`proteins.py`](../tools/respiration_real/proteins.py) are examples.

## Procedural geometry

Use regular models, meshes, lights and panels first. For geometry generated on the GPU, the [Coast example](../decks/coast/README.md) adds a [procedural layer](../decks/coast/beach.blood) to a normal scene. Its asset bake and water simulation belong to the example.

- Use [GpuLayer](../sdk/render.blood) and submit `Space.procedural` for tiers 0, 1 and 2. Stage picks one. Its 16 values are available as four vectors in `view.data[11..14]`. Advance `World.time` explicitly for animation. The layer can generate indexed grids or use immutable data from a pack.
- Keep one pipeline layout per shader ID. IDs 4–47 are available except 8, 17, 20, 34–36 and 40. The [planner](../engine/plan.blood) validates target slots. Load the shared color and depth (5 and 6) for opaque draws. Output a `Surface` with linear color and previous minus current world displacement. Use `stationarySurface` for fixed geometry.
- Call `p.translucent()` to draw a premultiplied layer into 9 after opaque geometry. Load depth from 6. The player owns reconstruction and display. Draw flags are 1 for load, 2 for a transparent clear, 4 to retain depth on a clear and 16 for blending. The mesh helper adds 8 for indexed draws.
- Run `python3 tools/gpu/bindings.py --write` after changing shader dependencies. Restart native playback after editing WGSL or the pack. Web preview follows both. Test on both devices, since WGSL validation happens when the device creates pipelines.
- Engine and deck shader functions share one namespace. The bindings check and web export reject duplicate functions. `./stage validate decks/coast dunes` also checks that each planned compute, vertex and fragment entry point exists for all three tiers.

## Quality and pacing

In the macOS player, use **Quality** in the menu bar to switch the audience view between **Auto**, **Low**, **Medium** and **High** during playback. **Deck Default** restores each scene’s own setting. The override lasts for the current presentation and leaves thumbnails and exported stills alone.

Ordinary decks use `stage.Gfx.new(in)`. An optional constant `render_cost` multiplier between 0.5 and 4 estimates how much 3D work a frame will need relative to a typical deck. For a heavy scene use `stage.Gfx.new(in, render_cost: 2.0)`. The SDK writes a short optional header. This seeds the initial setting at a given display size and has no effect on fixed presets, text, controls, physics or captured stills.

[Auto](../engine/quality.blood) uses median frame cost over roughly one-second windows. It discards the first window after setup, waits for sustained pressure before stepping down and requires longer, steadier headroom before stepping up. It remembers unsuccessful upgrades. macOS timings include the Metal composite. Linux measures the scene, synchronous WebGPU readback and Cairo composite. The browser samples WebGPU timestamps asynchronously when available and uses the queue completion time and frame interval otherwise.

The shared [pass planner](../engine/plan.blood) separates the shading grid from the output. It renders geometry and lighting at the chosen density, then reprojects jittered samples into display-sized history. The camera, moving meshes and newly revealed edges are handled in [display.wgsl](../engine/shaders/display.wgsl). The output shrinks only under sustained severe pressure after reaching 76% shading density. Stills settle over 24 frames by default. After 64 identical frames a live first view can reuse its picture. This requires a directly presented canvas in the browser. A scene with a panel always updates because its contents can change independently of the camera.

Fixed presets keep their mesh, shadow and lighting settings. On large displays Low targets 2.10 million shading samples per frame and Medium targets 3.15 million, with a 76% minimum per axis. Neither reduces the final output size. High shades every output pixel, as do all presets at 1920 × 1080 and all offscreen captures. In a trace, compare the `shaded` and `output` sizes separately.

Live scenes aim for 60 frames per second. On macOS the Metal presentation schedule and the display link use the same cadence. Low Power Mode or serious thermal pressure requests 30 fps, with a cooldown to prevent rapid changes. A fully covered pair of Stage windows skips drawing. Keep at least one visible when profiling.

## Native host integration

Stage keeps wgpu-native for the [native backend](gpu-backend.md). The comparison with bgpu includes the Metal compatibility checks, measured frame costs and criteria for revisiting that choice.

The [C interface](../engine/native/gpu.h) has no AppKit dependency. On the target machine run `python tools/gpu/build.py engine` to generate the Blood library, `engine.h` and shader files in `.stage/gpu`. Compile [gpu.c](../engine/native/gpu.c) as C11 with those headers, wgpu-native v27.0.4.1 and zlib, and link the engine. The Mac-only [bridge](../engine/native/bridge.c) exposes Metal objects to AppKit. On [Windows](windows.md), the [WinUI 3 player](../host/windows/Scene.cs) loads `renderer.dll` and `engine.dll`. It sends the final BGRA8 pixels to Win2D. Both Windows and Linux use `stage_gpu_readback`, which removes row padding before returning pixels to the compositor.

On [Linux](linux.md), `./stage shot` and `./stage present` build and load `renderer.so` on demand. The [scene adapter](../host/linux/scene.c) copies the final BGRA8 texture into Cairo, using a 256-byte-aligned staging buffer. The [compositor](../host/linux/render.c) draws text, shapes and overlays for both offscreen PNGs and [GTK windows](../host/linux/window.c). The command host can compile decks and run the agent clients without loading GTK or initializing a graphics device.

1. Append the deck’s `gpu/*.wgsl` files to `stage.wgsl` in filename order. Call `stage_gpu_create` with the result. If `gpu/assets.stagepack` exists, pass its bytes to `stage_gpu_load` before drawing. The instance, adapter, device and queue accessors return borrowed handles. Use them to configure the host surface on the same device.
2. Create a `StageScene` per deck with its SGM2 bytes or a zero-length pack. In the image decode callback, pass straight RGBA8 pixels, the provided key and flags to `stage_scene_image`. Flag 32 marks normal, roughness and metal maps, whose numbers must not go through a color profile.
3. Register SDK meshes with `stage_scene_mesh`. For panels, pass null pixels and paint into the returned BGRA8 sRGB texture before the draw, or supply RGBA8 pixels. For solid type, resubmit each label mesh with a distinct key of −1,000,000 or lower and supply those keys in text-command order. The renderer retires unused labels.
4. Pass the resolved quality tier (0, 1 or 2) and shading density (0.5–1) to `stage_scene_draw`, followed by the 68-float scene payload and nested commands up to the scene end, plus the frame’s string buffer. Give each simultaneous view its own output slot (0–127). For a still, `stage_scene_samples` takes the same arguments and a final sample count. It reuses prepared geometry after the second sample and advances temporal history on every sample. Composite the borrowed BGRA8 texture before reusing the slot. Release scenes before freeing the GPU.

Run `./tools/check-renderer.sh` on macOS or Linux for panel, model, camera and slide checks. Linux requires ImageMagick. Run `python3 tools/check-linux.py` to check a native PNG, an EGL effect, GTK controls and the live presenter. `./tools/check-physics.sh` exercises the seven physics examples in WebAssembly. `./tools/portability/check.sh` compares native and WebAssembly outputs. For browser pixels use `./stage web decks/inertia` on localhost in a hardware WebGPU browser.
