# Stage

Presentations that are programs. A deck is a small [Blood](https://github.com/anomalyco/blood) package that draws every frame itself, so a slide can be a picture, a simulation, or a whole game. There is no editor: AI writes the slides, and edits appear while you present.

## Run it

You need an Apple silicon Mac with macOS 26 or later, Xcode's command line tools, and Blood 0.0.19.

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

Blood drives the timing, camera and simulation. Bevy renders each 3D view into a texture that Stage composites on the same Metal queue. AppKit still provides the windows, presenter view and native Liquid Glass. This bridge is macOS-only.

The experiment targets Inertia. Lighting and materials differ, and the lawn uses a texture in place of individual blades. Use the original renderer for decks with embedded GLB textures or slide panels inside a 3D scene.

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
- [AGENTS.md](AGENTS.md): how to write a deck
- [docs/agent-protocol.md](docs/agent-protocol.md): how a live agent talks to the app
