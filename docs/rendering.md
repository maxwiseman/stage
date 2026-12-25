# Coast renderer

The coast is an opt-in Stage environment. It runs in the native player on Apple Silicon and in browsers with hardware WebGPU. Windows and Linux need native host integration. Existing scenes and rigid bodies continue to use Bevy and Avian.

## Run and verify

```sh
./stage check decks/coast
./stage shot decks/coast /tmp/wake.png "wait 2, snap /tmp/day.png, go waterline, tap l, tap r, wait 2.65, snap /tmp/sunset.png, go wake, tap l, tap r, wait 3.75"
STAGE_FRAME_STATS=trace ./stage present decks/coast 2>/tmp/coast.log
python3 tools/gpu/flybys.py /tmp/coast.log
./stage web decks/coast
```

Arrows switch cameras while the clock, light, aircraft and quality carry over. C shows controls, P pauses, R replays, L changes the light, F toggles the plane and Q cycles quality. Compare the same time and fixed quality. Keep the audience window visible and let the scene play for at least 20 seconds after its first visible frame. Press R to replay and allow at least six seconds per pass. Close the window and run `tools/gpu/flybys.py` on the trace. It pairs GPU time with actual presentation gaps during seconds 4 to 6 of the scene clock, skipping warmup, pauses and incomplete replays. A zero presentation time indicates an unshown drawable. Offscreen timings exclude the presenter and display.

## How it fits together

- [Deck](../decks/coast/direct.blood) and [SDK](../sdk/environment.blood) own time and camera. The manifest beside the deck opts in to GPU resources.
- [Plan](../engine/plan.blood) and [coast](../engine/coast.blood) generate the same pass list for native and Wasm. Each shader ID fixes its pipeline and resource bindings. A fragment stage may read 16 textures at most, and the sand already uses all 16.
- [Native device](../engine/native/gpu.c) uses wgpu-native and shares a Metal queue and texture with Stage. [Web device](../web/gpu.js) uses browser WebGPU. Both reuse GPU allocations and combine adjacent draws with matching attachments. [Build helper](../tools/gpu/build.py) assembles the shared [shaders](../engine/shaders).
- [Shore solver](../engine/surf/water.blood) bakes a periodic shallow-water transect with wetting, drying and foam. [Ocean](../engine/shaders/ocean.wgsl) adds directional waves, [breakers](../engine/shaders/breakers.wgsl) that curl over, and an approximate one-way vortex response. The aircraft follows a prescribed path. There is no full flight simulation or three-dimensional fluid solver.

## What makes the picture

- **Light** comes from two measured HDR skies. [light.py](../tools/coast/light.py) takes the sun out of each one and stores the rest as diffuse light and reflections at several roughnesses. [light.wgsl](../engine/shaders/light.wgsl) reads them, and adds distance haze and a low sheet of sea mist.
- **Shadows** use one texture with two square tiles. The upper one covers the beach at about a centimetre per texel. The lower one follows the camera over 8.5 m of ground at about 4 mm, fine enough for a blade of grass. Every caster is drawn once per tile, and `astray` keeps it out of the other one. Edges soften with the distance to whatever stands in the way. `grounded` in the final pass adds the last few centimetres by walking through the depth picture. Clouds cast drifting shadows on the sea, the headland and the island, and leave the beach in the sun.
- **Sun shafts** (`fs40`) count the open sky between each pixel and the sun, at a quarter of the picture's size. They can only see what is in the picture, so a tree just out of frame casts none.
- **Sand** gets its shape from [beach.py](../tools/coast/beach.py): trodden hollows, footprints, pebbles, shell and weed, as heights in metres on a 12.3 m tile (slot 17). `vs6` moves a mesh with cells of about 2 cm near the camera, and `clearing` walks the same heights towards the sun for soft shade. Dry and damp sand are separate layers, mixed by `trampled`.
- **Relief** in pebbles and shells is walked in ten steps (`sunken`), so near stones hide what is behind them, and each one shades its far side.
- **Contact** is what sells the beach. Whatever grows or lies on the sand keeps skylight off it (`cover`), sand banks against stones, wet sand darkens and mirrors what stands on it, and the last film of water thins to nothing instead of ending in a line.
- **Reflections of objects** come from a mirrored pass. Its alpha is `1 + distance / 64`, which lets `mirroredObject` match a ray with a pebble at arm's length or an island. Beach stones are mirrored in the water that lies around them, not at sea level. Each pixel averages the slopes it covers, because one sample turns moving reflections into dots.
- **Breakers** start as the solver's vertical step. `tools/coast/pack.py` tracks its three fronts through the cycle, `heaped` raises each crest and keeps it clear, and `lip` throws a sheet of water off it on a ballistic path. `stage` runs from 0, where the crest leans, to 1, where the sheet lands and turns to foam. It varies along the shore, so the curl peels. The solver itself knows nothing of the sheet.
- **Leaves** keep the colour, roughness and veins of their scans. Each sprig gets its own age, inner leaves are shaded by outer ones (`pool`), and only smooth leaves shine (`wax`). The nine bushes beside the camera keep every needle.
- **Foam** has a fresh layer that rides the breaker and an old one left on the water. `heaps` piles the fresh layer up in rounded lumps, in the mesh and in the light. `lacing` opens the old one into a net. `cs44` follows the water back over a few seconds so the net stretches with the flow. Two nets take turns, so neither is stretched for long. `cs37` looks back over the last seconds, so scrubbing in either direction gives the same foam. [Spray](../engine/shaders/spray.wgsl) is computed from each drop's birth for the same reason.
- **Film** is in [display.wgsl](../engine/shaders/display.wgsl): camera motion blur, bloom, halation, AgX and a slight split tone. Frames are smoothed over time, so a still needs about 24 repeats to settle. `./stage shot` does this itself.

