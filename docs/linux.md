# Stage on Linux

`shot` draws the deck directly to a PNG. It works without a desktop, X server or browser. `present` uses GTK 3 for the audience and presenter windows, including live buttons, sliders, segments, tabs and switches.

## Set up

To play compiled `.stage` folders with the extracted archive, install the runtime libraries. These names are for Ubuntu 24.04. JavaScriptCore runs the deck’s WebAssembly in process.

```sh
sudo apt install libjavascriptcoregtk-4.1-0 libgtk-3-0t64 libepoxy0 fonts-dejavu-core fonts-liberation \
  libvulkan1 mesa-vulkan-drivers libegl1 libegl-mesa0 libgl1-mesa-dri libgles2
```

Keep the extracted `stage-linux-x86_64` folder together. Run `./stage-linux-x86_64/stage` in place of `./stage` in the examples. Downloaded releases include the engine, host, SDK, shaders and wgpu-native. Stage needs write access to its folder for deck builds.

For editable decks install [Blood 0.0.22](https://github.com/anomalyco/blood/releases/tag/v0.0.22), `git`, `clang` and `lld` for `wasm-ld`. For a **source checkout**, also install the build dependencies. The first `shot` or `present` fetches and verifies a pinned wgpu-native archive, then builds the engine and GTK adapter. `check` can compile decks without the renderer.

```sh
sudo apt install clang rsync git python3 curl pkg-config libgtk-3-dev libepoxy-dev libjavascriptcoregtk-4.1-dev zlib1g-dev lld
./stage check decks/inertia
```

## Take a screenshot

```sh
./stage shot decks/inertia /tmp/brake.png "go stop, wait 2, snap /tmp/before.png, use brake, wait 1"
./stage shot decks/lensing /tmp/disk.png "go disk, wait 2"
```

The first command saves two 1920 × 1080 frames from one run. The action script advances the same simulation as the live player. `wait` is measured in seconds of slide time. `snap` and the final capture hold that time fixed during antialiasing. Check the terminal for a slide trap or a missing image.

3D scenes use wgpu-native with the shared Blood engine and WGSL shaders. Install a Vulkan driver for the GPU you use. The shaders read depth textures in a way that wgpu's OpenGL ES backend cannot translate. Mesa's software Vulkan driver (lavapipe) also works on a headless builder. Stage reports the adapter in the terminal. If CPU rendering is slow, set `STAGE_SHOT_SAMPLES=2` for a quick check. Linux accepts 1–24 samples and defaults to 24. Fewer samples give less smoothing.

`g.shader` uses EGL with OpenGL ES 3. The [Linux adapter](../host/linux/effects.c) supports the same math subset as [the browser](../web/shader.js). Check custom Metal effects on each platform. Pango chooses installed fonts and substitutes missing families. Common SF Symbols have simplified glyphs. Screenshots and presenter thumbnails use drawn controls on translucent panels.

## Present

```sh
./stage present decks/inertia
STAGE_WINDOW_PNG=/tmp/live.png ./stage present tools/controls
```

Use the [slide keys](../README.md#run-it-on-macos), **F11** to toggle full screen, **Esc** to leave full screen, **Ctrl+P** to reopen the presenter and **Ctrl+Q** to quit. On a second monitor, Stage requests a full-screen audience window. Your window manager controls final placement. The presenter can review [local agent suggestions](agent-protocol.md).

The second command writes the audience window with real GTK widgets to `/tmp/live.png` about once a second. In the controls deck, use **1**, **2** and **3** to change backgrounds and **H** to hide the panels. Drag the slider and check that all three rows agree.

## Check the player

The Linux tests need ImageMagick for pixel checks. The window test also uses Xvfb and xdotool. It creates an isolated display for clicks and key presses.

```sh
sudo apt install imagemagick xvfb xauth xdotool
python3 tools/check-linux.py
python3 tools/check-presentations.py
./tools/check-renderer.sh
```

Use `python3 tools/check-linux.py --headless` for the PNG checks alone or `--stage path/to/stage` to exercise an extracted package. The tests cover scripted controls, an EGL effect, a 3D scene, GTK updates in other rows, the agent handshake and the actual presenter window pixels. The renderer test covers camera views, layers, depth and textured models.
