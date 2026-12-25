# Coast

Run commands from the repository root. Before the first run, bake `decks/coast/gpu/assets.stagepack` with `python3 -B tools/coast/pack.py`. See [asset inputs](#asset-inputs) for dependencies and credits. For [Linux](../../docs/linux.md), the same `shot` script works headlessly. Use `STAGE_SHOT_SAMPLES=2` for a quick check with software Vulkan. The frame timing trace below is specific to macOS.

## Run and verify

```sh
./stage check decks/coast
./stage shot decks/coast /tmp/wake.png "wait 2, snap /tmp/day.png, go waterline, tap l, tap r, wait 2.65, snap /tmp/sunset.png, go wake, tap l, tap r, wait 3.75"
STAGE_FRAME_STATS=trace ./stage present decks/coast 2>/tmp/coast.log
python3 tools/coast/flybys.py /tmp/coast.log
./stage web decks/coast
```

Arrows switch cameras while the clock, light, aircraft and quality carry over. C shows controls, P pauses, R replays, L changes the light, F toggles the plane and Q cycles quality. Compare the same time and fixed quality. Keep the audience window visible and let the scene play for at least 20 seconds after its first visible frame. Press R to replay and allow at least six seconds per pass. Close the window and run `tools/coast/flybys.py` on the trace. It pairs GPU time with actual presentation gaps during seconds 4 to 6 of the scene clock, skipping warmup, pauses and incomplete replays. A zero presentation time indicates an unshown drawable. Offscreen timings exclude the presenter and display.

## Geometry and materials

The [director](direct.blood) chooses a camera, time and optional [shared scene effects](../../docs/rendering.md). The [beach layer](beach.blood) describes procedural geometry for three quality tiers. Its [shaders](gpu) use the same camera, color buffer, depth buffer and motion history as ordinary objects. Each shader ID fixes its pipeline and bindings. The sand uses the full budget of 16 sampled textures in one fragment stage.

- [Shore solver](../../tools/coast/surf/water.blood) bakes a periodic shallow-water transect with wetting, drying and foam. [Ocean](gpu/ocean.wgsl) adds directional waves, [breakers](gpu/breakers.wgsl) that curl over, and an approximate one-way vortex response. The aircraft follows a prescribed path. There is no full flight simulation or three-dimensional fluid solver.

## What makes the picture

- **Light** comes from two measured HDR skies. [probes.py](../../tools/gpu/probes.py) takes the sun out of each one and stores the rest as diffuse light and reflections at several roughnesses. [light.wgsl](../../engine/shaders/light.wgsl) reads them, and adds distance haze and a low sheet of sea mist.
- **Shadows** use one texture with two square tiles. The upper one covers the beach at about a centimetre per texel. The lower one follows the camera over 8.5 m of ground at about 4 mm, fine enough for a blade of grass. Every caster is drawn once per tile, and `astray` keeps it out of the other one. Edges soften with the distance to whatever stands in the way. `grounded` in the final pass adds the last few centimetres by walking through the depth picture. Clouds cast drifting shadows on the sea, the headland and the island, and leave the beach in the sun.
- **Sun shafts** (`fs40`) count the open sky between each pixel and the sun, at a quarter of the picture's size. They can only see what is in the picture, so a tree just out of frame casts none.
- **Sand** gets its shape from [beach.py](../../tools/coast/beach.py): trodden hollows, footprints, pebbles, shell and weed, as heights in metres on a 12.3 m tile (slot 17). `vs6` moves a mesh with cells of about 2 cm near the camera, and `clearing` walks the same heights towards the sun for soft shade. Dry and damp sand are separate layers, mixed by `trampled`.
- **Relief** in pebbles and shells is walked in ten steps (`sunken`), so near stones hide what is behind them, and each one shades its far side.
- **Contact** is what sells the beach. Whatever grows or lies on the sand keeps skylight off it (`cover`), sand banks against stones, wet sand darkens and mirrors what stands on it, and the last film of water thins to nothing instead of ending in a line.
- **Reflections of objects** come from a mirrored pass. Its alpha is `1 + distance / 64`, which lets `mirroredObject` match a ray with a pebble at arm's length or an island. Beach stones are mirrored in the water that lies around them, not at sea level. Each pixel averages the slopes it covers, because one sample turns moving reflections into dots.
- **Breakers** start as the solver's vertical step. `tools/coast/pack.py` tracks its three fronts through the cycle, `heaped` raises each crest and keeps it clear, and `lip` throws a sheet of water off it on a ballistic path. `stage` runs from 0, where the crest leans, to 1, where the sheet lands and turns to foam. It varies along the shore, so the curl peels. The solver itself knows nothing of the sheet.
- **Leaves** keep the colour, roughness and veins of their scans. Each sprig gets its own age, inner leaves are shaded by outer ones (`pool`), and only smooth leaves shine (`wax`). The nine bushes beside the camera keep every needle.
- **Foam** has a fresh layer that rides the breaker and an old one left on the water. `heaps` piles the fresh layer up in rounded lumps, in the mesh and in the light. `lacing` opens the old one into a net. `cs44` follows the water back over a few seconds so the net stretches with the flow. Two nets take turns, so neither is stretched for long. `cs37` looks back over the last seconds, so scrubbing in either direction gives the same foam. [Spray](gpu/spray.wgsl) is computed from each drop's birth for the same reason.
- **Film** is in [display.wgsl](../../engine/shaders/display.wgsl): camera motion blur, bloom, halation, AgX and a slight split tone. Frames are smoothed over time, so a still needs about 24 repeats to settle. `./stage shot` does this itself.

Sculpted sand, heaped foam and foam carried by the water follow a separate WebGPU beach study that traces every pixel. Its still picture averages 500 samples, which a moving slide cannot do, so the same ideas are built here from meshes and textures.

The low sun with haze in front of the hills was inspired by Anthropic's open source Low Sun demo. No code or assets were taken from it.

## Working on it

`python3 -B tools/gpu/bindings.py --write` updates the binding lists in `decks/coast/beach.blood` and `engine/plan.blood` after a shader starts or stops using a resource. `tools/coast/pack.py --draft --out FILE` packs in seconds for local tests. Build the full pack without `--draft`.

The terrain and sea use indexed patches, with conservative GPU culling. Fixed index buffers are shared across frames. The deck sets its camera’s far plane to 3,200 m.

## Known limits

The clouds in the sky stand still, though their shadows drift, and the two do not line up. The curl is a sheet laid over a height field, so it has no enclosed tube and does not show in reflections. Fine foam and grass still soften while the camera flies quickly. The aircraft follows a set path.

## Asset inputs

Git ignores the generated `decks/coast/gpu/assets.stagepack` because it exceeds 100 MiB. Shader edits need no asset bake. Rebuild geometry or materials with `python3 -B tools/coast/pack.py` on macOS or Linux with Blood, Python 3.12, NumPy 2.5.5, opencv-python-headless 5.1.0.95 and meshoptimizer 0.2.30a0. Building meshoptimizer from source on Ubuntu requires a C++ compiler and `python3-dev`. Source files are cached in `.stage/sources` and checked against [SHA-256 pins](../../tools/coast/sources.json).

Sky, material and scan inputs are [CC0 from Poly Haven](https://polyhaven.com/license). The two skies are [Kloofendal](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) by Greg Zaal and Jarod Guest and [Wasteland Clouds](https://polyhaven.com/a/wasteland_clouds_puresky) by Jarod Guest and Sergej Majboroda. Sand materials include [Sand 03](https://polyhaven.com/a/sand_03) by Charlotte Baglioni and [Damp Beach Sand 02](https://polyhaven.com/a/damp_beach_sand_02) by Dimitrios Savva. Rob Tuytel provided the other coastal and aerial materials and rock scans, with Rico Cilliers contributing scan cleanup and grass modeling. Plants include Rico Cilliers’ Shrub 04, James Ray Cock and Jenelle van Heerden’s Wild Rooibos Bush, and Amal Kumar’s Periwinkle Plant.
