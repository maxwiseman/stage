# Stage

Stage lets you build interactive presentations in [Blood](https://github.com/anomalyco/blood) and run them on macOS, Windows, Linux or in a browser. Each deck is a program that draws every frame. A slide can be a live experiment, a game, or a calculation you can rewind.

Try the [Inertia deck](decks/inertia). Ask the room what will happen to the duck when the truck stops, then press **Brake**. If someone asks whether a rubber mat would help, you can [add that experiment mid-talk](#slides-from-a-live-agent).

![Stage on macOS showing the braking experiment, presenter notes, the next slide and a proposed experiment with more friction](docs/media/presenter.webp)

**[Watch the live slide demo](docs/media/live-slide.mp4)** · 33 seconds · MP4 · 5.8 MB

A scripted agent offers a follow-up experiment, “What if the truck speeds up?” The presenter accepts and runs it. This clip from an earlier build fast-forwards through the wait.

[Download Stage](#download-stage) · [Run on macOS](#run-it-on-macos) · [Run on Windows](#run-it-on-windows) · [Run on Linux](#run-it-on-linux) · [Share a talk](#share-a-compiled-presentation) · [Browse the decks](#example-decks) · [Run in a browser](#run-a-deck-in-a-browser) · [Write a deck](#how-a-deck-works)

## Download Stage

On **Apple silicon with macOS 26 or later**, extract `stage-macos-arm64.zip`, move **Stage.app** to Applications and open it. The app includes everything needed to create, build, rehearse, present and export Blood decks offline, even on first launch. The current build is ad-hoc signed for local testing. macOS may block downloaded copies until a release is signed with Developer ID and notarized.

[GitHub Releases](https://github.com/maxwiseman/stage/releases) carries the Mac app, the three desktop archives and `SHA256SUMS`. The [release workflow](.github/workflows/release.yml) tests each archive after extraction and uploads it directly to a single draft. Push a version tag such as `v1.2.3` to publish after all three runners pass. For a review build, [run the workflow manually](https://github.com/maxwiseman/stage/actions/workflows/release.yml) with **Publish** unchecked. See [Making a release](docs/releases.md) for retries and [Packaging Stage.app](docs/macos.md) for local builds.

### Desktop archives

| Archive | Player | Authoring commands |
| --- | --- | --- |
| `stage-macos-arm64.tar.gz` | AppKit and Metal | `new`, `check`, `build`, `present`, rehearsal, shots, agents and web export |
| `stage-linux-x86_64.tar.gz` | GTK and Cairo | Same commands as the Mac CLI |
| `stage-windows-x86_64.zip` | WinUI 3 and Win2D | `new`, `check`, `build`, `present`, `web` and `export --web` |

Extract the whole archive. Opening a compiled `.stage` presentation needs no compiler. To build editable decks with these archives, install [Blood 0.0.22](https://github.com/anomalyco/blood/releases/tag/v0.0.22), its platform prerequisites and LLVM’s `wasm-ld`. The first build fetches the pinned SDK packages. On Mac the standalone **Stage.app** includes its own offline toolchain.

## Share a compiled presentation

In Stage.app choose **File → Save Presentation…** (⌘S). In the Windows presenter choose **Save presentation**. From the command line, choose a new destination outside the source folder. With no `--out` the default is a sibling named `<deck>.stage`.

```sh
./stage new Tides
./stage build Tides --out "Tides talk.stage"
./stage present "Tides talk.stage"
```

Send the whole `.stage` folder. It contains the compiled program, layout metadata, supported assets, shaders and baked 3D models. It also carries presenter notes and may contain unused assets. Keep your editable source for changes, live suggestions and rebuilding for a new Stage version. Playback verifies the format, interface version and file hashes. Only open presentations you trust. The hashes detect damage and do not authenticate the sender.

Desktop players run the same WebAssembly deck locally with native windows, controls, graphics and physics. They work without a browser or a web server. [How Stage fits together](docs/architecture.md) traces the path from source to the audience window.

## Run it on macOS

1. Open **Stage.app**. Choose **New Presentation…** to create an editable deck folder, try **Open Inertia Example**, open a trusted folder containing `package.blood`, or open a `.stage` presentation. Stage compiles editable decks locally. **Open Recent** brings you back to it.
2. Use **Space** or the arrow keys to move through the talk. Try **Brake** on Inertia’s second slide.
3. Choose **Present** (⌘Return) for full screen. With another display attached, Stage moves the audience view there and keeps presenter notes on the original screen. Press **Esc** to return to the window. **⌘P** opens presenter view at any time.

Choose **File → Export for Web…** (⌘E) to save a static website. Finder reveals the finished folder. It includes presenter notes and supported assets, so review it before sharing.

Use **⌘O** to switch decks. Source edits reload while the talk is running. Accepting a suggestion writes to the open deck, so use a writable copy for live editing. Only open decks and connect agents you trust.

### Author with an agent on Mac

Choose **New Presentation…** in the picker, name the folder and give your agent that folder. For example, ask it to “Read AGENTS.md and turn this into a three-slide lesson about tides. Let me drag the Moon to change the tide. Validate it and check a picture of each slide.” Leave Stage open to see edits as they arrive. While viewing a deck, press ⌘N to start another one.

An agent can also create the folder itself. All these commands use the executable inside the app. No separate CLI, developer tools, repository, package downloads or shell setup are required.

```sh
STAGE="/Applications/Stage.app/Contents/MacOS/Stage"
"$STAGE" new "Tides"
"$STAGE" guide
"$STAGE" check "Tides"
"$STAGE" validate "Tides" --all
"$STAGE" shot "Tides" /tmp/tides.png "go title, wait 1"
```

`guide` locates the bundled SDK, Blood documentation and example. `--help` lists the [rehearsal commands](docs/rehearsal.md) and [live agent commands](docs/agent-protocol.md). Keep the deck and its assets together. The [app build guide](docs/macos.md#what-the-app-runs) describes which dependencies are available offline.

### From a source checkout

To build from source, use an Apple silicon Mac with macOS 26 or later, Xcode Command Line Tools, Blood 0.0.22, LLVM’s `wasm-ld` and Python 3.9+. Run this command from the repository root.

```sh
./stage present decks/inertia
```

The first launch downloads the pinned wgpu-native library, verifies its SHA-256 digest and builds the [Blood engine](docs/rendering.md). Later launches reuse the build. Press **Space** to reach the braking experiment on slide 2. On slide 4, drag the time slider to watch the same turn from two cameras.

Press **⌘P** for the presenter window shown above. With a second display, Stage puts the audience view there full screen and keeps your notes, timer, previews and suggestions on your Mac.

| Key | What it does |
| --- | --- |
| Space, Return, Page Down, →, ↓ | Next slide |
| Page Up, Delete, ←, ↑ | Previous slide |
| Return / Esc in the focused presenter window | Accept / cancel a waiting suggestion |
| Esc in full screen | Leave full screen |
| A / D in Inertia’s driving game | Steer left / right |

## Run it on Windows

Extract `stage-windows-x86_64.zip` and launch **StagePlayer.exe**. Try the included **Inertia** or **Controls** example offline, or choose **Open** and select a `.stage` folder. Use **Full screen** or **F11** in the audience window. **Esc** leaves full screen. **New** creates an editable deck when the authoring tools are installed.

```powershell
.\StagePlayer.exe "C:\Talks\Tides talk.stage"
```

See [Windows setup and verification](docs/windows.md) for source builds, keyboard controls and the current platform limits.

## Run it on Linux

Install the [Linux dependencies](docs/linux.md). The same command can capture a PNG on a headless machine or a desktop. Use `present` on a desktop to see the GTK controls and presenter window.

```sh
./stage shot decks/inertia /tmp/brake.png "go stop, wait 2, use brake, wait 1"
./stage present decks/inertia
```

Use the slide keys above. **F11** toggles full screen, **Ctrl+P** reopens the presenter window and **Ctrl+Q** ends the talk.

## Rehearse without a GPU

On macOS and Linux, [inspect the frame, check an interaction or replay a recording](docs/rehearsal.md). Each action returns JSON.

```sh
./stage run decks/inertia "go stop, until visible.brake == true, use brake, until stop.duck.off == true, inspect stop.duck"
./stage validate decks/inertia stop
```

## Example decks

Pass any [deck folder](decks) to `./stage present` or `./stage web`. For example, `./stage present decks/lensing` opens *Behind a black hole*. Select a screenshot to see it at full size.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/media/lensing.webp"><img src="docs/media/lensing.webp" alt="Light from the blue far side of a disk curves above and below a black hole"></a>
      <br><a href="decks/lensing"><strong>Behind a black hole</strong></a> · Slide&nbsp;7<br>
      Tilt the disk. Press B to see where the blue arch goes when light travels straight.
    </td>
    <td width="50%" valign="top">
      <a href="docs/media/inertia.webp"><img src="docs/media/inertia.webp" alt="Two synchronized views show the truck turning while the duck continues straight ahead"></a>
      <br><a href="decks/inertia"><strong>Inertia</strong></a> · Slide&nbsp;4<br>
      Add sides to the truck and replay the turn. Does the duck still go straight?
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="docs/media/circular.webp"><img src="docs/media/circular.webp" alt="A Ferris wheel beside a lap timer and a slider for seconds per revolution"></a>
      <br><a href="decks/circular"><strong>Circular motion</strong></a> · Slide&nbsp;2<br>
      Halve the lap time. How fast does each cabin move now?
    </td>
    <td valign="top">
      <a href="docs/media/kinematics.webp"><img src="docs/media/kinematics.webp" alt="A ball arcs toward a target 30 meters away with controls for launch speed and angle"></a>
      <br><a href="decks/kinematics"><strong>Kinematics</strong></a> · Slide&nbsp;13<br>
      Pick a speed and angle to hit a target 30 meters away.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="docs/media/calculus-forge.webp"><img src="docs/media/calculus-forge.webp" alt="Two points on a distance graph define a red line with a slope of 7.4 meters per second"></a>
      <br><a href="decks/calculus_forge"><strong>Calculus in motion (red)</strong></a> · Slide&nbsp;4<br>
      Shrink the time gap to turn the secant line into a tangent.
    </td>
    <td valign="top">
      <a href="docs/media/calculus.webp"><img src="docs/media/calculus.webp" alt="A four-step derivation of the derivative of t squared with matching terms crossed out"></a>
      <br><a href="decks/calculus"><strong>Calculus in motion</strong></a> · Slide&nbsp;5<br>
      Rewind the calculation to see which terms cancel.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="docs/media/fractions.webp"><img src="docs/media/fractions.webp" alt="A pizza cut from colored paper in four equal slices beside the words Fair shares"></a>
      <br><a href="decks/fractions"><strong>Fair shares</strong></a> · Slide&nbsp;1<br>
      Cut paper pizzas, fold sheets and fit fraction tiles. Grades 3 to 5.
    </td>
    <td valign="top">
      <a href="docs/media/moon.webp"><img src="docs/media/moon.webp" alt="The Moon on its orbit in a halftone print, outside the shadow that Earth casts away from the Sun"></a>
      <br><a href="decks/moon"><strong>Why does the Moon change shape?</strong></a> · Slide&nbsp;6<br>
      Drag the Moon around Earth and look for the shadow. Grades 4 to 6.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="docs/media/moths.webp"><img src="docs/media/moths.webp" alt="A pixel art robin hunts pale and dark moths on pale bark beside a chart of dark moths"></a>
      <br><a href="decks/moths"><strong>Moth hunt</strong></a> · Slide&nbsp;2<br>
      Be the bird. Your own hunting changes the next generation. High school biology.
    </td>
    <td valign="top">
      <a href="docs/media/reactions.webp"><img src="docs/media/reactions.webp" alt="A clay balance is level with two hydrogen and one oxygen molecule on one side and two water molecules on the other"></a>
      <br><a href="decks/reactions"><strong>Nothing disappears</strong></a> · Slide&nbsp;4<br>
      Balance an equation on a real scale made of clay. High school chemistry.
    </td>
  </tr>
</table>

## How a deck works

Start with `./stage new MyTalk`. The [starter](starter) defines a plain `State` with `nav`, an `order()` function and one file per slide. The build worker supplies the entry points. The [default director](sdk/deck.blood) navigates directly between slides and runs each scene, its controls and physics.

For custom transitions, a deck can supply its own three exports. Stage calls `deck_frame` with the latest input and the deck’s state. The deck decides what to draw and how to move between slides. For example, [Inertia](decks/inertia) treats slides as places in one 3D world.

1. [`deck.blood`](decks/inertia/deck.blood) keeps the current slide, camera and experiments in memory between frames.
2. [`order.blood`](decks/inertia/order.blood) puts the braking experiment second in the talk.
3. [`slides/stop.blood`](decks/inertia/slides/stop.blood) defines the **Brake** button, the truck’s motion, the camera shot and the presenter notes.
4. [`direct.blood`](decks/inertia/direct.blood) moves the camera between scenes, even if you press Next halfway through a flight.

**Edit while presenting.** Add a file under `slides/` and its function call in `order.blood`. The players rebuild in the background. Keep existing slide keys stable and append new fields to the end of the state struct so the talk and simulation can continue where they were. An incompatible layout resets the simulation. A failed build leaves the last working version on screen.

See the [deck authoring guide](AGENTS.md) for the package layout and [Stage SDK](sdk) for drawing, input, motion and physics. The [motion diagrams guide](docs/motion.md) covers velocity vectors, trails and draggable graphs.

## Run a deck in a browser

The web player runs the audience view locally. 3D scenes require hardware WebGPU over HTTPS or localhost. Custom 2D effects use WebGL 2. The desktop players have separate presenter and audience windows. macOS and Linux also support live suggestion review.

With **Stage.app** installed, start a local preview or export an editable deck as a static site using the app alone.

```sh
STAGE="/Applications/Stage.app/Contents/MacOS/Stage"
"$STAGE" web "Tides"
# After stopping the preview with Ctrl-C
"$STAGE" export "Tides" --web --out "Tides Web"
```

From a **source checkout**, install Blood 0.0.22, `wasm-ld` and `rsync`. Fetch the [pinned packages](package.lock) once.

```sh
blood pkg fetch
```

Start the server from the repository root.

```sh
./stage web decks/inertia
```

Open [the local player](http://127.0.0.1:8764/) in a browser. Use the arrow keys, Space or the on-screen arrows. Press Ctrl-C in the terminal to stop the server. Use `--port 8766` for another talk.

The server watches the deck, SDK and assets. It builds each change in a clean directory and the browser applies successful updates without reloading the page. Check the terminal for build errors and the browser console for rejected updates. Restart the server and refresh the page after changing the engine or player itself.

### Export a snapshot

Build a static copy in `.stage/web-inertia` from a checkout.

```sh
./stage export decks/inertia --web
```

**Review the export before sharing.** It includes presenter notes and supported assets from the deck directory, even unused ones. Use `--out path` to choose another output folder. TIFF conversion requires macOS `sips` or ImageMagick.

Serve the directory over HTTPS or on localhost with the MIME type `application/wasm` for `.wasm` files. Enable compression for the engine. The browser skips the engine binary for 2D decks without physics.

<details>
<summary>What the players share and how rendering differs</summary>

- **2D drawing.** The [canvas planner](engine/canvas.blood) checks the drawing commands, calculates geometry and gradients, finds matching clips and layers, and assigns controls to their panels. Each platform draws the result with its own graphics and text APIs.
- **macOS.** AppKit handles windows and native controls. Stage composites text, 2D graphics and custom shaders on the same Metal queue as wgpu-native. Stage samples slide panels directly on the GPU. Stage can lower 3D resolution to keep up with the display while keeping text and controls sharp.
- **Windows.** WinUI 3 hosts the presenter, native controls and Acrylic panels. Win2D draws text and 2D graphics and composites wgpu-native scenes. The [Windows shader adapter](host/windows/Effects.cs) translates a subset of the SDK effect language to HLSL.
- **Linux.** GTK handles windows and native controls. Cairo and Pango draw the canvas and text, including translucent panels. The compositor reads back wgpu-native scenes and runs custom 2D effects with EGL. Font metrics and symbols can differ across desktops.
- **Browser.** The same Blood deck runs as WebAssembly. Stage uses Canvas 2D and WebGPU, with frosted panels and [shadcn controls](web/controls) that match the Mac ones. Text in 3D is flat, and symbols are simplified. Font metrics can vary.
- **3D scenes.** All players share the [Blood scene planner](engine/scene.blood), [WGSL lighting and materials](engine/scene.wgsl) and [GLB loader](modelpack/pack.blood). The loader supports triangle geometry, named root parts, vertex colors, clearcoat and embedded PNG or JPEG base color maps. Include the matching UV set in the GLB. Every camera gets temporal antialiasing. Choose extra effects per [scene](docs/rendering.md). [Coast](decks/coast/README.md) demonstrates procedural geometry, HDR skies and film effects with the same API.
- **Physics.** The seven physics examples use the [Blood solver](engine/physics.blood) through the [Stage physics API](sdk/physics.blood). Worlds step at 120 Hz, or 1920 Hz with a rail. Spheres roll and boxes and cylinders stay upright. Inertia records contact and motion for its two-camera replay. Circular uses friction on a turntable, ropes, tyre grip, a two-axle coaster and orbital gravity. Kinematics uses wheel contacts for its ramp jump. Both it and the Calculus decks use seekable trajectories for constant acceleration. Respiration pours beads into three jars. Lensing advances markers along the light paths calculated by the deck. Presenter thumbnails use still poses.
- **Simulation state.** Give each experiment a clock and stable keys with [`g.simulation`, `g.body` and `g.rail_body`](sdk/physics.blood). Read the previous pose via `g.in.motion`. Run each active scene’s optional `physics` callback after controls, outside camera passes. Omitted worlds and bodies retire. The host returns up to 32 poses per frame.
- **Shaders.** Use the SDK’s `shade` signature and common scalar and vector math. The [web](web/shader.js) and [Linux](host/linux/effects.c) adapters translate this subset to GLSL ES 3.0, including frame parameters and two layer samplers. Use explicit vector constructors and cast loop counters to float in mixed expressions. Other Metal code may need a port. Test effects in each player.

</details>

## Slides from a live agent

Try the [scripted demo](tools/demo-agent/agent.py) on macOS with Python 3. It presents a scratch copy of Inertia so the original deck stays intact.

```sh
tools/demo-agent/run.sh
```

- **Preview a finished slide.** Go to slide 2 and press **⌘P**. The demo proposes repeating the stop with a rubber mat. Choose **Accept** and advance to compare the two experiments. Later, the mass experiment offers a lighter gold duck.
- **Request a new slide.** On *Two ways to see it*, the demo offers to show what happens if the duck is glued down. Accept to show progress while the agent works. The new slide replaces the placeholder when ready. If you press **→** to move on, Stage offers the finished slide again later.

The presenter card shows where a suggestion fits in the running order. If you pass every suggested position, Stage offers to put it next. Accepting a finished slide writes it to the deck. To remove it, delete its entry in `order.blood` and its file in `slides/`.

Agents can [use a recipe or write a custom slide](docs/agent-protocol.md#choosing-how-to-build-a-slide). Inertia’s [recipes](decks/inertia/agent.json) expose braking speed, roof friction and duck mass. The demo script works without a microphone or AI service. Stage doesn’t include a listening agent. A paid realtime API may charge while it listens.

**Only connect agents you trust.** Stage runs proposed code on your machine to generate a preview before you accept it.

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

## Check the player

Use `check` to compile a deck and `shot` to render a specific moment without opening a window. This example saves the frame one second after pressing **Brake**.

```sh
./stage check decks/inertia
./stage shot decks/inertia /tmp/brake.png "go stop, wait 2, use brake, wait 1"
```

Open the PNG and check the log for `slide trapped`. A trapped slide can still save the last good frame and exit successfully. Screenshots use the same WebGPU renderer as the live player, with simplified controls and glass. Check native controls in `./stage present`.

- **macOS and Linux.** Run `./tools/check-renderer.sh` to capture all eight Inertia slides, check Circular’s five views, test a changing panel beside a textured model and check visibility at both edges of a shifted camera view. It saves frames under `.stage/`. Linux needs ImageMagick for pixel checks.
- **Shared runtime.** Run `python3 tools/bindings.py` and `python3 tools/check-presentations.py` for interface drift, the starter, saved presentations and compiler-free replay and export.
- **Windows.** Use `python tools/windows/check.py PATH --gpu` with the extracted archive on a Windows GPU machine. See [Windows verification](docs/windows.md#verification).
- **Standalone Mac app.** Run `python3 tools/macos/check_app.py Stage.app --render` to check deck creation, offline compilation, rehearsal, offline web export, reopening, invalid edits, proposal validation and playback with an empty home directory.
- **Linux controls.** Run `python3 tools/check-linux.py` for headless shots and a GTK window test on an isolated Xvfb display. See [Linux verification](docs/linux.md#check-the-player).
- **macOS frame pacing.** Run `STAGE_FRAME_STATS=1 ./stage present decks/inertia` with both windows visible. Compare the opening drive with the split on slide 4. The log reports displayed fps, 3D resolution scale, the 95th percentile and longest gap between displayed frames, dropped drawables and main loop timings. At 120 Hz a refresh takes 8.33 ms. At 60 Hz it takes 16.67 ms. Main loop timings include waiting for drawables and presenter work.
- **Web and physics.** Run `./tools/check-physics.sh` to export the seven physics examples and exercise the compiled WebAssembly modules. It checks Inertia’s eight slides, including arrow alignment and a reload mid-push, plus the other decks’ trajectories, controls, turntable slip, rope release, loop crossings, ramp landing and orbits. See the [native and web comparison](tools/portability/README.md) for the command and canvas plan comparison.

## Where things are

| Path | Contents |
| --- | --- |
| [`decks/`](decks) | Example presentations, including [Inertia’s models and Blender script](decks/inertia/models) and photoreal versions of [Inertia](decks/inertia_real) and [Respiration](decks/respiration_real) |
| [`sdk/`](sdk) | Drawing, motion, input, controls and physics for [deck authors](AGENTS.md) |
| [`host/`](host) | Native player, presenter view and [agent protocol](docs/agent-protocol.md) |
| [`author/`](author) | Snapshot compiler, package writer and reader, rehearsal and browser export |
| [`host/runtime/`](host/runtime) | Common macOS and Linux view state and WebAssembly integration |
| [`host/windows/`](host/windows) | WinUI 3 presenter, native controls, Wasmtime and Win2D compositor |
| [`host/native/`](host/native) | AppKit windows, 2D compositing and Metal queue sharing |
| [`host/linux/`](host/linux) | GTK windows, Cairo compositor, WebGPU readback and EGL effects |
| [`engine/`](engine) | Blood physics and scene planning, shared WGSL and the native WebGPU adapter |
| [`web/controls/`](web/controls) | The browser's controls: shadcn preset `b1aIcEagM`. `npm install && npm run build` there updates `web/controls.js` and `web/controls.css` |
| [`tools/controls/`](tools/controls) | A deck with every control, for checking them in each player |
| [`web/`](web) and [`author/web.blood`](author/web.blood) and [`author/preview.blood`](author/preview.blood) | Browser player, static export and live rebuild server |
