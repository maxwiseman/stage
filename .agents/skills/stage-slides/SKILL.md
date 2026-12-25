---
name: stage-slides
description: Use when creating, editing, reviewing, or debugging a Stage presentation in Blood, including interactive slides, live suggestions, camera flights, and interrupted transitions.
---

# Stage Slides

Read the project’s [deck guide](../../../AGENTS.md) and load the Blood skill before writing Blood. Work from the repository root. Read the target deck’s entry point, order, transition code and a similar slide. Check the actual SDK declarations in [deck.blood](../../../sdk/deck.blood) rather than inventing hooks.

## Choose the right owner

- **Slide:** Teach one idea. Put explanation in presenter notes. Give interactive elements meaningful input, feedback and a reset. For a 3D scene, `tick` advances it, `shot` describes the desired view, and `set` places its objects. `draw` paints words or a complete flat picture. Don't hard-code either neighbor.
- **Deck script:** Own navigation, simulation state and how pictures connect. Use stable keys, not indices, across edits. Append only plain, copyable fields to the end of state. Use elapsed time and fixed steps for physics. Presenter previews should show the intended moment immediately without changing the audience's state.
- **Host and SDK:** Leave native fading and the shared generation placeholder to them. Keep glass and controls in `ui`, call `stage.show_ui` once, and gate it on arrival and `!s.nav.waiting`. Don't animate outgoing controls in the slide. Reserve arrows, Space, Return and paging for navigation. Use WASD for games. Focused presenter acceptance stays in the host.

## Design for the second keypress

A destination is not the picture on screen. Suppose the audience is 0.22 seconds into A → B and the presenter presses Right again. The requested slide is C. The next frame should still look like the flight just past A, **not** a frame of B.

With `stage.Nav`, call `step` once per frame. A new target makes `from` the prior **target key** and resets `clock`. Neither `from` nor `fresh()` tells you which picture was visible. Starting every flight at `view_of(from)` snaps to an unvisited slide when interrupted.

Use [Inertia’s director](../../../decks/inertia/direct.blood) as a working example. Its deck-owned `Flight` keeps the last rendered shot, velocity, visible scene key and caption state. Normal flights follow the departing truck. Interruptions copy the displayed frame into a fixed start and coast toward the new live destination. On reversal to the visible scene, tick it once without resetting it. The SDK's `stage.Shot` has C layout so it can be stored in deck state. Other decks still choose their own interruption policy:

1. Track requested destination separately from displayed state. Count each navigation event, including reversals. Replace the pending destination instead of blocking input or queueing every full transition.
2. **Shared world:** Save the actual rendered pose after easing, lift and other offsets. On interruption, start from that pose, preserving velocity where possible. Use a fixed start for each flight, not a start overwritten every frame. Aim toward the new slide's live shot. Include lens, framing, focus, split-screen layout and visible layers. Don't drop the still-visible scene or flash an intermediate title. Don't add a cube transition.
3. **Other transitions:** Continue from current blend weights or reverse a reversible effect. For an effect that cannot redirect, composite from the current picture, excluding native UI. If a snapshot isn't available, finish a short safe segment and transition straight to the latest destination. Keep the choice in the script, not in a global host camera.
4. Settle exactly on the destination. Call `arrive()` only for the active trip. Check that the title, notes, controls and actual scene agree. A direct jump, a newly inserted slide and a reversal must work without assuming a particular neighbor.

## Author for the room

Inspect a full slide before polishing a close-up. Check a character's silhouette, eyes, contact with surfaces and contrast from the angles the audience actually sees. Compare matched frames before changing models. Try framing, a local fill light and material adjustments before paying for assets. Preserve named GLB parts, coordinate conventions, pivots and moving components. Keep simulation behavior independent of artwork. Use shader references for ideas, not as drop-in GLSL in Metal.

For a plain white studio, see `world` in [Circular's world.blood](../../../decks/circular/world.blood). Tone mapping turns ordinary white into grey and strong light washes colours out, so keep the lights modest and give the sky colours above 1. Fog that starts near the subject has the same washed-out look. White parts vanish on white paper, so give every silhouette a coloured edge.

Known issue: a shape from `Space.mesh` casts a shadow but can't be seen. Its triangles face away from the camera and are culled. List corners anticlockwise as seen from outside, and reverse the order around the tube or strip if it is missing. Check with one close `./stage shot`.

For dark patches on flat painted panels, try the same frame with the model’s `casts: false` in a scratch copy. In Inertia’s `go stop, wait 2` the dark wedge on the truck door remained without shadows. The wheel arch cut had smoothed its inward normals across the door. Keep those faces planar and flat shaded in `models/make.py`, then check the exported truck from the side with and without the badge. The handle and mirror should still cast small shadows.

For soft materials, check Inertia’s opening and braking slides in the exported player. A point light combined with transmission and clearcoat used to make Duck a silhouette. Verify that Duck stays yellow when braking and the truck keeps its highlights. The physics test alone cannot catch this.

Models and meshes cast sun shadows by default. If a shadow is missing, check for `casts: false` on each part and check that the object and its shadow fall inside `World.reach` around `focus`. Inertia's flowers used to opt out on both the model and the separate leaf mesh. Check the white flowers on the right of the opening drive at one second. Shadows can look blocky when the light covers too large a region. Move closer and widen the lens to keep the framing, as `view` in [Respiration's world.blood](../../../decks/respiration/world.blood) does. Use `casts: false` for deliberate exceptions like floating labels. If a shadow stays behind when an object moves, repeat the same shot with `STAGE_SHADOW_CACHE=0`. The images should match. `STAGE_SHADOW_STATS=1` reports which maps Stage reused, and `./tools/check-renderer.sh` compares the truck before, during and after braking against a full redraw.

