# Rehearsing a deck

On macOS and Linux, Stage can run a compiled deck and its physics solver in a separate process without a display or GPU. Each command prints one JSON line with `ok`, `tick` and a result or error. This leaves the presenter's place and the audience view alone.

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
| `inspect frame` | Report cameras, projected mesh and model bounds, text, images, controls and layout warnings. |
| `inspect slide`, `inspect controls`, `inspect poses` | Read navigation metadata, control keys and ranges, or the physics poses returned for the next frame. |
| `inspect stop.duck`, `inspect state` | Read a field or the entire state. Nested fields and fixed arrays such as `samples[2].x` use the generated native header. |
| `expect slide.key == stop`, `expect controls.heavy.value >= 2` | Compare an observed field with a number, boolean or string. Operators are `== != < <= > >=`. |
| `until visible.brake == true --max 180` | Check now and after each step, up to the limit (default 600). `visible.KEY` tests presence. `pose.BODY.at.y` reads a body by its SDK key. |

The first committed frame is tick 1. Input actions take one frame each. Inspection and assertions do not advance time. Use `--hz 60` and `--width 1920` to change the default step rate and canvas width. The height is 1080. A session is bounded at 100,000 ticks. A false check or replay difference exits with 1. Invalid actions and unknown fields exit with 2.

## What replay verifies

Stage rebuilds the deck and repeats the recorded actions with a fresh state and physics world, using the original width and rate. At every tick it compares separate fingerprints of the native deck state, returned physics poses, drawing commands and string data. It stops on the first difference. A changed layout or compiler can change state bytes. Use matching platforms and toolchains for exact comparisons. The recording contains the actions and fingerprints, so it does not need to load a saved native memory image.

Headless measurement uses an estimate of glyph widths. Bounds on models use the compiled part bounds and a conservative perspective projection. They do not account for occlusion. The first 100 objects are returned by default. Use `--limit` for a larger list. Verify the actual rendering with `./stage shot` and interaction with `./stage present`. An identical command stream cannot detect edited textures, lighting shaders or native widget issues.

## Validating a proposal

```sh
./stage validate decks/inertia stop
printf '%s\n' '["use brake","until stop.duck.off == true","expect stop.phase == 1"]' > /tmp/checks.json
./stage validate decks/inertia stop --checks /tmp/checks.json
```

The [live agent](agent-protocol.md) runs this check automatically on each merged proposal. It tests a normal approach at 16:9, a redirected approach at 4:3, and a thumbnail. It advances three seconds on each audience view, samples the transition and checks all three render plans when a scene is inspected. A trap, missing slide, missing model or image, invalid camera, empty picture, unusable control or failed action rejects the proposal. Approximate text, partial clipping and overlaps are warnings. Optional checks run on both audience sizes. The test uses fresh deck state and a bounded time budget. It cannot exhaustively test every prior slide, interaction, GPU pipeline or live state.

Run `python3 tools/check-rehearsal.py` for the headless regression test. Add `--live` to open a temporary presentation in the background and check the proposal handshake. As with `present`, run only trusted deck code.
