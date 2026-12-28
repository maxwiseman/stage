# Agent Protocol

Connect to an **editable deck** in the macOS or Linux presenter. A saved `.stage` presentation has no source watcher or agent socket.

Messages are JSON objects, one per line, over a local Unix socket. This is protocol 2. Run `./stage agent decks/<deck>` to bridge stdin and stdout. The CLI presenter uses `.stage/<deck>/agent.sock`. On macOS the CLI also looks for the deck in Stage.app’s per-folder cache if there is no CLI presenter.

With only Stage.app installed, use `/Applications/Stage.app/Contents/MacOS/Stage` in place of `./stage`. Run `new FOLDER` to start a deck or `guide` to find the SDK and authoring instructions. Use `agent FOLDER` or `propose` with the folder open in Stage. The example opens an editable copy in `~/Library/Application Support/Stage/Examples/Inertia`. The protocol and presenter approval flow are the same.

Keep reading replies during long builds. Stage queues writes to a slow reader without pausing the presentation. It disconnects a peer if queued output would exceed 4 MiB.

## Two ways to add a slide

**When it is done.** Make the slide, then send `propose`. The presenter sees it once it compiles and passes validation.

**While they wait.** For a question that needs a picture now, send `offer` before making anything. If `wanted` comes back, start, send `progress` as you go, and finish with a `propose` that has the same `id`. A placeholder with your steps is on screen meanwhile, and the slide replaces it without being accepted again. If the talk has moved past the placeholder by then, the finished slide is suggested like any other.

## From the agent

**`propose`** suggests a finished slide or a change to one.

```json
{"type":"propose","id":"glue","title":"What if Duck was glued down?","why":"A student asked.","slide":"glue","after":["above","push"],"files":[{"path":"slides/glue.blood","text":"..."}]}
```

- `id` uses a to z, 0 to 9 and dashes. Sending the same id again replaces the earlier version, which is how to fix a failed build.
- `title` and `why` are what the presenter reads. Keep `why` to a sentence or two.
- `slide` is the slide's key, `id` when left out. Its function must be called `<key>_slide`, with `_` for `-`.
- `after` lists the keys of slides it could follow. See Placement.
- `files` holds the whole text of each file. Allowed types are `.blood`, `.json` and `.csv`, inside the deck. A suggestion can place models that are already in the deck but cannot add new `.glb` files. `package.blood` is never allowed. Leave out `order.blood`; the app writes that line.
- For a configured variant, replace `files` with `recipe` and `args`. This also works when answering an accepted offer.

An optional `checks` array on `propose` supplies [rehearsal actions](rehearsal.md) for the merged slide. For a braking variant, try `"checks":["use brake","until stop.duck.off == true"]`. Checks run on two canvas widths in the scratch build, after the entrance. A failure is returned through `build_failed` and a corrected proposal may reuse the id.

**`offer`** asks before making one: `id`, `title`, `why`, `tasks` (up to six short steps), `eta` in seconds, and `after`.

**`progress`** has the `id` and any of `done` (steps finished), `tasks`, `eta` (seconds from now) and `progress` (0 to 1, if you would rather not go by steps).

**`withdraw`** with an `id` takes back a suggestion or an offer, placeholder included.

**`say`** with a `text` shows a short line in the presenter view.

## From the app

| `type` | Fields | When |
| --- | --- | --- |
| `hello` | `protocol` | On connecting |
| `slide` | `deck`, `index`, `count`, `title`, `notes`, `next`, `key`, `slides`, optional `sdk` | On connecting, and when the slide or the deck changes |
| `wanted` | `id` | The presenter said yes to an offer. Start making it |
| `built` | `id`, `log` | The suggestion compiled and passed validation. The log includes layout warnings. |
| `build_failed` | `id`, `log` | Compilation or validation failed. The presenter is not told, and a placeholder stays up while you fix it |
| `accepted` | `id` | It is in the deck, on disk and in the talk |
| `declined` | `id` | The presenter pressed Cancel |
| `refused` | `id`, `log` | Invalid id, key, file path, recipe or arguments |
| `error` | `message` | The line could not be understood |