When a slider moves scenery, such as the sun in Respiration's `day`, take a picture at both ends and at several values between. Its moon used to cross the copy only around 20:30, which the opening picture never showed.

Fonts chosen by name may lack subscript characters, so CO₂ falls back to another typeface. Set the digits smaller and lower in the same font, as `words` in [Respiration's type.blood](../../../decks/respiration/type.blood) does.

Work out values that need `g` before a call that takes `mut g` and a closure.

## Shared 3D renderer

Start with `g.scene` or `g.scene_card` and [stage.World](../../../sdk/scene.blood). The engine provides automatic quality, jittered temporal antialiasing, per-view history and ordinary shadows. The script owns the camera, scene time and objects. Keep object submission order stable so motion vectors can follow each mesh. Keep type and controls outside the 3D pass.

Choose extras only where they help. Use `crease: 0.8` for contact with the floor, `contact_shadows: true` for short shadow rays or `near_shadows: true` for finer shadows around the focus point. `Camera.blur` controls depth of field. Leave `bloom`, `shutter`, `grain`, `shafts` and `film` off for most diagrams. See [rendering costs and presets](../../../docs/rendering.md). A normal talk uses `stage.Gfx.new(in)`. A heavy one can set `stage.Gfx.new(in, render_cost: 2.0)`. Use a constant from 0.5 to 4. Auto uses it to seed the initial tier and then measures the GPU.

[Coast](../../../decks/coast/direct.blood) uses the same scene API with optional [procedural geometry](../../../decks/coast/beach.blood), a controllable clock and HDR lighting. Its source is included. Bake the ignored `gpu/assets.stagepack` as described in [Coast’s instructions](../../../decks/coast/README.md). Regular decks need no pack. For a standalone HDR sky use `tools/gpu/probes.py` and `World.probe`.

For a blank procedural scene, check the GPU log and the deck’s pack. A Blood build cannot validate WGSL. Run `python3 tools/gpu/bindings.py --write` and test both `./stage shot decks/coast /tmp/coast.png "wait 2"` and `./stage web decks/coast`. Check all three cameras and both skies. A binding type mismatch between vertex and fragment stages occurred when reading the probe texture dimensions from a vertex shader that needed only an index. Read the index from view uniforms and sample the filtered texture in the fragment stage.

When the grass or road shows diagonal stripes, inspect Inertia’s opening slide. A periodic wave in `mottle` used to create visible bands. Keep the grain nonperiodic and compare the surface during motion and in a still.

Long trails behind stationary bushes and flowers on a moving camera used to come from counting the lawn mesh's recentering as ground motion. `s.lawn` and `s.meadow` handle this automatically. Set `recentered: true` on the material of a stationary floor that follows the camera horizontally. Leave it off for moving platforms. To check temporal history on Mac or Linux, use one sample per picture and draw consecutive frames. A single settled shot hides the trails. Check the grass behind the left bush and right flowers in `drive.png`.

```sh
out=$(mktemp -d /tmp/stage-drive.XXXXXX) || exit 1
steps="wait 0.5"
for i in $(seq 1 29); do steps="$steps, snap $out/frame.png, wait 0.017"; done
STAGE_SHOT_SAMPLES=1 ./stage shot decks/inertia "$out/drive.png" "$steps"
```

If the truck itself looks smeared, repeat the sequence starting with `steps="go stop, wait 2, use brake, wait 0.1"` and inspect the rear wheel. Temporal antialiasing used to carry old colours through motion even with the default `shutter: 0`. Now it fades out over half a pixel of motion per frame. Keep `shutter` at zero for sharp motion. `./tools/check-renderer.sh` compares the same moving view after red and green panels. Both final frames should be identical.

For pale tracks behind the truck as the camera settles overhead, start with `steps="go guess, wait 2.5, use left, wait 2.68"` and run 50 iterations. Repeat from 4.65 seconds for 60 iterations to inspect the bend. The exposed road barely moves, so a speed check alone kept colours from the tailgate and shadow. The renderer now checks depth even at zero speed and rejects stale lighting. The renderer probe also checks that a newly uncovered surface and a patch that goes dark turn black on the next render. Restart the native player after changing WGSL.

The browser is stricter than the Mac player, so a shader that works in `shot` can still fail there. Known cases:

- `'textureSample' must only be called from uniform control flow`: a derivative (`textureSample`, `fwidth`, `dpdx`) sits in a branch or after an early `return`. Take it before the branch, or use `textureSampleLevel`.
- A pipeline fails with too many sampled textures: a fragment stage may read 16. Reuse one that is already bound.
- `set`, `cast` and `from` are reserved words in WGSL.

If grass casts smudges or no shadow at all, look at the dunes from close up. A blade is a few millimetres wide, so a shadow map with centimetre texels loses it, and a search for blockers that finds none must still compare depths before it calls the ground lit. Widen each blade to about one texel of the tile it is drawn into. If shadows are sharp but pale, check the `sun share` that `tools/coast/pack.py` prints: a clear day is about 0.8. A dark fuzzy rim behind thin blades means `grounded` takes them for thick objects.

If leaves look like plastic, compare them with the scan before changing the light: one roughness and one tint for the whole plant is the usual cause. If a breaker loses its curl after the surf solver changes, repack. `tools/coast/pack.py` prints the path of all three fronts and stops if it cannot find them. To look at a curl, put the camera low in the water and check a second of motion as well as a still.

If the renderer stops right after naming the GPU, with exit code 4, the asset pack did not load. Its unpacked size may not pass 256 MiB, a limit set in both `engine/native/gpu.c` and `web/gpu.js`. If ground or sea turns transparent after a mesh gets finer, give its `p.draw` in `decks/coast/beach.blood` the new vertex count. To judge the sand without a full render, run `tools/coast/beach.py OUT.png`.

In `decks/coast` a slide only moves the camera. Do not set the light, clock, aircraft or quality when a slide is `fresh`: the presenter controls those, and a picture script has to press L or R itself.

If Auto stays blurry, replay a loaded shot and inspect the shading scale and the output size independently. [Auto](../../../engine/quality.blood) is shared between native and web scenes. A lower shading scale can still feed a full-size history and output. On a dense display the live Low and Medium presets shade a fixed grid of about 2.10 and 3.15 million pixels respectively, or 76% per axis if that is larger. High and `./stage shot` shade every output pixel. The old controller shrank the finished picture whenever it changed detail. Compare grass, propeller struts and wave edges after 24 frames. Seek, switch light and resize to check that old history is discarded. Restart `./stage web` after editing the player, which copies `web/*.js` on startup.

If shallow sand turns slate blue, the water surface is in the shadow map and is shading its own bed. Light the bed from just above the water. If a reflection breaks into dots while it moves, average it over the slopes in the pixel. To investigate a hard band on the fuselage, switch to Wake at sunset and replay through 4.8 seconds. Opaque alpha of exactly 1 means zero direct sunlight. Treating it as wet sand used to subtract sunlight twice at the shadow edge.

For Coast pacing, keep the audience window visible, wait 20 seconds **after** the scene first displays, then press R. Save stderr from `STAGE_FRAME_STATS=trace ./stage present decks/coast` and run `python3 tools/coast/flybys.py <trace-file>` after a full replay. When testing Low Power Mode check that the trace uses a 33.33 ms budget at 30 fps. A stale 16.67 ms budget can cause unnecessary output reductions. Compare several matching replays with the same view, lighting and output size. Check presentation gaps, simulation steps and GPU cost during the pass. Zero presentation timestamps are unshown frames. A covered window, another active renderer or a paused scene gives misleading results. A browser pane can cap even a blank page at 30 fps.

### Photoreal scenes

[Inertia in a forest](../../../decks/inertia_real/README.md) is the reference. The [rendering guide](../../../docs/rendering.md#photoreal-scenes) lists the settings. Render a still after every change of light or material and look at it at full size. `STAGE_SHOT_SAMPLES=4` is enough to judge light, and 24 to judge grain, edges and thin grass.

What decides whether a scene looks real, in the order to check it:

1. **Shade.** A subject that is evenly bright looks as if it were lit by magic. Under trees use `canopy` around 0.9 and let the shade go dark. Leave gaps in the wood so the sun draws patches on the ground.
2. **Exposure.** If paint turns flat pink or salmon in the sun, it is clipping. Lower `exposure` before you change its color. Real paint, rubber and wood are darker than they look: a red car is about `[.24, .01, .01]` linear.
3. **Reflections.** A blue or white rim around a car under trees means it reflects open sky. Turn on `surroundings`.
4. **Haze.** Light in the air belongs between distant trunks. If it lies over the foreground, or over the shade in a view from above, reduce `fog`.
5. **Text.** Words over a bright sky need shade behind them. `shade` in [course.blood](../../../decks/inertia_real/course.blood) lays a diagonal gradient from the top left.

Known problems and their causes:

- **Ground, ice or snow is almost black, or shines like a rough mirror.** It is shaded as metal, or its normal map leans. glTF's metal factor defaults to 1, so the metal map must reach the shader. To tell, write `m.metal` or `n*.5+.5` to the color at the end of `physical` in [physical.wgsl](../../../engine/shaders/physical.wgsl), take a one-sample shot and restore the file. Some scans store normals with a color curve. `level` in [ground.py](../../../tools/inertia_real/ground.py) straightens them, and a level surface should average (128, 128, 250).
- **Grain on the road or in mist during motion.** Repeat the one-sample drive check above with `decks/inertia_real`. Inspect the gravel behind the rear wheel and the light between trunks. Four random canopy taps per pixel used to speckle the road when motion discarded history. The renderer now shares a world-space shade grid and filters nearby mist rays within the frame. Leave `grain` off while diagnosing lighting.
- **Shadows jump as the camera turns or flies.** Watch the opening drive and the halfway point of the flight to Stop. Keep offscreen trees whose shadows reach the foreground. At this sun angle a 25 m tree can cast a 50 m shadow. Interpolate `focus` and `reach` with the shot. Switching endpoints halfway used to move the whole shadow map in a single frame.
- **Bright flecks or repeated leaf shadows after Auto drops to Low.** In `./stage present decks/inertia_real`, vote Right on the left turn. Inspect the grass by Duck and the gravel past the tailgate when the camera settles. Compare Low and High in the Quality menu, then restore Deck Default. An ordinary `shot` uses High for Auto and misses the Low issue. A tier change clears history. If the streaks persist on a single Low frame, check the shadow filter. Gaps between leaves used to switch soft shade to a single sunlight sample, and sparse samples repeated the same leaf edges across the smaller map. Keep the Low canopy filter continuous across neighbouring texels. The truck’s shadow should stay solid where it overlaps the trees.
- **Straight lines through grass during the climb.** In the macOS Quality menu, choose Low, open the forest deck’s left turn, vote Left and watch the clearing beside the bend as the camera rises. Repeat at Medium and High, then restore Deck Default. The old layout used High’s instance count at every tier and could run out partway through a row. Each layer now covers the full field. Keep the tile counts in `stage_plan` and `meadowBlade` in sync. Trees should keep detailed crowns as the camera passes them.
- **A ring or disc on the ground, seen from above.** Something local has an edge. Switch off `canopy`, `crease`, `shafts` and `surroundings` in turn and multiply the picture by 2.5 to see it. The reflections used to end at a 12 m ball. Any correction around `focus` must fade out before its limit.
- **Bolts, handles or dust stay behind when a part is hidden.** They belong to another mesh of the source model. See `loose_above` in [truck.py](../../../tools/inertia_real/truck.py), and check each part on its own.
- **A slide goes missing and an old PNG stays.** One wrong path or part name in `s.model` drops the whole scene. Delete the PNG before a shot, and read the log.
- **Distant trees turn red with their leaves.** In the last level of detail the wood is part of the crown's picture. Give it a picture of its own, as `turns` in [trees.py](../../../tools/inertia_real/trees.py) does.
- **Foliage looks grey from above.** A card stands for many leaves, so it must shine less than one leaf. Compare it with the shine turned off before you make the texture brighter.
- **A shader function or variable is defined twice.** All files in `engine/shaders` and a deck's `gpu` folder form one module. Search for a name before adding it.

After changing a scan or its script, rebuild the model and check its size. Keep downloaded sources out of Git, pin their checksums in `sources.json`, and record the author and license in the deck's README. Material under CC BY needs credit there.

## Typeset equations

Write one `name = LaTeX` line per formula in the deck's `equations.tex`. Use `\term{key}{...}` for each independently animated piece. Repeating a key gives each occurrence its own stroke. Avoid nested terms. Run `npm ci --prefix tools/latex` once, then `node tools/latex/build.mjs decks/<name>` after TeX edits. Keep the generated `equations.blood` and `equations/` masks with the deck. Editing TeX alone leaves the previous rendering in use.

Use `g.latex(x, y, eq_name(), size: 72.0, terms: [stage.Term { name: "key", cancel: t }])` and drive `t` from 0 to 1. For plain text, move or fade a group and draw `g.cancel` over the desired box. Check [the worked example](../../../decks/calculus/slides/rule.blood) with `./stage shot decks/calculus /tmp/rule.png "go rule, wait 1, use algebra 0.65, wait 0.1"`. Inspect both pairs of strikes, then scrub back to zero to check reversibility. Use the completed state for previews.

## Insert during a talk

Check the latest `slide.sdk`. For a variation use `propose` with a fresh key, `recipe` and the advertised integer `args`. For a custom slide, read the deck sources listed in `sdk.helpers` and send complete `files` using any combination of deck helpers and Stage. With no catalog, use `files` as usual. Both paths compile in the background.

When authoring a deck, put reusable interactions in named Blood helpers. Expose likely audience questions through an optional [agent.json](../../../decks/inertia/agent.json) and [templates](../../../decks/inertia/recipes). Check a recipe through the socket as well as a hand-written proposal. A regular deck build skips templates.

For variants sharing simulation state, give their `stage.Scene` values the same nonzero `site` and handle it in the deck director. Inertia saves the camera and draws and advances only the new run. Switching straight from Stop to a braking variant after four seconds used to show an empty road because the truck reset to the origin. Preserve the truck's position and check frames one step apart across the switch. Check replay with both zero and maximum grip, then return to the original.

For a normal edit, add one `<key>_slide()` entry to the order function and a file under `slides/` (use underscores for hyphens in function names). For a live proposal, **omit the order file**. Supply acceptable predecessor keys in `after` and only use assets already present. See the [protocol](../../../docs/agent-protocol.md).

- Clarification: build first, then `propose`.
- Immediate visual: `offer`, wait for `wanted`, send truthful `progress`, then `propose` with the same ID. Let the shared curtain handle waiting. Check both completion in place and skipping past it, which should cause a new suggestion when ready.

## Shared physics and web playback

Use [Stage physics](../../../sdk/physics.blood) on desktop and the web. The seven physics examples use it without a package marker. For scene-based decks call `stage.step_physics` after controls. It dispatches the optional `scene.physics` once per active site, outside camera and layer passes. Read `in.motion` during `tick`, then submit `g.simulation(key, dt)` and one `g.body` or `g.rail_body` per stable body key per step. Omitted bodies and worlds retire. Set `reset` for one frame to respawn. Previews use still poses. The engine advances at 120 Hz after layout retries and returns up to 32 poses, including named recordings. Use upright boxes and cylinders for yaw motion and spheres for rolling. See Inertia’s `vehicle`, `push_physics` and `above_physics`.

- For constant acceleration with a time slider, append one `stage.Trajectory` per independent clock. Call `sample` in the tick with absolute clip time, then `submit` once with the same key. A seek or an edit to initial conditions seeds a new pose. During playback display prediction covers only the interval since the last physics pose. Check Kinematics’ Fall at 2 s after scrubbing backwards. The ball should be at 19.6 m with zero vertical velocity.
- Use a kinematic body with `spin` in radians per second for a motor. Keep passengers dynamic from the start. Set initial velocity, yaw and spin together on a moving surface. For a flat footprint use a cylinder with `radius` and `height`, `static_friction` for grip and `friction` for sliding. Draw the returned `Motion.yaw()`. Sliding friction alone let Circular’s outer bag creep at 13 rpm. Switching bodies at slip froze its rotation. Run Grip at 13, 14, 16 and 22 rpm. The bags should leave in order from the outside in and keep spinning in flight.
- On a fixed flat road, `wheels: true` lets an upright box roll along local Z. Steering sets the yaw rate and lateral friction bends its path. For a fixed anchor use `tether: .Some(stage.Tether { anchor, length })`. To cut the rope mid-step, set `release_after` in seconds within that step, then omit the tether. Keep the body key so momentum carries it along the tangent. See Circular’s Turn and Snap.
- Use `g.rail` for a continuous frictionless XY surface. Only rail worlds run at 1920 Hz. For a cart use `g.rail_body` with one to six local `stage.rail_point(x, y, radius)` discs for wheels and bodywork. Set the radius of gyration about the centre of mass. Draw the centre and `Motion.angle_xy()` directly. A single ball with scripted pitch froze the cart at takeoff. At a crossing, overlap the profiles until both axles clear the join. Use wheel clearance for captions only. On Circular’s Loop, check that the cart keeps rotating after release from 5 m, falls at 6 m and clears at 6.5 m at both 30 and 120 fps.
- On Kinematics’ Finish, pitching the car along its velocity and snapping it to a predicted landing hid collisions with the ramp edge. Build the rail from the same surface as the model. Check that the car spins freely across the gap, meets the slope on its wheels and settles level. On Respiration’s Tally, press Pour again and check that 2, 2 and 26 beads settle in their respective jars.
- Keep the lesson’s mathematical reference curves separate from physical motion. For example, Lensing advances the tracer along a computed light ray. Use `attraction` for Newtonian orbits like Circular’s satellite.

- On the opening drive, a 50 ms frame around 5.4 seconds used to eject Duck through the tailgate. Resetting the world at the road loop combined a new truck pose with the previous Duck pose. Keep the driven target for display alongside the returned motion. When scenery wraps, pass the same translation to `g.simulation` via `shift` to move the existing bodies and their targets together. Use the simulated orientation directly at rail impacts. The web test crosses two seams and checks both rails, height, heading and forward speed.
- If Duck suddenly speeds up on landing, run Brake through the final slide to rest. Height-based changes to playback caused this jump. Use the same scaled delta for the driven surface and its world through the entire impact. At high refresh rates a display frame can span zero fixed ticks. The engine interpolates driven targets to the last fixed tick. Check with `blood test`.
- On Inertia’s turn slide, vote Left and watch the front wheels and Duck through touchdown. A constant-radius bend snapped directly to full steering, and a low camera made the projected velocity swing as Duck fell. Use `eased_bend` for gradual steering, settle the camera before showing the arrow and pass the previous centre of Duck to `g.project_direction`. Both positions use the current camera. After a zero-time reload the positions can coincide, so the helper falls back to the perspective tangent of velocity. Pair the truck pose with the matching physics sample. Duck used to lag because a locked sphere had no torsional friction and the model faced its velocity. Use a flat cylinder with friction and unwrap `Motion.yaw()` for replay. Ground contact can transfer spin. After takeoff the heading keeps changing while travel stays straight. Test a slow turn in Game and a Left vote at 60 Hz. Rotation should advance smoothly even between physics ticks. `tools/check-web.mjs` projects the model independently and compares each arrow with the following frame’s displacement. It also checks replay with and without rails and both driving outcomes.

### Motion diagrams and plots

- Read [Motion diagrams](../../../docs/motion.md) for examples. Use `g.vector` for canvas vectors and `s.vector` with `stage.marker(color)` for a world arrow. Pass a magnitude scale or a fixed length for direction alone. At zero velocity the arrow should disappear. Check the vertical component on Kinematics’ Split at 1.5 s and gravity alone on Fall at 2 s. Scrub to 2.94 s on Split and 3.91 s on Fall. A downward arrow from the ball used to disappear into the ground just before landing. Set `anchor: .Tip` for the downward component and keep its label at the upper end.
- Use `stage.play(mut time, mut playing, dt, end)` once per tick. Pair `g.play_button` in `ui` with `stage.toggle_play` to start, pause and replay. A graph or slider seek should pause the clock. On Calculus’ Drive, play to the end and press Play to restart from zero. Use `stage.play(mut time, mut playing, dt, end, .Loop)` for a repeating clock. On Respiration’s Day, pick noon on the graph and check the time slider. Pick midnight at the far right, then play through the wrap.
- In a transformed overlay pass the original canvas rectangle to `g.project` or `g.project_direction`. Skip anchors with negative depth. For dragging use `g.local` in the drawing group, `Plot.pick` for a graph or `Camera.plane` for a world surface. Scrub all three rows on Kinematics’ Graphs across 3 s and 6 s. The car, dots, time slider and readouts must agree. Check narrow screens where the graph and controls have different origins.
- For measured motion append a `stage.Trail` initialized with `stage.Trail.EMPTY`. A struct literal in a deck cannot initialize its private fields. Record once in the tick with the clock of the returned pose. Duplicate times pause, backwards times reset and long frames interpolate. Clear on respawn and translate by the world shift on a wrap. Draw `s.trail` or `g.trail` repeatedly without recording again. The ring holds 128 complete marks and the current tip. Use `stage.crossings` for a smaller existing array.
- Rebuilding a run from a theoretical curve can show motion that never happened. Launch Circular’s Orbit at 7.6 km/s and launch again halfway round. The old grey trail must end at the interruption. Check a full lap too. The trace should stop at one revolution even if the last tick crossed the launch line. Use a reference path for the thumbnail, which has no history. In a seekable replay use `stage.trace` on the recorded data. For constant acceleration use `Trajectory.trail`. Check Inertia’s Above at 1.95 s, 0 s and 1.95 s with both rail settings.
- A missing condensed font can widen a heading across a graph or hide the ball in Fall at 2 s. `g.fit_text` uses the player's measured width and preserves the line breaks. Inspect the heading and y-axis on Graphs, both readouts on Acceleration, the distance plots in both Calculus decks and the Respiration title and recap with a fallback font. Leave clear space between the end of ‘respiration’ and the soil, and between the Nucleus label and the heading in the whole-cell view.

### Playback checks

Run `./stage web decks/<name>` for live edits. In a scratch copy, set a slider, then insert a slide into `order.blood` while leaving the current key intact. Check that the count updates, the slider stays put and Next reaches the new slide. An incomplete build should leave the old presentation running. Append state fields only. Browser slides use the same commands with shadcn controls, Canvas text, WebGPU for 3D and WebGL 2 for custom slide effects. Check line wraps, button hit targets and panels in a browser. For shader code use the common math subset in [the web guide](../../../README.md#run-a-deck-in-a-browser). GLSL rejects implicit vector initialization and integer loop indices multiplied by floats. Use explicit constructors and `float(i)`. Check Lensing and Calculus Forge after changing shader translation.

After SDK or host changes, run `./tools/check-physics.sh`. It exports all seven physics examples and drives the compiled Blood decks and physics engine, including a reload mid-push on Inertia and the motion checks above. Also run `./tools/portability/check.sh` to compare native and WebAssembly poses, commands and text across all eight decks on macOS or Linux. This comparison needs no display or Coast asset pack. If changing the wire format update `sdk/`, `host/native/stage.h`, the Blood engine and its device adapters, `web/deck.js` and the layout check in `tools/web.py` together.

## Verify in motion

Run `blood check`, `blood test` and `./stage check decks/<name>`. Render with `./stage shot`, read the logs for `slide trapped`, missing assets and shader errors, and inspect the saved pictures. A zero exit code alone is insufficient. A wrong `use` name used to be silently ignored. Both `shot` and `run` now fail if the control is absent or disabled. Inspect the key with `./stage inspect decks/inertia "go stop, step 120" --path controls` and check the picture changed.

[Headless rehearsal](../../../docs/rehearsal.md) runs the compiled deck and its solver. Use `./stage run decks/inertia "go stop, until visible.brake == true, use brake, until stop.duck.off == true, inspect stop.duck" --record /tmp/test.json` with a fresh filename and `./stage replay decks/inertia /tmp/test.json` to find the first divergent frame. Use `./stage validate DECK KEY` before proposing. Live proposals automatically rehearse the merged library with a preview and two aspect ratios. Include an optional `checks` array of actions to exercise new controls. A failed check returns `build_failed` before the suggestion is shown. Check approximate text and overlap warnings in a real shot.

Root Blood commands load every deck in `workspace.blood`. If they report missing names in an unfinished sibling deck, use `./stage check decks/<name>` for the deck you're editing. `./stage` builds the player with only `host` and `sdk`. To check that isolation, omit a slide function in a scratch deck and verify that Inertia still launches while checking the scratch deck reports the missing function.

If a deck build reports a `package.lock` ref pin mismatch after a Blood upgrade, check `blood --version` in the temporary workspace as well as the repository root. Both must select the pinned compiler (currently 0.0.22). Keep generated workspaces in `stage`, `tools/build-deck.sh`, `tools/web.py`, `tools/package.sh` and `tools/portability/check.sh` in sync. Verify both `./stage check decks/inertia` and `./stage export decks/inertia --web`. The release workflow repeats the export with each packaged CLI.

Use `./stage` for macOS, Linux and web playback. Run `./tools/check-renderer.sh` and inspect the saved Inertia frames. Linux needs ImageMagick for the pixel checks. Check the Brake button and mass slider in `./stage present decks/inertia`. The log line `stage: WebGPU rendered` confirms the first 3D scene. AppKit and Metal handle the Mac windows, controls, 2D layers and custom slide shaders.

On [Linux](../../../docs/linux.md), `./stage shot` runs headlessly through Cairo, Pango and wgpu-native. Use `STAGE_SHOT_SAMPLES=2` for quick checks on software Vulkan and the default 24 samples for the final inspection. Test custom effects with EGL as well as the browser. Use `python3 tools/check-linux.py --headless` for PNGs and `python3 tools/check-linux.py` for GTK on a private Xvfb display. If a 3D shot reports no Vulkan adapter, check the GPU driver or install Mesa’s software Vulkan driver. Falling back to the OpenGL ES backend used to fail on the scene shader’s depth texture loads. The native 3D player now requires Vulkan. Custom `g.shader` effects still use EGL.

Two Linux regressions are covered by the GTK check. Click a switch and segments in the dark row of `tools/controls` and compare all three rows. Applying programmatic widget updates as user events used to restore an old switch value or highlight multiple segments. Guard setters and keep the pending edit until the deck reflects it. Also inspect the actual presenter in a live 3D scene. With Mesa software rendering it could stay blank despite a valid `STAGE_WINDOW_PNG` because a busy timer starved redraws. The frame timer now runs at a lower priority than GDK redraws.

On Linux, compare the three answers in Inertia’s `go guess, wait 2.5` and the tabs in Respiration’s `go cell, wait 2.5, use cell-part 2, wait 2`. Sampling the background under each bare button separately made the last answer look selected. A faint fill could also hide dark letters where the button spanned a road and grass. The adapter now gives equal choices in a row a common tone and backs the text with a stronger fill. The headless Linux check measures contrast and tone across the three answers.

Circular’s `pulls` slide once lost the last inset because the native renderer reserved only four camera outputs per view. The renderer check also draws this slide. Inspect `pulls.png` for all four cards and check the log for `scene render failed`. Keep independent output slots for the audience and presenter previews.

For stutter on macOS, run `STAGE_FRAME_STATS=1 ./stage present decks/inertia` with both windows visible. Watch the display p95 and longest gap as the camera flies from slide 3 into the split on slide 4 and back out. Compare runs at the same display refresh rate and scene scale. Presenter thumbnails used to repeat the audience's 3D work and replace its text rasters. The live mirror now reuses the audience's scene and layer textures. Check both halves of its preview and the independently drawn Next slide. A moving card can reuse a nearby texture size, but projection and visibility must always follow the card. Check the exact settled image with `./stage shot`.

Recording the whole turn in one frame also stalled the approach. Inertia now submits up to six 60 Hz targets per frame and keeps a separate completed recording for each rail setting. `tools/check-web.mjs` checks the batch size, scrubbing, switching sides twice and the compact browser command stream.

A scene with a slide panel used to switch the whole view to the old 3D renderer, and embedded model textures went missing. The rendering check draws a changing, partially transparent layer next to a GLB with an embedded color map. Check that the panel changes on the same frame, survives resizing and shows no dark fringe. Keep panel conversion ahead of the WebGPU draw on the shared queue. Embed PNG or JPEG base color textures with matching UV sets in the GLB.

The web player could keep showing the first panel frame because the material still referenced the old GPU texture. Update the bound texture in place and replace the handle when the size changes. To check this in a browser, run `./stage web <output-folder>/probe --port 8769` using the folder printed by `./tools/check-renderer.sh`. The top of the panel should change from red to green. Press 1 for red, 2 for green after resizing and 3 to recenter.

On the opening drive and during the turn, scenery could vanish while still inside the frame. A centered visibility test missed objects brought into view by `Camera.shift`. Keep visibility aligned with the camera’s actual clip matrix on both platforms. The same probe checks a white marker near the left edge in `left.png` and near the right edge in `right.png`. Check those edges in the browser with 1 and 2 as well.

### Glass and native controls

A control whose centre is over a `g.glass` panel belongs to that panel and is light or dark with it. The Mac app puts it inside the panel's `contentView`, which is Apple's rule for glass. Controls used to sit beside the panel, so a dark panel carried black labels and pale buttons. A control straight on the picture goes by how bright the picture is there, on the Mac and the web. So don't draw a card behind controls: use `g.glass`, and say `dark: false` when the deck wants light panels.

- `g.segments` fills the choice with the accent, or with `tint:`. Give it the deck's button color so the two agree. Pass `tabs: true` when it switches between views, which is macOS's Liquid Glass tab style.
- Controls fill the rectangle they are given, and words too long for one are set smaller rather than cut off. If a label looks small or a button's label takes two lines, widen the control.
- After changing controls, run [`tools/controls`](../../../tools/controls/deck.blood) with `present` and `web`. It shows each kind on a dark panel, a light panel and the bare picture. 1, 2 and 3 change the background and H hides the panels. `STAGE_WINDOW_PNG=/tmp/live.png ./stage present tools/controls --background` keeps a picture of the real window, glass included, once a second and without permission to record the screen.
- A switch used to cut its glass animation short. The frame that takes an edit still declares the old value, and the host wrote that back, so one click set the switch three times. The host now leaves a control alone while it is held and on the frame that takes its edit. To check, count the calls to `setState:` for one click: there should be one. A click under about 0.1 s only half lifts the glass, and on a panel the track changes color at once. A plain `NSSwitch` does both.
- Buttons only changed color when pressed, without glass's swell and glow, and their symbols looked soft. Both came from magnifying them by shrinking their bounds, as the other controls are. AppKit then drops the press effect, mostly on buttons without a symbol, and draws a symbol at its small size. Buttons now keep their natural scale and get larger type. To check, hold a button without a symbol for a third of a second on a panel and on the picture. Light should spread from the pointer, the edge should move out a little, and both should take about half a second to settle.
- On macOS 27, `NSSlider` misjudges the pointer when its bounds are magnified. `StageSlider` overrides `mouseDown:` to keep the older tracking. Drag one and check that the knob stays under the pointer.
- The web controls are shadcn components in [`web/controls`](../../../web/controls), from preset `b1aIcEagM`. Leave `src/components/ui` as generated and put Stage's own look in `src/stage.css`. Run `npm install` and `npm run build` there after a change and commit `web/controls.js` and `web/controls.css`, since playing a deck does not need Node. A symbol with no drawing logs a warning: add it to `src/symbols.tsx`.
- In the browser, the 3D canvas reads as black except in an animation callback after the engine's own. That once put white labels on a pale scene. `judge` in [art.js](../../../web/art.js) reads it there. Check Respiration's second slide.

Check stepped sliders in the live player. On Inertia's Push slide, drag the gold duck slider less than half a step, pause with the button down, then reverse. The thumb should follow the pointer and settle once on release. The host used to write the last rounded value during tracking because AppKit returns between drag events. Keep the native slider in control through the last input event. Compare rounded values before resetting a simulation, so a small movement within a step leaves the push running. Scripted `use` alone cannot test native dragging.

If controls sit below their card in the window but line up in a 16∶9 shot, resize the audience window to 4∶3. Fitting artwork to the top and controls to the bottom pulls them apart. Use `g.group(g.fit())` for both, or `g.fit(wide(g))` in [Circular’s director](../../../decks/circular/direct.blood) for a design that expands on wider screens. To match a full-canvas 3D view on narrow screens use `cam.zoom(g.fit().scale)`. For a regression check, click the top graph on Kinematics’ Graphs in both window sizes. All three time markers should line up under the pointer and playback should pause.

An empty `g.glass` body used to turn the live slide magenta while `./stage shot` and the presenter thumbnail looked normal. The host now keeps the native glass view and hides the Metal overlay unless the renderer actually painted it. Check an empty panel, then a labeled panel, and let each fade away. Place labels inside the body, as `console` in [Kinematics' type.blood](../../../decks/kinematics/type.blood) does. Words drawn after it sit under the glass. To check without taking over the screen, run `STAGE_WINDOW_PNG=/tmp/live.png ./stage present decks/<name> --background` and look at the picture it keeps.

### Interruptions

Use this interruption probe on Inertia. Adapt the deck, starting slide and timings for other talks:

```sh
out=$(mktemp -d /tmp/stage-skip.XXXXXX) || exit 1
./stage shot decks/inertia "$out/end.png" \
  "wait 1, tap right, wait 0.22, snap $out/before.png, tap right, snap $out/after.png, wait 0.12, snap $out/moving.png, tap left, snap $out/reverse.png, wait 3"
printf 'Inspect frames in %s\n' "$out"
```

Inspect before → after and moving → reverse. Each pair is one simulation frame apart. Look for a teleport, a title popping in, a vanishing object or a flash of controls. The final Inertia frame should settle on slide 2. This visual check complements the director's `blood test` assertions for pose, caption, landing and single-step simulation on reversal. Also try a burst of presses, a long flight and a direct jump. Check real controls and focus in `./stage present decks/<name>`, since offscreen shots use stand-ins.
