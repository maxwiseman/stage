# Stage renderer

Stage compiles its [Blood engine](../engine/package.blood) independently of decks. Both native and web players send the same SDK commands to it. The host draws 2D layers, controls and text, and the shared engine handles 3D scenes and physics. A 2D deck can use physics without starting WebGPU in the browser.

- [Scene preparation](../engine/scene.blood) resolves model parts, cameras, lighting, culling and draw order. The [pass planner](../engine/plan.blood) schedules shadow, ground mask, sky, opaque, lawn, transparent and postprocessing passes. [WGSL](../engine/scene.wgsl) runs unchanged on both devices.
- [Model preparation](../tools/gpu/models.py) compiles a deck’s GLBs into a content-addressed SGM1 file. It stores geometry, transforms, material factors and embedded PNG or JPEG images. An edit to a GLB rebuilds the pack on the next deck reload.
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
| `crease` and `crease_radius` | Screen-space ambient occlusion accumulated across frames |
| `contact_shadows` | Short rays toward the sun to shade small gaps |
| `near_shadows` | A second shadow map around the central third of `reach` |
| `shafts` and `fog` | Quarter-resolution screen-space light shafts in mist |
| `bloom` | Three downsampled glare levels, with halation when film is enabled |
| `film`, `vignette`, `grain` | AgX tone mapping, edge falloff and adjustable film texture |
| `shutter` | Camera and object motion blur, in seconds of exposure |
| `Camera.blur` and `Camera.sharp` | Aperture sampling outside the focus distance |
| `probe` | HDR sky, diffuse irradiance and rough reflections |

[History](../engine/history.blood) tracks each view independently. The engine keeps previous transforms in source order before sorting by material and depth. Submit moving instances in a stable order. Camera cuts, seeks, changes of probe and resizes discard history. Stills repeat the same commands without advancing the script or physics.

## Lighting assets

Install NumPy and OpenCV for Python and run `python3 tools/gpu/probes.py sky.hdr --out decks/example/gpu/assets.stagepack` with a 2048 × 1024 floating point panorama. Supply multiple input paths to bake several skies. The tool prints each index, sun vector and horizontal coordinate. Set `World.sun` and `probe: .Some(stage.Probe { index: 0, sun_u: 0.5 })` with the printed values. The brightest point must be the sun. When combining other assets, call `skies` on the same `Pack` before saving it.

## Procedural geometry

Use regular models, meshes, lights and panels first. For geometry generated on the GPU, the [Coast example](../decks/coast/README.md) adds a [procedural layer](../decks/coast/beach.blood) to a normal scene. Its asset bake and water simulation belong to the example.

- Use [GpuLayer](../sdk/render.blood) and submit `Space.procedural` for tiers 0, 1 and 2. Stage picks one. Its 16 values are available as four vectors in `view.data[11..14]`. Advance `World.time` explicitly for animation. The layer can generate indexed grids or use immutable data from a pack.
- Keep one pipeline layout per shader ID. IDs 4–47 are available except 8, 17, 20, 34–36 and 40. The [planner](../engine/plan.blood) validates target slots. Load the shared color and depth (5 and 6) for opaque draws. Output a `Surface` with linear color and previous minus current world displacement. Use `stationarySurface` for fixed geometry.
- Call `p.translucent()` to draw a premultiplied layer into 9 after opaque geometry. Load depth from 6. The player owns reconstruction and display. Draw flags are 1 for load, 2 for a transparent clear, 4 to retain depth on a clear and 16 for blending. The mesh helper adds 8 for indexed draws.
- Run `python3 tools/gpu/bindings.py --write` after changing shader dependencies. Restart native playback after editing WGSL or the pack. Web preview follows both. Test on both devices, since WGSL validation happens when the device creates pipelines.

## Quality and pacing

Ordinary decks use `stage.Gfx.new(in)`. An optional constant `render_cost` multiplier between 0.5 and 4 estimates how much 3D work a frame will need relative to a typical deck. For a heavy scene use `stage.Gfx.new(in, render_cost: 2.0)`. The SDK writes a short optional header. This seeds the initial setting at a given display size and has no effect on fixed presets, text, controls, physics or captured stills.