`deck` is the deck's folder, so the agent can read the current source. `index` counts from 0. `slides` is the running order by key. `key` is `draft` while the placeholder is showing.

## Choosing how to build a slide

Read the latest `slide.sdk` when available. It describes the deck's optional shortcuts. The `deck` path always gives access to its source.

**Configure an experiment.** Pick a name from `sdk.recipes`. Use a fresh slide key beginning with a lowercase letter. Send every advertised parameter as an integer within its inclusive bounds. For example, send this line through `./stage agent decks/inertia` while presenting Inertia.

```json
{"type":"propose","id":"grippy-roof","title":"Can friction keep Duck on the roof?","why":"Repeat the stop with more grip.","after":["stop"],"recipe":"braking","args":{"speed":9,"grip":100}}
```

Stage expands the recipe into `slides/grippy-roof.blood` in the scratch build. The original stays available for comparison. The shortcut saves model output and still uses compilation, preview, presenter approval and hot reload. A refused recipe can be corrected or replaced with a file proposal using the same id.

**Compose a new slide.** Follow `sdk.helpers` to find reusable Blood functions. For example, copy the structure of [the masses recipe](../decks/inertia/recipes/masses.tpl), supply a concrete key and mass, and replace the returned slide's `draw` callback with your own explanation. Submit the complete Blood file in `files`.

**Create or edit freely.** Use `files` with the full Stage SDK for a new simulation, an edit to an existing key or a deck with no `sdk`. The [acceleration example](../tools/demo-agent/start.blood) builds a new scene and the [demo agent](../tools/demo-agent/agent.py) appends its state.

### Exposing a deck SDK

Use [Inertia's agent.json](../decks/inertia/agent.json) as a model. Provide `helpers` as a short source guide and `recipes` as an array. Each recipe has a unique `name`, a `description` including units and a `parameters` array of unique names with integer `min` and `max`. Use lowercase letters, digits and dashes for names. A missing or invalid catalog leaves file proposals available.

For each recipe, put a complete Blood source template at `recipes/<name>.tpl`. Stage substitutes `{{key}}` for the slide key, `{{fn}}` for the corresponding identifier with underscores, and e.g. `{{kg}}` for a validated decimal integer. Reserve `key` and `fn` for Stage. Templates need a standard `order.blood` and must work without editing other files. Keep reusable behavior in ordinary Blood so a custom slide can call it directly.

## Placement

A new slide goes after the first of its `after` slides that the talk has not passed, counting the current one. If the talk is past them all, or `after` is empty, it goes right after the current slide. The app works this out again as the talk moves, and rebuilds in the background when the answer changes.

A `slide` that is already in the running order is an edit and stays where it is. A slide that answers an accepted offer goes where its placeholder is.

A deck without an `order.blood` places its own slides: send the file that lists them.

## What happens to a suggestion

1. The files are merged into the deck as it is now, so two suggestions can both add a slide.
2. Stage compiles and rehearses the merged library in a background process. It checks the target, presenter preview and optional assertions before loading the library. The deck is not touched.
3. The presenter sees a live preview and chooses.
4. Accepting copies the merged files into the deck and swaps the running code. The talk stays on the same slide.

Add new fields at the end of the deck's state, and everything carries on through the swap. With any other change to the state, the talk stays on the same slide but every slide starts afresh.

If an agent disconnects before finishing something it offered, its placeholder goes away. Finished suggestions stay.

## Building a listening agent

A realtime agent needs three parts that are not in this repository: microphone audio sent to a speech model, tools the model can call to offer and write a slide, and a loop that sends the messages above and answers `build_failed` with a fix. Realtime speech APIs charge for use. `tools/demo-agent/agent.py` shows both flows without a model.

A suggestion contains executable deck code. Stage compiles it to WebAssembly and runs it for validation and preview before the presenter accepts it. Only connect agents you trust.
