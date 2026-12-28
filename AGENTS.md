# Writing decks

Read the [Stage Slides skill](.agents/skills/stage-slides/SKILL.md) before creating, editing, reviewing or debugging slides. Keep it up to date in the same change whenever the SDK, deck conventions or verification workflow changes. When you encounter a recurring issue, record the symptom, how to reproduce it, the cause if known, and a prevention or regression check. Update existing guidance rather than appending a work log, and distinguish known issues from verified fixes.

Create an editable deck with `./stage new decks/<name>`. The shared [starter](starter) has `package.blood`, `deck.blood` with a plain `State` and `nav: stage.Nav`, `order.blood` and one file per slide in `slides/`. All decks depend on `stage` (the `sdk/` folder). The worker supplies the entry points in its temporary copy.

For custom transitions, use [Inertia](decks/inertia/deck.blood) as the example. Supplying your own `deck_size`, `deck_init` and `deck_frame` exports opts out of the default director. Keep all three together.

Load the Blood skill before writing Blood. Doc comments in `sdk/*.blood` are the reference for the toolkit.

## How a deck runs

Every frame, the app calls `deck_frame(state, input)` and the deck draws the whole picture again. Nothing is kept except the state struct.

- State is one `@derive(Copy) @repr(C)` struct of plain numbers, bools and fixed arrays. No `str`, `Vec` or pointers.
- The deck owns its place in the talk (`stage.Nav`). The default director cuts to the target slide. A custom director can draw any transition, including a 3D flight. See `decks/inertia/direct.blood`.
- Move things with `g.dt`, never by counting frames. Use Stage physics for rigid bodies. Boxes and cylinders stay upright. Spheres can roll. For side views, `g.rail_body` lets carts pitch and tumble on a `g.rail` profile. The shared engine steps at 120 Hz, or 1920 Hz in worlds with a rail.
- New state goes at the end of the struct. Then a rebuilt deck carries on where it was; any other change to the struct starts every slide afresh.
- When `g.in.preview()` is true, the slide is in a presenter thumbnail. Show its most telling moment.

The canvas is always 1080 units tall and `g.w` wide (1920 at 16:9). In 3D, `+y` is up.

## What there is

