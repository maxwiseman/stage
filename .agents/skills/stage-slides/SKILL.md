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

Use [Avian](../../../sdk/physics.blood) for rigid bodies on the web and both Mac players. Put `// stage: avian` on its own line in `package.blood` to load the engine in the original Mac player. Inertia's director calls the optional `scene.physics` callback after controls for each active scene, once outside camera and layer passes. For other directors, arrange the same call. Read the last pose via `in.motion` during `tick`. Submit `g.simulation(key, dt)` and one `g.body` per stable body key per step. Omitted bodies and worlds retire. Set `reset` for one frame to respawn. Previews use still poses. The engine advances at 120 Hz after layout retries and returns up to 32 poses, including named recordings. See Inertia’s `vehicle`, `push_physics` and `above_physics`.

- On the opening drive, a 50 ms frame around 5.4 seconds used to eject Duck through the tailgate. Resetting the world at the road loop combined a new truck pose with the previous Duck pose. Keep the driven target for display alongside the returned motion. When scenery wraps, pass the same translation to `g.simulation` via `shift` to move the existing bodies and their targets together. Inertia smooths only the visible heading at rail impacts. The web test crosses two seams and checks both rails, height, heading and forward speed.
- If Duck suddenly speeds up on landing, run Brake through the final slide to rest. Height-based changes to playback caused this jump. Use the same scaled delta for the driven surface and its world through the entire impact. At high refresh rates a display frame can span zero fixed ticks. The engine interpolates driven targets to the last fixed tick. Check with `cargo test --locked --manifest-path bevy/Cargo.toml --lib`.
- On Inertia’s turn slide, vote Left and watch the front wheels and Duck through touchdown. A constant-radius bend snapped directly to full steering, and a low camera made the projected velocity swing as Duck fell. Use `eased_bend` for gradual steering, settle the camera before showing the arrow and measure consecutive projected positions at the same point on Duck. Pair the truck pose with the matching Avian sample. Derive Duck’s heading from horizontal motion and hold it at rest. `tools/check-web.mjs` projects the model independently and compares each arrow with the following frame’s displacement. It also checks replay with and without rails and both driving outcomes.

Run `./stage web decks/<name>` for live edits. In a scratch copy, set a slider, then insert a slide into `order.blood` while leaving the current key intact. Check that the count updates, the slider stays put and Next reaches the new slide. An incomplete build should leave the old presentation running. Append state fields only. Browser slides use the same commands with HTML controls, Canvas text and WebGL 2. Check line wraps, button hit targets and panels in a browser. For shader code use the common math subset in [the web guide](../../../README.md#run-a-deck-in-a-browser). GLSL rejects implicit vector initialization and integer loop indices multiplied by floats. Use explicit constructors and `float(i)`. Check Lensing and Calculus Forge after changing shader translation.

After SDK or host changes, run `./stage export decks/inertia --web` and `node tools/check-web.mjs`. The check drives the compiled Blood and Bevy modules through all eight slides, including a reload mid-push. Also run `./tools/portability/check.sh` for native and WebAssembly command parity. If changing the wire format update `sdk/`, `host/native/stage.h`, the Rust consumers, `web/deck.js` and the layout check in `tools/web.py` together.

## Verify in motion

Run `blood check`, `blood test` and `./stage check decks/<name>`. Render with `./stage shot`, read the logs for `slide trapped`, missing assets and shader errors, and inspect the saved pictures. A zero exit code alone is insufficient.

Root Blood commands load every deck in `workspace.blood`. If they report missing names in an unfinished sibling deck, use `./stage check decks/<name>` for the deck you're editing. Both launchers build the player with only `host` and `sdk`. To check that isolation, omit a slide function in a scratch deck and verify that Inertia still launches while checking the scratch deck reports the missing function.

For the optional Bevy renderer on macOS, run `./tools/check-bevy.sh` and inspect the saved Inertia frames. Repeat the interruption probe with `./stage-bevy` and check the Brake button and mass slider in `./stage-bevy present decks/inertia`. The log line `stage-bevy: rendered` confirms that Bevy rendered the scene. Compare camera framing and motion with `./stage` allowing for differences in lighting and turf.

Check stepped sliders in the live player. On Inertia's Push slide, drag the gold duck slider less than half a step, pause with the button down, then reverse. The thumb should follow the pointer and settle once on release. The host used to write the last rounded value during tracking because AppKit returns between drag events. Keep the native slider in control through the last input event. Compare rounded values before resetting a simulation, so a small movement within a step leaves the push running. Scripted `use` alone cannot test native dragging.

Known issue: native sliders and buttons sit a little below the card drawn for them, but only in the live window. `./stage shot` is 16:9 and the window is slightly narrower, so a deck that shrinks words towards the top and `ui` towards the bottom pulls them apart. When a card in `draw` carries controls from `ui`, put both in the same group, as `lift` in [Circular's type.blood](../../../decks/circular/type.blood) does. Check one such slide in a live window.

Known issue: `g.glass` with nothing drawn in its body turns the whole live slide solid magenta, while `./stage shot` and the presenter thumbnail look normal. The host shows its overlay whenever glass exists but only paints it when some glass has content. Draw at least one label inside the body, as `console` in [Kinematics' type.blood](../../../decks/kinematics/type.blood) does. Words drawn after the body also end up under the glass, so put them inside it. To check without taking over the screen, run `./stage present decks/<name> --background` and capture the first window number it prints with `screencapture -x -o -l <number> out.png`.

Use this interruption probe on Inertia. Adapt the deck, starting slide and timings for other talks:

```sh
out=$(mktemp -d /tmp/stage-skip.XXXXXX) || exit 1
./stage shot decks/inertia "$out/end.png" \
  "wait 1, tap right, wait 0.22, snap $out/before.png, tap right, snap $out/after.png, wait 0.12, snap $out/moving.png, tap left, snap $out/reverse.png, wait 3"
printf 'Inspect frames in %s\n' "$out"
```

Inspect before → after and moving → reverse. Each pair is one simulation frame apart. Look for a teleport, a title popping in, a vanishing object or a flash of controls. The final Inertia frame should settle on slide 2. This visual check complements the director's `blood test` assertions for pose, caption, landing and single-step simulation on reversal. Also try a burst of presses, a long flight and a direct jump. Check real controls and focus in `./stage present decks/<name>`, since offscreen shots use stand-ins.
