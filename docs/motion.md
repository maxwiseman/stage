# Motion diagrams

Stage reads the solver once per step. A slide can use the same pose for the model, an arrow, a trail and a graph in several views. The helpers in [vector.blood](../sdk/vector.blood), [trail.blood](../sdk/trail.blood) and [plot.blood](../sdk/plot.blood) emit ordinary Stage drawing commands. They work in a deck with no physics, too.

## Which motion is being shown?

| Source | Use | Example |
| --- | --- | --- |
| A measured pose, possibly after contact | Keep a `stage.Trail` in state and call `record` in the tick | [Circular’s car](../decks/circular/slides/turn.blood) |
| A recorded run or known function with a scrubber | Rebuild with `stage.trace` at the selected time | [Inertia’s two cameras](../decks/inertia/slides/above.blood) |
| A stretch of constant acceleration | Call `body.trail(every)` on a `stage.Trajectory` | [Kinematics’ throw](../decks/kinematics/slides/split.blood) |
| A graph of a quantity against time | Use `stage.Plot` for drawing and dragging in the same coordinate system | [Three linked graphs](../decks/kinematics/slides/graphs.blood) |

### Vectors in world or screen units

Pass the vector itself. For velocity in metres per second, `scale: 0.4` shows 0.4 seconds of travel at the current velocity. The threshold is in the input units. A positive `length` overrides the scale for a direction indicator. The gap is empty space between the object and the anchored end. By default the arrow starts at the object. Use `anchor: .Tip` to point at it. This keeps downward arrows above the ground just before [a ball lands](../decks/kinematics/slides/fall.blood).

```blood
s.vector(body.at, body.velocity, 0.08, stage.marker(blue), scale: 0.4, threshold: 0.1)
s.vector(body.at, body.acceleration, 0.08, stage.marker(red), scale: 0.35, anchor: .Tip)
g.vector(center, direction, 10.0, blue, length: 120.0, gap: 18.0)
```

Use `s.vector` inside the same 3D group as the model. Use `g.vector` on the 2D canvas, where positive y points down. Both skip zero vectors. `stage.marker` makes a bright material that casts no shadow. Pass any `stage.Mat` for another look.

For an arrow with a fixed screen length, supply a world point and the camera's rectangle in canvas coordinates. `g.project_direction` returns the anchor and a unit direction in the current overlay group. Supplying the previous position of the same point makes the arrow follow measured travel. Both samples use the current camera. A repeated pose uses the projected velocity tangent. A hidden anchor or motion straight along the sightline can yield no arrow.

```blood
if g.project_direction(cam, at, velocity, frame, .Some(previous)) is .Some((p, d)) {
    g.vector(p, d, 10.0, stage.WHITE, gap: 44.0, length: 132.0)
}
```

For labels use `g.project(cam, at, frame)` and skip negative depth. `g.fit_text(x, y, room, words, size: 72.0)` keeps explicit line breaks and scales the text to fit beside the picture using the installed font. For picking, `cam.plane(px, py, frame, at, normal)` intersects a pointer ray with a plane. [Dragging the car](../decks/kinematics/slides/where.blood) fixes the cursor height and picks a point in its lane.

To centre a 1920 × 1080 design, use `g.group(g.fit())` in both the drawing and control passes. The group shrinks on narrow screens. For a 3D scene that covers the canvas, use `cam.zoom(g.fit().scale)` to match that scale without moving the camera. Keep using the full canvas rectangle when projecting into the fitted group. [Circular’s director](../decks/circular/direct.blood) uses `g.fit(wide(g))` so its design can expand on wider screens.

### Record once and draw from any camera

Append these fields at the end of the state. Use a fresh key per experiment.

```blood
pub path: stage.Trail = stage.Trail.EMPTY
pub elapsed: f32 = 0.0
```

In the tick, read the pose from the previous submission. On a new run, clear the path and seed it with the initial position. Keep the clock in simulation seconds. Advance it in the physics callback by the same `dt` submitted to `g.simulation`, including zero when paused.

```blood
if begin {
    st.elapsed = 0.0
    st.path.clear()
    st.path.record(0.0, start, 0.2)
} else if in.motion("demo/car") is .Some(m) {
    st.path.record(st.elapsed, m.at, 0.2)
}
```

Draw in `set`. The radius is in local world units. On a canvas `g.trail` uses the x and y coordinates, with a stroke width or dot diameter in canvas units.

```blood
s.trail(st.path, 0.1, stage.marker(blue), pattern: .Dots, last: 11, fade: 0.85)
```

