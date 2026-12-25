"""Measure complete Coast replays after warmup from a STAGE_FRAME_STATS=trace log."""
import argparse
import math
from pathlib import Path
from statistics import mean, median


def flights(path):
    # Metal's presentation and completion callbacks can arrive out of order.
    shown, gpu = {}, {}
    with path.open() as lines:
        for line in lines:
            words = line.split()
            if words[:2] == ["stage:", "present"] and len(words) == 9:
                shown[int(words[2])] = tuple(map(float, words[3:]))
            elif words[:2] == ["stage:", "gpu"] and len(words) == 4:
                gpu[int(words[2])] = float(words[3])
    start = last = clock = None
    rows = None
    for serial, (time, _, scene, level, scale, held) in sorted(shown.items()):
        if not time or last is not None and time <= last:
            continue
        if start is None:
            start = time
        # Replay resets the scene clock to 3.44. Only score continuous
        # flights through 4–6 s. A paused, scrubbed or partial pass is invalid.
        if clock is not None and scene < clock:
            rows = [] if time - start >= 20 and 3.4 <= scene < 3.5 else None
        elif rows is not None:
            if held or scene == clock or scene - clock > .051:
                rows = None
            elif scene >= 6:
                if rows:
                    yield rows
                rows = None
            elif scene >= 4:
                rows.append((1000 * (time - last), gpu.get(serial), (int(level), scale)))
        last, clock = time, scene


def report(name, rows):
    gaps = sorted(row[0] for row in rows)
    cost = [ms for _, ms, _ in rows if ms is not None]
    settings = list(dict.fromkeys(setting for _, _, setting in rows))
    levels = ", ".join(f"{('Low', 'Medium', 'High')[level]} {scale:.3f}" for level, scale in settings)
    timing = f"GPU median {median(cost):.2f} ms" if cost else "GPU timing unavailable"
    print(f"{name} ({len(rows)} frames)  {1000 / mean(gaps):.2f} fps  "
          f"p95 {gaps[math.ceil(.95 * len(gaps)) - 1]:.2f} ms  max {gaps[-1]:.2f} ms  "
          f"{timing}  {levels}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trace", type=Path)
    args = parser.parse_args()
    all_rows = []
    for index, rows in enumerate(flights(args.trace), 1):
        report(f"Pass {index}", rows)
        all_rows.extend(rows)
    if not all_rows:
        parser.error("Keep the window visible for 20 seconds, press R, then let the plane pass for 6 seconds.")
    report("Overall", all_rows)


if __name__ == "__main__":
    main()
