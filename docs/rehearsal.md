# Rehearsing a deck

On macOS and Linux, Stage can run an editable deck or saved `.stage` folder and its physics solver in a separate process without a display or GPU. Each command prints one JSON line with `ok`, `tick` and a result or error. This leaves the presenter's place and the audience view alone.

With Stage.app installed on Mac, use `/Applications/Stage.app/Contents/MacOS/Stage` in place of `./stage` and supply the path to your deck folder. The app’s built-in Blood worker compiles and rehearses the same WebAssembly module that the presenter opens. No separate Python runtime or compiler installation is needed. Use the same app version when replaying a recording.

```sh
./stage run decks/inertia \
  "go stop, until visible.brake == true, use brake, until stop.duck.off == true, inspect stop.duck, until stop.phase == 2, expect stop.duck.y < 0.03" \
  --record /tmp/braking.json
./stage replay decks/inertia /tmp/braking.json
./stage inspect decks/inertia "go stop, step 120" --path controls
./stage inspect decks/inertia "go stop, step 120" --limit 500
```

Use a new recording path each time. For a single interactive session, use `./stage start decks/inertia` and send one action per line on stdin. It sends the initial slide first and ends on `stop`, EOF or an error. Add `--record FILE` to save a successful session. `run` accepts comma-separated actions. `inspect` runs optional actions and then inspects a path, defaulting to `frame`.

## Actions and fields

| Action | Meaning |
| --- | --- |
| `go stop`, `tap right`, `hold d`, `free d` | Navigate or change the keys held down. |
| `step 12`, `wait 0.2` | Advance a fixed number of frames or round seconds to the nearest frame. |
| `use brake`, `use "brake again"`, `use heavy 8` | Activate an enabled control by its source key. Quote keys containing spaces. |
| `move 920 470`, `press 920 470`, `release 980 470`, `click 920 470` | Send pointer input in canvas units. |
| `inspect frame` | Report cameras, projected 3D bounds, 2D primitives, text, images, masks, controls and layout warnings. |
| `inspect frame.shapes[0].bounds`, `expect frame.cameras[0].viewport[2] > 0` | Read or check a field in the frame report. Each box is `[left, top, width, height]` in canvas or layer units. |
| `inspect slide`, `inspect controls`, `inspect poses` | Read navigation metadata, control keys and ranges, or the physics poses returned for the next frame. |
| `inspect stop.duck`, `inspect state` | Read a field or the entire state. Nested fields and fixed arrays such as `samples[2].x` use the compiler’s layout metadata. Compiled presentations retain this information in `deck.layout`. |
| `expect slide.key == stop`, `expect controls.heavy.value >= 2` | Compare an observed field with a number, boolean or string. Operators are `== != < <= > >=`. |
| `until visible.brake == true --max 180` | Check now and after each step, up to the limit (default 600). `visible.KEY` tests presence. `pose.BODY.at.y` reads a body by its SDK key. |

The first committed frame is tick 1. Input actions take one frame each. Each `tap` sends a new press, even on consecutive frames. Inspection and assertions do not advance time. The defaults are `--hz 60` and `--width 1920`. The height is 1080. A session is bounded at 100,000 ticks. A false check or replay difference exits with 1. Invalid actions and unknown fields exit with 2.

## What replay verifies

Stage loads the saved module or builds the editable deck, then repeats the recorded actions with a fresh state and physics world, using the original width and rate. At every tick it compares separate fingerprints of the WebAssembly deck state, returned physics poses, drawing commands and string data. It stops on the first difference. A changed layout or compiler can change state bytes. Use matching platforms and toolchains for exact comparisons. The recording contains the actions and fingerprints, so it does not need to load a saved native memory image.

Headless measurement estimates glyph widths. Model bounds use the compiled part bounds and a conservative perspective projection. The `on_screen` field tests box overlap before clipping, alpha and occlusion. Arcs use the entire ring. The first 100 objects and first 100 shapes are returned by default. Use `--limit` for larger lists. Verify the actual rendering with `./stage shot` and interaction with `./stage present`. An identical command stream cannot detect edited textures, lighting shaders or native widget issues.

## Validating a proposal

```sh
./stage validate decks/inertia stop
./stage validate decks/inertia --all
printf '%s\n' '["use brake","until stop.duck.off == true","expect stop.phase == 1"]' > /tmp/checks.json
./stage validate decks/inertia stop --checks /tmp/checks.json
```

The [live agent](agent-protocol.md) runs this check automatically on each merged proposal. It tests a normal approach at 16:9, a redirected approach at 4:3, and a thumbnail. Each audience view runs for three seconds. Every frame from navigation onward checks drawing data, asset references, cameras and all three quality plans for every scene. Layout checks sample the transition and the settled frame. A trap, missing slide, missing model or image, invalid camera, empty picture, unusable control or failed action rejects the proposal. Approximate text, partial clipping and overlaps are warnings. Optional checks run on both audience sizes. The test uses fresh deck state with a 20-second limit per slide. It cannot exhaustively test every prior slide, interaction, GPU pipeline or live state.

Use `--all` for a whole deck. Stage builds once, walks the compiled running order and prints one result per slide. It stops at the first failure. Use a single key with `--checks` to test a particular interaction.

To investigate a warning, match the view named in the report. Both `inspect` and `shot` accept `--preview` for the presenter's thumbnail and `--width` to change the canvas width at 1080 units high. A shot renders widget stand-ins. Check the live controls in the presenter as well.

```sh
./stage inspect decks/calculus_forge "go challenge" --preview --path frame.text
./stage shot decks/calculus_forge /tmp/challenge.png "go challenge" --preview
./stage shot decks/inertia /tmp/narrow.png "go above, wait 3" --width 1440
```

Run `python3 tools/check-rehearsal.py` for the headless regression test. Add `--live` to open a temporary presentation in the background and check the proposal handshake. As with `present`, run only trusted deck code.
