# Agent Protocol

How a live agent talks to a running presentation. Messages are JSON objects, one per line, over the Unix socket `.stage/<deck>/agent.sock`. An agent that prefers stdin and stdout can run `./stage agent decks/<deck>`, which bridges to the same socket. This is protocol 2.

## Two ways to add a slide

**When it is done.** Make the slide, then send `propose`. The presenter sees it once it compiles.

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

**`offer`** asks before making one: `id`, `title`, `why`, `tasks` (up to six short steps), `eta` in seconds, and `after`.

**`progress`** has the `id` and any of `done` (steps finished), `tasks`, `eta` (seconds from now) and `progress` (0 to 1, if you would rather not go by steps).

**`withdraw`** with an `id` takes back a suggestion or an offer, placeholder included.

**`say`** with a `text` shows a short line in the presenter view.

## From the app

| `type` | Fields | When |
| --- | --- | --- |
| `hello` | `protocol` | On connecting |
| `slide` | `deck`, `index`, `count`, `title`, `notes`, `next`, `key`, `slides` | On connecting, and when the slide or the deck changes |
| `wanted` | `id` | The presenter said yes to an offer. Start making it |
| `built` | `id` | The suggestion compiled |
| `build_failed` | `id`, `log` | It did not compile. The presenter is not told, and a placeholder stays up while you fix it |
| `accepted` | `id` | It is in the deck, on disk and in the talk |
| `declined` | `id` | The presenter pressed Cancel |
| `refused` | `id`, `log` | The id, the key or a file path is not allowed |
| `error` | `message` | The line could not be understood |

`deck` is the deck's folder, so the agent can read the current source. `index` counts from 0. `slides` is the running order by key. `key` is `draft` while the placeholder is showing.

## Placement

A new slide goes after the first of its `after` slides that the talk has not passed, counting the current one. If the talk is past them all, or `after` is empty, it goes right after the current slide. The app works this out again as the talk moves, and rebuilds in the background when the answer changes.

A `slide` that is already in the running order is an edit and stays where it is. A slide that answers an accepted offer goes where its placeholder is.

A deck without an `order.blood` places its own slides: send the file that lists them.

## What happens to a suggestion

1. The files are merged into the deck as it is now, so two suggestions can both add a slide.
2. The result is compiled in a scratch folder. The deck is not touched.
3. The presenter sees a live preview and chooses.
4. Accepting copies the merged files into the deck and swaps the running code. The talk stays on the same slide.

Add new fields at the end of the deck's state, and everything carries on through the swap. With any other change to the state, the talk stays on the same slide but every slide starts afresh.

If an agent disconnects before finishing something it offered, its placeholder goes away. Finished suggestions stay.

## Building a listening agent

A realtime agent needs three parts that are not in this repository: microphone audio sent to a speech model, tools the model can call to offer and write a slide, and a loop that sends the messages above and answers `build_failed` with a fix. Realtime speech APIs charge for use. `tools/demo-agent/agent.py` shows both flows without a model.

A suggestion is native code, and it runs before anyone accepts it. Only connect agents you trust.