[Auto](../engine/quality.blood) uses median frame cost over roughly one-second windows. It discards the first window after setup, waits for sustained pressure before stepping down and requires longer, steadier headroom before stepping up. It remembers unsuccessful upgrades. macOS timings include the Metal composite. Linux measures the scene, synchronous WebGPU readback and Cairo composite. The browser samples WebGPU timestamps asynchronously when available and uses the queue completion time and frame interval otherwise.

The shared [pass planner](../engine/plan.blood) separates the shading grid from the output. It renders geometry and lighting at the chosen density, then reprojects jittered samples into display-sized history. The camera, moving meshes and newly revealed edges are handled in [display.wgsl](../engine/shaders/display.wgsl). The output shrinks only under sustained severe pressure after reaching 76% shading density. Stills settle over 24 frames by default. After 64 identical frames a live first view can reuse its picture. This requires a directly presented canvas in the browser. A scene with a panel always updates because its contents can change independently of the camera.

Fixed presets keep their mesh, shadow and lighting settings. On large displays Low targets 2.10 million shading samples per frame and Medium targets 3.15 million, with a 76% minimum per axis. Neither reduces the final output size. High shades every output pixel, as do all presets at 1920 × 1080 and all offscreen captures. In a trace, compare the `shaded` and `output` sizes separately.

Live scenes aim for 60 frames per second. On macOS the Metal presentation schedule and the display link use the same cadence. Low Power Mode or serious thermal pressure requests 30 fps, with a cooldown to prevent rapid changes. A fully covered pair of Stage windows skips drawing. Keep at least one visible when profiling.

## Native host integration

The [C interface](../engine/native/gpu.h) has no AppKit dependency. On the target machine run `python tools/gpu/build.py engine` to generate the Blood library, `engine.h` and shader files in `.stage/gpu`. Compile [gpu.c](../engine/native/gpu.c) as C11 with those headers, wgpu-native v27.0.4.1 and zlib, and link the engine. The Mac-only [bridge](../engine/native/bridge.c) exposes Metal objects to AppKit. A Windows host can use the WebGPU device, queue and textures directly. The WinUI 3 adapter and native Windows packaging still need integration and testing.

On [Linux](linux.md), `./stage shot` and `./stage present` build and load `renderer.so` on demand. The [scene adapter](../host/linux/scene.c) copies the final BGRA8 texture into Cairo, using a 256-byte-aligned staging buffer. The [compositor](../host/linux/render.c) draws text, shapes and overlays for both offscreen PNGs and [GTK windows](../host/linux/window.c). The command host can compile decks and run the agent clients without loading GTK or initializing a graphics device.

1. Append the deck’s `gpu/*.wgsl` files to `stage.wgsl` in filename order. Call `stage_gpu_create` with the result. If `gpu/assets.stagepack` exists, pass its bytes to `stage_gpu_load` before drawing. The instance, adapter, device and queue accessors return borrowed handles. Use them to configure the host surface on the same device.
2. Create a `StageScene` per deck with its SGM1 bytes or a zero-length pack. In the image decode callback, pass straight sRGB RGBA8 pixels, the provided key and sampler flags to `stage_scene_image`.
3. Register SDK meshes with `stage_scene_mesh`. For panels, pass null pixels and paint into the returned BGRA8 sRGB texture before the draw, or supply RGBA8 pixels. For solid type, resubmit each label mesh with a distinct key of −1,000,000 or lower and supply those keys in text-command order. The renderer retires unused labels.
4. Pass the resolved quality tier (0, 1 or 2) and shading density (0.5–1) to `stage_scene_draw`, followed by the 63-float scene payload and nested commands up to the scene end, plus the frame’s string buffer. Give each simultaneous view its own output slot (0–127). Composite the borrowed BGRA8 texture before reusing the slot. Release scenes before freeing the GPU.

Run `./tools/check-renderer.sh` on macOS or Linux for panel, model, camera and slide checks. Linux requires ImageMagick. Run `python3 tools/check-linux.py` to check a native PNG, an EGL effect, GTK controls and the live presenter. `./tools/check-physics.sh` exercises the seven physics examples in WebAssembly. `./tools/portability/check.sh` compares native and WebAssembly outputs. For browser pixels use `./stage web decks/inertia` on localhost in a hardware WebGPU browser.