- Solid lines include the partial interval up to the current pose. Dots appear only at complete marks. Dashes alternate intervals and keep their phase as the oldest samples expire.
- A trail holds 128 marks and a live tip. Choose the interval for the time span you want to keep. Read complete marks oldest first with `path.point(i)` for `i` in `0..path.count`.
- A long frame interpolates the crossings between the two observed poses. It cannot recover a collision that occurred between observations. Choose a solver recording for a replay that needs those details. For a small custom array, [the jump slide](../decks/kinematics/slides/finish.blood) uses `stage.crossings` to get indices and interpolation fractions.
- A backward clock or different spacing starts fresh. Clear explicitly after a teleport. Translate existing samples with `path.shift(delta)` when shifting the simulation origin.
- Any increasing parameter works. [Orbit](../decks/circular/slides/orbit.blood) samples by swept angle to fit a full lap. Only equal **time** intervals show speed through dot spacing.

For a known function, `stage.trace(t, every) { u => position(u) }` samples from zero through time `t` on demand. A trajectory's `reference(u)` gives its analytical constant-acceleration pose. Its `trail` uses that formula for earlier marks and the displayed pose for the tip. None of the drawing calls advances the simulation.

### Play, pause and rewind

Keep the current time and a playing flag in state. For a six-second experiment, call the first line once each tick. Put the button in `ui`. The same action can handle a keyboard shortcut.

```blood
stage.play(mut st.time, mut st.running, in.dt, 6.0)

if g.play_button("play", button, st.running, at_end: st.time >= 6.0, tint: blue) {
    stage.toggle_play(mut st.time, mut st.running, 6.0)
}
```

Playback stops at the end. The next press restarts from zero. Set `label: "Launch"` to change the starting action or omit `at_end` to keep it on replay. For a looping clock, use `stage.play(mut time, mut playing, dt, end, .Loop)`. [Day and night](../decks/respiration/slides/day.blood) wraps the extra fraction of a tick into the next day. On a manual seek, set the time and pause the clock.

### Draw and scrub a graph

```blood
let plot = stage.Plot { x: 900.0, y: 160.0, w: 840.0, h: 500.0, end: 6.0, hi: 36.0 }
let path = plot.curve(96) { t => t * t }
g.trail(path, 6.0, stage.WHITE)
let p = plot.at(st.time, st.time * st.time)
g.circle(p.x, p.y, 10.0, fill: blue)
```

In `ui`, in the same drawing group, use `if plot.pick(g) is .Some(t) { st.time = t }`. A press or drag returns a clamped time. Optional side, top and bottom margins include the labels. `g.local` converts a canvas point to group coordinates for other hit tests. A curve includes both endpoints and at most 127 segments. Draw separate pieces across jumps, as in the acceleration graph.

## What moved out of the decks

The pre-engine checkpoint is `e4c161c`. Inertia moved to shared simulation in `03e4d04` and the other original decks followed in `a993afc`. The Blood engine replaced the earlier Bevy and Avian implementation in `6a536ba`. The later solver work in `415a381` covers grip, tethers and wheel contacts.

| Deck | Earlier work in slide code | Shared today and what stays local |
| --- | --- | --- |
| Inertia | `ride`, `drag` and `wall` resolved sliding and impacts. The deck baked a replay and built dashed paths by hand. | The solver handles contact and recording. The SDK projects travel and traces both recorded paths. The deck chooses the road, cameras and which run to compare. |
| Circular | `grip_step`, `ride_step` and `orbit_step` advanced bags, a cart and a satellite. The deck also normalized arrows and drew ideal conics over live attempts. | The solver handles constraints, rails and attraction. Live traces stop where the actual attempt stopped. Orbital equations remain useful for the lesson and for previews without a history. |
| Kinematics | The deck evaluated throws and scripted the jump with `leap_at`. It sampled paths, flags, components and graph coordinates separately. | Trajectories, wheel contacts, time marks, diagrams and graph picking are shared. The deck chooses launch conditions, ramp profile and which components to explain. |
| Calculus and Calculus Forge | Both evaluated the car's position, stepped curves and inverted the same screen transform to scrub a graph. | Both use a trajectory, plot and shared picking. The worked mathematics, glow, shading and labels belong to the decks. |
| Respiration | Added in `cf372b5` with simulated beads. Labels undid camera and canvas scaling locally. Day and night plotted both curves by hand. | Beads use the solver. Anchors use the shared projection. The graph and slider scrub the same clock. The molecular layouts are specific to the lesson. |
| Lensing and Coast | Ray paths and the procedural seascape have their own equations. | Lensing uses shared motion for its markers and fits its shader and overlays to the same canvas. Its lens model and Coast's wave and camera work stay specialized. Coast is a rendering example outside the seven physics decks. |

Run `./tools/check-physics.sh` for the interactive examples and `./tools/portability/check.sh` for native and WebAssembly parity. Inspect the rendered results as well. Command comparisons cannot reveal a title covering a marker.
