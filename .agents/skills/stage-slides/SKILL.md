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

## Insert during a talk

For a normal edit, add one `<key>_slide()` entry to the order function and a file under `slides/` (use underscores for hyphens in function names). For a live proposal, **omit the order file**. Supply acceptable predecessor keys in `after` and only use assets already present. See the [protocol](../../../docs/agent-protocol.md).

- Clarification: build first, then `propose`.
- Immediate visual: `offer`, wait for `wanted`, send truthful `progress`, then `propose` with the same ID. Let the shared curtain handle waiting. Check both completion in place and skipping past it, which should cause a new suggestion when ready.

## Verify in motion

Run `blood check`, `blood test` and `./stage check decks/<name>`. Render with `./stage shot`, read the logs for `slide trapped`, missing assets and shader errors, and inspect the saved pictures. A zero exit code alone is insufficient.

Root Blood commands load every deck in `workspace.blood`. If they report missing names in an unfinished sibling deck, use `./stage check decks/<name>` for the deck you're editing. Both launchers build the player with only `host` and `sdk`. To check that isolation, omit a slide function in a scratch deck and verify that Inertia still launches while checking the scratch deck reports the missing function.

For the optional Bevy renderer on macOS, run `./tools/check-bevy.sh` and inspect the saved Inertia frames. Repeat the interruption probe with `./stage-bevy` and check the Brake button and mass slider in `./stage-bevy present decks/inertia`. The log line `stage-bevy: rendered` confirms that Bevy rendered the scene. Compare camera framing and motion with `./stage` allowing for differences in lighting and turf.

Check stepped sliders in the live player. On Inertia's Push slide, drag the gold duck slider less than half a step, pause with the button down, then reverse. The thumb should follow the pointer and settle once on release. The host used to write the last rounded value during tracking because AppKit returns between drag events. Keep the native slider in control through the last input event. Compare rounded values before resetting a simulation, so a small movement within a step leaves the push running. Scripted `use` alone cannot test native dragging.

Use this interruption probe on Inertia. Adapt the deck, starting slide and timings for other talks:

```sh
out=$(mktemp -d /tmp/stage-skip.XXXXXX) || exit 1
./stage shot decks/inertia "$out/end.png" \
  "wait 1, tap right, wait 0.22, snap $out/before.png, tap right, snap $out/after.png, wait 0.12, snap $out/moving.png, tap left, snap $out/reverse.png, wait 3"
printf 'Inspect frames in %s\n' "$out"
```

Inspect before → after and moving → reverse. Each pair is one simulation frame apart. Look for a teleport, a title popping in, a vanishing object or a flash of controls. The final Inertia frame should settle on slide 2. This visual check complements the director's `blood test` assertions for pose, caption, landing and single-step simulation on reversal. Also try a burst of presses, a long flight and a direct jump. Check real controls and focus in `./stage present decks/<name>`, since offscreen shots use stand-ins.