| Need | Use |
| --- | --- |
| Shapes, text, SF Symbols, images | `g.rect`, `g.circle`, `g.path`, `g.arrow`, `g.text`, `g.fit_text`, `g.symbol`, `g.image` |
| [Motion diagrams](docs/motion.md) | `g.vector`, `s.vector`, `stage.Trail`, `stage.trace`, `g.trail`, `s.trail`, `stage.Plot` |
| Fitting, annotations and picking | `g.fit`, `cam.zoom`, `g.project`, `g.project_direction`, `g.local`, `cam.plane` |
| Native controls and panels | `g.glass`, `g.button`, `g.main_button`, `g.play_button`, `g.slider`, `g.segments`, `g.toggle` |
| 3D with light, shadow and solid type | `g.scene` with `model`, `block`, `ball`, `can`, `arrow`, `text`, `mesh`, `lawn`, `lamp` |
| [Photoreal scenes](docs/rendering.md#photoreal-scenes) | `World.probe`, `surroundings`, `canopy`, `far_shadows`, `stage.skinned`, `s.meadow`, `Mat.mirror`, `Mat.inside` for glass, wet soil and light through leaves. Examples: `decks/inertia_real`, `decks/respiration_real` |
| A slide as a picture inside 3D | `g.layer`, then `panel` in a scene |
| Custom effects | `g.shader` with Metal source |
| Motion | `stage.play`, `stage.toggle_play`, `stage.span`, `ease_*`, `chase`, `Spring`, and the `motion`, `noise` and `math` packages |

Use the native control or glass before drawing an imitation.

## A slide

A slide is one function, `fn <key>_slide() -> stage.Slide<State>` with `_` for `-`, and one line in `order.blood`:

```
stage.Slide { key: "stop", title: "...", notes: "...", draw: stop_words, ui: .Some(stop_ui),
    scene: .Some(stage.Scene { tick: stop_tick, shot: stop_shot, set: stop_set }) }
```

- `draw` is what goes on top of the 3D world, usually words. Without a `scene` it is the whole picture, background included.
- `scene` is the slide's place in the shared world: `tick` moves things on, `shot` says where the camera stands, `set` puts its things in the world. Do not call `world()` from a slide.
- The default director calls `stage.step_physics` after controls. A custom director must do this once to dispatch the optional `scene.physics` callbacks. Read poses with `in.motion` in `tick`, then submit `g.simulation` and `g.body` or `g.rail_body` declarations once per step outside camera passes. Give each experiment a unique key and apply the same time scale to a driven surface and its world. For seekable constant acceleration use `stage.Trajectory` with `sample` in the tick and `submit` in the physics pass. Run `./tools/check-physics.sh` to check the seven physics examples on the shared Blood solver.
- For live trails append `stage.Trail = stage.Trail.EMPTY` to state. Call `record` once per tick with simulation time. Draw in as many cameras as needed. For a scrubber use `stage.trace` or `Trajectory.trail` to rebuild exactly up to the chosen time.
- A slide never says how it is reached. In Inertia the deck flies the camera from any slide to any other, and one without a `scene` hangs in the sky as a board to fly up to. This is why a slide made during a talk fits in anywhere.
- Give a scene its own spot, away from its neighbours in the running order.

The default director handles the toolkit placeholder for a slide still being made. In a custom director use `s.nav.covered()` and `s.nav.curtain(mut g)` in `deck.blood`.

## Controls go in `ui`

`ui` is the slide's glass and native controls. The default director calls `stage.show_ui` once per frame, for the slide being shown, and says when it is ready for controls.

The app fades each control in when it first appears and out when it is no longer drawn, whatever the picture behind is doing. So do not draw controls inside a transition, move them, or fade them yourself.

Put a control on a panel with `g.glass`, not on a drawn card. It is then light or dark with the panel, and a control straight on the picture suits the picture. Give `g.main_button`, `g.slider` and `g.segments` the same `tint` on a slide. Pass `tabs: true` to `g.segments` when it switches views. Words that don't fit are set smaller.

## Keys

The arrow keys, Space, Return and Page Up and Down always change slides. Steer games with WASD: `g.in.steer()` reads A and D. In the browser, a control someone has tabbed to takes the keys until focus moves on.

## Make 3D look good

- Place real models with `s.model("models/truck.glb", "wheel")` instead of building things from blocks and balls. `decks/inertia/models/make.py` makes this deck's with Blender. Any tool that exports `.glb` works, and a changed file reloads while presenting.
- Give surfaces a reason to look real: `mottle` for ground and roads, `soft` for leaves and rubber, `coat` for car paint.
- `s.lawn` grows grass everywhere except through things marked `bare`.
- Use `g.scene` for every 3D view. Temporal antialiasing and automatic quality are built in. Start with `stage.World {}` and enable [extra effects](docs/rendering.md) selectively. `Camera.blur` around 3 separates a subject from the background, and 20 to 120 gives the shallow focus of a macro lens. Keep `render_cost` at its default unless a whole deck has an unusual GPU workload.
- Keep headlines over sky or open ground, not over trees.
- Prefer one world with a place for each slide, and fly between them.

## Check your work

```sh
./stage check decks/inertia
./stage shot decks/inertia /tmp/a.png "go stop, wait 2, use brake, wait 1"
blood check && blood test
```

`shot` plays the deck off screen on macOS and Linux. Look at the saved picture and read the log. A crash can print `slide trapped`, save the last good picture and still exit with 0. After renderer changes, run `./tools/check-renderer.sh` and `./tools/portability/check.sh` for native and WebAssembly parity. The browser uses WebGPU for 3D. The desktop players use native controls and the same Wasm deck. On [Windows](docs/windows.md) launch `StagePlayer.exe` and open the folder.

Use `./stage build DECK --out NAME.stage` for a read-only presentation. Keep the source deck for edits. Run `python3 tools/check-presentations.py` for the default director, package integrity, replay and compiler-free export. After a wire change run `python3 tools/bindings.py --write` and verify with `python3 tools/bindings.py`. See [architecture](docs/architecture.md) for the source of each binding.

For [Linux](docs/linux.md), `shot` works without a display. Run `python3 tools/check-linux.py` to check headless rendering and GTK on Xvfb. Pictures and previews draw stand-ins for panels and controls, so check those in `./stage present` too. `STAGE_WINDOW_PNG=/tmp/live.png` in front of it keeps a picture of the audience window, and `tools/controls` is a deck with every control.

`blood check` accepts a few things the build does not, so always run `./stage check` or `shot` too. The launcher rebuilds from a clean workspace, including after a change to the running order.

## Blood habits that matter here

- Labels at the end of a call fill the options struct: `g.text(x, y, "Hi", size: 60.0, font: .Rounded)`.
- `tracking` is a fraction of the text size: `-0.02`, not `-1.5`.
- Vectors have methods, not operators: `a.add(b.scale(2.0))`.
- If the compiler reports `UseUninit` or `LenderKilled` around a closure that captures the state, move that call into its own function.
- `Space.mesh` caches by name. Put anything that changes the shape in the name.
- A list of slides must come from a function, not a `const`.

## Good slides

- One idea each, and few words. Details go in `notes`, which only the presenter sees.
- Let people do something: press, drag, predict, play.
- Simulate honestly. In `decks/inertia/physics.blood` the truck is a driven surface. The solver moves Duck through contact and gravity.
- Keep a moving body’s key through sliding, takeoff and landing. Use `static_friction` and `friction` for grip and slip, `wheels: true` for lateral grip on a flat road and `stage.Tether` for a rope that can go slack or release. See [Circular](decks/circular/slides/grip.blood) for rotating surfaces and [Kinematics](decks/kinematics/slides/finish.blood) for wheel contacts.
- Keep a slide's `key` once it has been shown. It is how the app keeps its place.

To suggest slides during a talk, see [docs/agent-protocol.md](docs/agent-protocol.md).
