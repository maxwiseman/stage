# Stage

Presentations that are programs. A deck is a small [Blood](https://github.com/anomalyco/blood) package that draws every frame itself, so a slide can be a picture, a simulation, or a whole game. There is no editor: AI writes the slides, and edits appear while you present.

## Run it on macOS

You need an Apple silicon Mac with macOS 26 or later, Xcode's command line tools, and Blood 0.0.19. Inertia also needs Rust and Cargo to build its shared Avian physics engine on the first launch.

```sh
./stage present decks/inertia
```

For [Behind a black hole](decks/lensing/README.md), run `./stage present decks/lensing`. Aim a light ray, line up a star to make an Einstein ring, and tilt a disk of glowing gas to see its far side.

With a second screen, the slides go full screen there and the presenter view stays with you.

| Key | What it does |
| --- | --- |
| Space, Return, Page Down, → | Next slide |
| Page Up, Delete, ← | Previous slide |
| Return, in the presenter window | Accepts a waiting suggestion |
| Esc | Cancels a waiting suggestion, or leaves full screen |

The arrow keys always change slides. Games use other keys: the driving game steers with A and D.

3D scenes get a little coarser when the graphics chip cannot keep up with the screen, so a talk stays smooth. Words and controls stay sharp.

## Try Inertia with Bevy

With Rust and Cargo installed on the same Mac, run the experimental 3D renderer with the existing deck.

```sh
./stage-bevy present decks/inertia
./stage-bevy shot decks/inertia /tmp/bevy.png "go stop, wait 2, use brake, wait 1"
./tools/check-bevy.sh
```

The first build compiles Bevy. The check saves frames from all eight slides in a fresh folder under `.stage/`. Set `STAGE_BEVY_STATS=1` when presenting to log the audience frame rate and the resolution scale of the 3D scene. Run `./stage` for the original renderer.

On macOS Bevy renders each 3D view into a texture on the same Metal queue as Stage. AppKit handles the windows, presenter view and native controls. A scene containing a slide panel uses Metal to read the layer as it is drawn.

## Run a deck in a browser

The browser runs the deck and engine locally. Build on a machine with Blood 0.0.19, its pinned packages, wasm-ld, Python 3.9+, Rust and Cargo. The first build compiles Bevy and can take several minutes. The CLI version must match the pinned wasm-bindgen crate.

```sh
rustup target add wasm32-unknown-unknown
cargo install --locked wasm-bindgen-cli --version 0.2.130 --bin wasm-bindgen
./stage web decks/inertia
```

Open [the local player](http://127.0.0.1:8764/) in a WebGL 2 browser. Use the arrow keys, Space or the on-screen arrows. Press Ctrl-C in the terminal to stop the server. Use `--port 8766` for another talk.

**Add a slide while presenting.** Save its function in `slides/` and add its call in `order.blood`. Keep the existing slide keys and append any new fields to the end of the state struct. The server watches the deck, SDK and assets, compiles in a clean directory and publishes each successful build. The browser tries the new module with the latest state and switches without reloading the page. The new slide becomes available in the running order. You decide when to advance. Check the terminal for build errors and the browser console for rejected updates. Incompatible state layouts start fresh. Changes to the engine or player itself require restarting the server and refreshing the page.

**Export a snapshot.** The result is a static directory. Serve it over HTTP or HTTPS with the `.wasm` MIME type `application/wasm`. Use compression for the engine. The browser skips the engine binary for ordinary 2D decks. Use `--out path` for a different directory. A snapshot includes the compiled deck (including notes) and supported assets under its directory, even unused ones. Review them before sharing. TIFF conversion needs macOS sips or ImageMagick.

```sh
./stage export decks/inertia --web
node tools/check-web.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory .stage/web-inertia
```

The optional Node check drives all eight Inertia slides through both WebAssembly modules. It checks playback speed at impact, heading and arrow alignment, a reversible two-camera replay, a module swap mid-push, and two drives with different outcomes. See [the command comparison](tools/portability/README.md) for the native parity test.

### What the players share

- Blood owns the running order, transitions, state and drawing commands. The browser uses Canvas 2D and HTML controls over a Bevy canvas. The web player is the audience view. The two-window presenter, suggestion review and native Liquid Glass remain on macOS.
- Bevy on both platforms shares cameras, scene entities, lighting, materials, procedural scenery and the GLB loader. The loader supports triangle geometry, named root parts, vertex colors and material factors. Use the original Metal renderer for embedded texture maps. The browser uses flat world-space text, simplified symbols and glass, and omits depth of field and bloom. Font metrics can vary.
- All eight Inertia slides use the same [Avian physics plugin](bevy/src/physics.rs) on the web and in both Mac players. The deck supplies routes, controls and cameras. Avian handles moving surfaces, friction, collisions, gravity, applied forces and impulses at 120 Hz. The two-camera slider replays positions recorded by the solver. Presenter thumbnails use still poses.
- For a deck that needs Avian in the original Mac player, add a line containing `// stage: avian` to its `package.blood`. Use [`g.simulation` and `g.body`](sdk/physics.blood) to give each experiment a clock and stable keys. Read the previous pose via `g.in.motion`. Inertia's [director](decks/inertia/direct.blood) calls each active scene's optional `physics` function after controls, outside camera passes. Omitted worlds and bodies retire. The host returns up to 32 poses per frame.
- Use the SDK's `shade` signature and common scalar/vector math for portable effects. The [web adapter](web/shader.js) translates this subset to GLSL ES 3.0, including frame parameters and two layer samplers. Use explicit vector constructors and cast loop counters to float in mixed expressions. Arbitrary Metal code and platform-specific functions require a port. Test effects in both players.

## Animated LaTeX

Run `./stage present decks/calculus` and go to slide 5. Press **Simplify** to cross out the matching squares, cancel the common factor and take the limit. Pause or drag the slider in either direction. R resets the calculation.

Put one named formula per line in the deck's `equations.tex`. Use MathJax's LaTeX math syntax without dollar signs. Mark any term you want to animate with `\term{name}{...}`. Repeat a name to animate several occurrences together. Each gets its own bounds. Keep terms separate without nesting them.

```tex
factored = \frac{\term{factor}{h}(2t+h)}{\term{factor}{h}}
```

Install the authoring dependencies once with `npm ci --prefix tools/latex`. After editing the formulas, run `node tools/latex/build.mjs decks/calculus` with your deck's path. Keep the generated `equations.blood` and `equations/` images with the deck. Stage draws these masks offline without running Node, a browser or a TeX engine during the talk.

```blood
g.latex(960.0, 540.0, eq_factored(), size: 90.0, color: stage.BLACK,
    terms: [stage.Term { name: "factor", cancel: stage.span(s.nav.clock, 1.0, 0.4) }])
```

The equation is centred on the given point by default. Animate a term's `x`, `y`, `scale`, `alpha`, `color` or `cancel` from the slide's own state. For ordinary text, use `g.group` or `g.fade` around `g.text` and `g.cancel` to strike through a rectangle. See [the derivative slide](decks/calculus/slides/rule.blood) and [the SDK](sdk/latex.blood).

## Slides from a live agent

An agent can connect while you present. It has two ways to add a slide:

- **When it is done.** The agent makes a slide quietly. Once it runs, the presenter view shows it live, with Accept and Cancel.
- **While you wait.** Someone asks something, and the agent offers to answer with a slide it has not made yet. Accept, and a placeholder comes up with its steps and a progress bar. The slide takes over when it is ready. Press → to carry on instead, and it is suggested again once it is finished.

The agent says which slides its slide could follow. The card says where that puts it, such as "Goes next" or "Goes after slide 4", and this moves along as you do. Past the last of those places, it goes next.

Decks can expose [shortcuts and reusable helpers](docs/agent-protocol.md#choosing-how-to-build-a-slide). Inertia lets the agent suggest a different braking speed, roof friction or duck mass in one message. Stage turns it into a new slide and compiles it in the background. An agent can also combine the deck's Blood helpers or write an entirely new slide with Stage.

The connection is ready, but no listening agent is included. A voice agent built on a paid realtime API will cost money while it listens.

To try both ways with a pretend agent:

```sh
tools/demo-agent/run.sh
```

It presents a scratch copy, so your deck stays as it is. Go to slide two to try a grippier roof. Accept and advance to compare the two experiments. “Two ways to see it” offers a custom scene with Duck glued to the truck. “Heavy things are stubborn” suggests a lighter gold duck.

To take an accepted slide out of a real deck, delete its line in `order.blood` and its file in `slides/`.

Suggested slides are compiled code. The preview runs that code on this Mac before you accept it, so only connect agents you trust.

## Where things are

- `sdk/`: what slides are written with, covering 2D, 3D, motion, input, and native controls
- `decks/`: the presentations
- `decks/inertia/models/`: the truck, Duck, trees and houses, and the Blender script that makes them
- `host/`: the app, the presenter view, and the agent connection
- `host/native/`: the Metal renderer and AppKit windows
- `bevy/src/`: shared Rust scenes, geometry, simulation and the native and browser adapters
- `web/` and `tools/web.py`: the browser player, static export and live rebuild server
- [AGENTS.md](AGENTS.md): how to write a deck
- [docs/agent-protocol.md](docs/agent-protocol.md): how a live agent talks to the app
