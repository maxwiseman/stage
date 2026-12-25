"""Compare shadow reuse with a full redraw at matching poses on macOS."""
import argparse
from collections import Counter
from hashlib import sha256
import os
from pathlib import Path
import re
from statistics import median
import subprocess
import sys
import tempfile

from check import pixels


def render(args, paths, cache):
    # Each snap reuses the current command buffer. The launcher takes the last
    # picture implicitly. Keep step outside the timed render and readback.
    actions = [args.actions]
    for path in paths[:-1]:
        actions.append(f"snap {path}")
        if args.advance:
            actions.append(f"step {args.advance}")
    run = subprocess.run(
        ["./stage", "shot", args.deck, paths[-1], ", ".join(actions)],
        env=dict(os.environ, STAGE_SHADOW_CACHE=str(cache), STAGE_SHADOW_STATS="1",
                 STAGE_SHOT_SAMPLES=str(args.samples), STAGE_SHOT_TIMING="1"),
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    log = run.stdout
    errors = ("slide trapped", "scene render failed", "GPU error", "stage: gpu:", "missing model")
    if run.returncode or any(error in log for error in errors) or "WebGPU rendered 1920x1080" not in log:
        raise SystemExit(f"Expected a successful 1920×1080 WebGPU render\n{log}")
    times = re.findall(rf"stage: {args.samples} render samples including readback in ([\d.]+) ms", log)
    if len(times) != len(paths) or not all(path.is_file() for path in paths):
        raise SystemExit(f"Expected {len(paths)} 3D pictures with {args.samples} samples each\n{log}")
    # The first picture pays for loading, pipeline creation and filling empty maps.
    warm = log.split("including readback in", 1)[1]
    masks = Counter(re.findall(r"shadows active=(\d+) reused=(\d+)", warm))
    if cache and not masks:
        raise SystemExit(f"Missing shadow diagnostics\n{log}")
    return median(map(float, times[1:])), masks


def compare(paths, pair, seen, differences):
    for index, (off, on) in enumerate(zip(*paths)):
        # Track variants at the same simulation tick without retaining all the
        # images. A full redraw can itself vary between fresh GPU processes.
        a, b = off.read_bytes(), on.read_bytes()
        seen[index][0].add(sha256(a).digest())
        seen[index][1].add(sha256(b).digest())
        if a == b:
            continue
        a, b = pixels(off), pixels(on)
        if a == b:
            continue
        if not differences:
            delta = max(abs(x - y) for x, y in zip(a, b))
            failure = Path(tempfile.mkdtemp(dir=".stage", prefix="shadow-mismatch-"))
            off.rename(failure / "off.png")
            on.rename(failure / "on.png")
            print(f"Pictures differ in pair {pair}, batch {index} (0 is warmup). "
                  f"Maximum RGB channel difference {delta}/255. Images saved in {failure}.", file=sys.stderr)
        differences[index] += 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("deck", nargs="?", default="decks/inertia_real")
    parser.add_argument("actions", nargs="?", default="step 60", help="shot actions before warmup")
    parser.add_argument("--pairs", type=int, default=4, help="number of pairs of fresh processes")
    parser.add_argument("--batches", type=int, default=3, help="pictures per run after warmup")
    parser.add_argument("--advance", type=int, default=0, help="simulation ticks between pictures")
    parser.add_argument("--samples", type=int, help="samples per picture (default 24 still, 1 moving)")
    args = parser.parse_args()
    if sys.platform != "darwin":
        parser.error("STAGE_SHOT_TIMING requires the macOS player")
    if args.samples is None:
        args.samples = 1 if args.advance else 24
    if min(args.pairs, args.batches) < 1 or args.advance < 0 or not 1 <= args.samples <= 24:
        parser.error("Use positive pairs and batches, nonnegative advance and 1–24 samples")
    if any(action.strip().split()[:1] == ["snap"] for action in args.actions.split(",")):
        parser.error("Leave snap out of the input actions. The benchmark takes its own pictures.")

    Path(".stage").mkdir(exist_ok=True)
    times = [[], []]
    savings = []
    counts = Counter()
    seen = [(set(), set()) for _ in range(args.batches + 1)]
    differences = Counter()
    print(f"{args.deck} at 1920×1080  warm batches={args.batches}  "
          f"samples per batch={args.samples}  ticks between batches={args.advance}", flush=True)
    for pair in range(1, args.pairs + 1):
        # Alternate the first run so warmup and thermal drift affect both modes.
        with tempfile.TemporaryDirectory(dir=".stage", prefix="shadows-") as tmp:
            folder = Path(os.path.relpath(tmp))
            paths = [[folder / f"{mode}-{i}.png" for i in range(args.batches + 1)] for mode in (0, 1)]
            for cache in ((0, 1) if pair % 2 else (1, 0)):
                ms, masks = render(args, paths[cache], cache)
                times[cache].append(ms)
                counts.update(masks)
            compare(paths, pair, seen, differences)
        off, on = (runs[-1] for runs in times)
        savings.append(100 * (1 - on / off))
        print(f"Pair {pair}  off {off:.2f} ms  on {on:.2f} ms  saved {savings[-1]:+.1f}%", flush=True)
    print(f"Median batch with readback  off {median(times[0]):.2f} ms  on {median(times[1]):.2f} ms")
    print(f"Median paired saving {median(savings):+.1f}%  faster in {sum(s > 0 for s in savings)}/{args.pairs} pairs")
    for (active, reused), count in sorted(counts.items()):
        print(f"Warm views  active={active} reused={reused}  {count}")
    if not any(int(reused) for _, reused in counts):
        print("No warm view reused a map. Treat the timing difference as a control.")
    total = args.pairs * (args.batches + 1)
    if differences:
        for index, count in sorted(differences.items()):
            off, on = seen[index]
            label = "Warmup" if index == 0 else f"Batch {index}"
            print(f"{label} differed in {count}/{args.pairs} pairs. "
                  f"Full redraws produced {len(off)} distinct PNGs. "
                  f"{len(on - off)} PNGs appeared only with caching.")
        raise SystemExit(f"{sum(differences.values())} of {total} picture pairs differed.")
    print(f"All {total} picture pairs matched.")


if __name__ == "__main__":
    main()
