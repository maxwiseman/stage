"""Time the committed deck and physics loop, excluding startup, layout warmup and drawing."""
import argparse
import json
from pathlib import Path
import statistics
import subprocess
import time

ROOT = Path(__file__).resolve().parents[2]


def benchmark(stage, name):
    with subprocess.Popen([stage, "start", ROOT / "decks" / name], stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, text=True) as player:
        def send(command=None):
            if command:
                print(command, file=player.stdin, flush=True)
            line = player.stdout.readline()
            if not line or not json.loads(line)["ok"]:
                raise RuntimeError(f"{name} failed at {command or 'startup'} {line}")

        try:
            send()
            if name.startswith("inertia"):
                send("go above")
            send("step 240")
            times = []
            for _ in range(5):
                start = time.perf_counter()
                send("step 240")
                times.append(1000 * (time.perf_counter() - start) / 240)
            print(f"{name:19}  {statistics.median(times):7.4f} ms/tick  "
                  f"({', '.join(f'{ms:.4f}' for ms in times)})", flush=True)
        finally:
            if player.poll() is None:
                print("stop", file=player.stdin, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", type=Path, default=ROOT / "stage")
    options = parser.parse_args()
    for deck in ("inertia", "inertia_real", "respiration_real", "calculus_forge"):
        benchmark(options.stage.resolve(), deck)