Sculpted sand, heaped foam and foam carried by the water follow a separate WebGPU beach study that traces every pixel. Its still picture averages 500 samples, which a moving slide cannot do, so the same ideas are built here from meshes and textures.

The low sun with haze in front of the hills was inspired by Anthropic's open source Low Sun demo. No code or assets were taken from it.

## Working on it

`python3 -B tools/gpu/bindings.py --write` updates the binding lists in `coast.blood` after a shader starts or stops using a resource. `tools/coast/pack.py --draft --out FILE` packs in seconds for local tests. Build the committed pack without `--draft`.

## Quality and pacing

Ordinary decks use `stage.Gfx.new(in)`. An optional constant `render_cost` multiplier between 0.5 and 4 estimates how much 3D work a frame will need relative to a typical deck. Coast uses `stage.Gfx.new(in, render_cost: 2.0)`. The SDK writes a short optional header. This seeds the initial setting at a given display size and has no effect on fixed presets, text, controls, physics or captured stills. Native Bevy scenes retain a separate render target scale. Browser Bevy scenes use their existing canvas.

[Auto](../engine/quality.blood) uses median GPU cost over roughly one-second windows. It discards the first window after setup, waits for sustained pressure before stepping down and requires longer, steadier headroom before stepping up. It remembers unsuccessful upgrades. Native timings include the Metal composite. The browser samples WebGPU timestamps asynchronously when available and uses the queue completion time and frame interval otherwise.

The same [pass planner](../engine/coast.blood) on both platforms separates the shading grid from the output. It renders the sky, sand, reflections, surf and lighting at the chosen density, then reprojects jittered samples into display-sized history. The camera, moving aircraft and newly revealed edges are handled in [display.wgsl](../engine/shaders/display.wgsl). The output shrinks only under sustained severe pressure after reaching 76% shading density. Stills settle over 24 frames. A held live view reuses its picture after 64 identical frames and does not influence Auto.

Fixed presets keep their mesh, shadow and lighting settings. On large displays Low targets 2.10 million shading samples per frame and Medium targets 3.15 million, with a 76% minimum per axis. Neither reduces the final output size. High shades every output pixel, as do all presets at 1920 × 1080 and all offscreen captures. In a trace, compare the `shaded` and `output` sizes separately.

Live environments aim for 60 frames per second. On macOS the Metal presentation schedule and the display link use the same cadence. Low Power Mode or serious thermal pressure requests 30 fps, with a cooldown to prevent rapid changes. A fully covered pair of Stage windows skips drawing. Keep at least one visible when profiling.

The terrain and sea use indexed patches, with conservative GPU culling. Fixed index buffers are shared across frames. Close vegetation keeps its fine shadow map at presentation sizes even on Low. The coast always draws to at least 3,200 m, whatever the camera's `far` says.

## Known limits

The clouds in the sky stand still, though their shadows drift, and the two do not line up. The curl is a sheet laid over a height field, so it has no enclosed tube and does not show in reflections. Fine foam and grass still soften while the camera flies quickly. The aircraft follows a set path.

## Asset inputs

Playback uses one packed file, `engine/assets/coast.stagepack`. Git ignores it and the `decks/coast` deck, because the pack is over GitHub’s 100 MiB limit. A fresh clone has the renderer and the tools but not the beach: build the pack as below and copy the deck from a machine that has it. Shader edits need no asset bake. Rebuild geometry or materials with `python3 -B tools/coast/pack.py` on macOS with Blood, Python 3.12, NumPy 2.5.5, opencv-python-headless 5.1.0.95 and meshoptimizer 0.2.30a0. Source files are cached in `.stage/sources` and checked against [SHA-256 pins](../tools/coast/sources.json).

Sky, material and scan inputs are [CC0 from Poly Haven](https://polyhaven.com/license). The two skies are [Kloofendal](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) by Greg Zaal and Jarod Guest and [Wasteland Clouds](https://polyhaven.com/a/wasteland_clouds_puresky) by Jarod Guest and Sergej Majboroda. Sand materials include [Sand 03](https://polyhaven.com/a/sand_03) by Charlotte Baglioni and [Damp Beach Sand 02](https://polyhaven.com/a/damp_beach_sand_02) by Dimitrios Savva. Rob Tuytel provided the other coastal and aerial materials and rock scans, with Rico Cilliers contributing scan cleanup and grass modeling. Plants include Rico Cilliers’ Shrub 04, James Ray Cock and Jenelle van Heerden’s Wild Rooibos Bush, and Amal Kumar’s Periwinkle Plant.
