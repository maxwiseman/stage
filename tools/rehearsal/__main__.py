"""Rehearse a Stage deck with fixed input timing. One JSON reply per command."""
import argparse
import json
import math
import operator
import os
from pathlib import Path
import re
import shlex
import signal
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE.parent))
from gpu import bindings, build
from gpu.models import key
from frame import Inspector
from runtime import Player, bits, field, plain

VERSION = 1
MAX_TICKS = 100_000
VALIDATION_SECONDS = 20
OPS = {"==": operator.eq, "!=": operator.ne, "<": operator.lt, "<=": operator.le,
       ">": operator.gt, ">=": operator.ge}


class Failed(Exception):
    """A valid rehearsal with a failed check, as distinct from malformed input."""


def send(ok, tick, **result):
    print(json.dumps(dict(ok=ok, tick=tick, **result), allow_nan=False, separators=(",", ":")), flush=True)


def number(token):
    v = float(token)
    if not math.isfinite(v) or abs(v) > 3.4e38:
        raise ValueError("Expected a finite number")
    return v


def count(token):
    n = int(token)
    if not 0 <= n <= MAX_TICKS:
        raise ValueError(f"Expected 0 to {MAX_TICKS} steps")
    return n


def condition(query):
    match = re.fullmatch(r"(.+?)\s*(==|!=|>=|<=|<|>)\s*(.+)", query)
    if not match:
        raise ValueError("Expected PATH OP VALUE")
    path, op, value = match.groups()
    try:
        expected = json.loads(value, parse_float=number, parse_constant=number)
    except json.JSONDecodeError:
        expected = value
    return path, OPS[op], expected


class Session:
    def __init__(self, deck, library, header, gpu, width, hz, limit, trace=None, replay=False, preview=False):
        self.player = Player(library, header, gpu, width, hz, preview)
        self.inspector = Inspector(deck, library)
        self.hz, self.limit = hz, limit
        self.trace, self.replay = trace, replay
        self.validating = False
        self.action = "initial frame"

    def step(self, **inputs):
        p = self.player
        if p.tick >= MAX_TICKS:
            raise ValueError("Rehearsal step limit reached")
        p.advance(**inputs)
        self.inspector.meshes_in(p)
        if self.validating:
            self.inspector.frame(p, validate_only=True)
        if self.trace is None:
            return
        frames = self.trace["frames"]
        now = p.fingerprints()
        if not self.replay:
            frames.append(now)
        elif p.tick > len(frames):
            raise Failed("Replay ran past the recording")
        elif now != frames[p.tick - 1]:
            names = ("state", "poses", "commands", "text")
            changed = [k for k, a, b in zip(names, now, frames[p.tick-1]) if a != b]
            raise Failed("Replay diverged in " + ", ".join(changed))

    def inspect(self, path):
        p = self.player
        if path == "frame" or path.startswith("frame."):
            report = self.inspector.frame(p, self.limit)
            return report if path == "frame" else field(report, path[6:])
        if path == "state":
            return plain(p.state)
        if path == "poses":
            return [plain(body) for body in p.input.bodies[:p.input.n_body]]
        if path.startswith("pose."):
            name, sep, rest = path[5:].partition(".")
            for body in p.input.bodies[:p.input.n_body]:
                if body.id == key(name):
                    return field(body, rest) if sep else plain(body)
            raise ValueError(f"No active body {name!r}")
        if path.startswith("visible."):
            return path[8:] in p.controls
        for prefix, obj in (("slide", p.slide), ("controls", p.controls)):
            if path == prefix:
                return obj
            if path.startswith(prefix + "."):
                return field(obj, path[len(prefix)+1:])
        return field(p.state, path.removeprefix("state."))

    def execute(self, command):
        self.action = command.strip()
        verb, _, args = self.action.partition(" ")
        args = args.strip()
        if verb == "inspect":
            return self.inspect(args or "frame")
        if verb in ("expect", "until"):
            query, maximum = args, 0
            if verb == "until":
                query, more, value = args.partition(" --max ")
                maximum = count(value) if more else 600
            path, op, wanted = condition(query)
            for n in range(maximum+1):
                actual = self.inspect(path)
                if isinstance(actual, bool) != isinstance(wanted, bool):
                    raise ValueError("Use true or false for a boolean comparison")
                if op(actual, wanted):
                    return dict(met=True, actual=actual, steps=n)
                if n < maximum:
                    self.step()
            raise Failed(f"Expected {query}, got {actual!r} after {maximum} steps")
        p = self.player
        if verb in ("wait", "step"):
            if verb == "step":
                steps = count(args or "1")
            else:
                seconds = number(args)
                if seconds < 0:
                    raise ValueError("Wait duration must be nonnegative")
                steps = count(math.floor(seconds * self.hz + .5))
            for _ in range(steps):
                self.step()
        elif verb == "go" and args:
            self.step(go=args)
        elif verb in ("hold", "free", "tap"):
            k, letters = bits(args)
            if verb == "tap":
                self.step(tap=args)
            else:
                a, b = p.held
                p.held = (a | k, b | letters) if verb == "hold" else (a & ~k, b & ~letters)
                self.step()
        elif verb == "use":
            tokens = shlex.split(args)
            if len(tokens) not in (1, 2):
                raise ValueError("Expected use NAME [VALUE], quote names with spaces")
            name = tokens[0]
            ctl = p.controls.get(name)
            if not ctl or ctl["disabled"]:
                raise ValueError(f"Control {name!r} is absent or disabled. Visible: {list(p.controls)}")
            value = number(tokens[1]) if len(tokens) == 2 else 1
            if not ctl["min"] <= value <= ctl["max"] or (ctl["kind"] in ("segments", "toggle") and value % 1):
                raise ValueError(f"Invalid value for {name!r}, expected {ctl['min']} to {ctl['max']}")
            self.step(control=(name, value))
        elif verb in ("move", "press", "release", "click"):
            x, y = map(number, args.split())
            self.step(pointer=(verb, x, y))
        else:
            raise ValueError(f"Unknown or incomplete action {self.action!r}")
        return p.slide


def validate(factory, slide, checks):
    """A real transition at 60 Hz, a narrow canvas and a presenter preview."""
    warnings = set()
    for width, preview in ((1920, False), (1440, False), (1920, True)):
        s = factory(width, preview)
        p = s.player
        view = "preview" if preview else f"{width}x1080"
        try:
            if not preview:
                s.step()
                # Interrupt a departure on the narrow view, then redirect to the proposal.
                if width == 1440 and p.slide["count"] > 1:
                    s.execute("tap right")
                    s.execute("step 12")
            s.action = f"go {slide}"
            # Check even one-frame assets and shader passes during a transition or action.
            s.validating = True
            s.step(go=slide)
            if not preview:
                for i in range(3 * s.hz):
                    if i in (0, s.hz):
                        s.inspect("frame")
                    s.step()
                    if p.slide["key"] != slide:
                        raise ValueError(f"Unexpected navigation to {p.slide['key']!r}")
            report = s.inspect("frame")
            if not any(10 <= op <= 19 or op in (30, 50) for op, _ in p.ops):
                raise ValueError("Slide produced no drawing commands")
            warnings.update(f"{view}: {w}" for w in report["warnings"])
            if not preview:
                for cmd in checks:
                    s.execute(cmd)
                if checks:
                    warnings.update(f"{view} after checks: {w}" for w in s.inspect("frame")["warnings"])
        except (Failed, ValueError) as e:
            raise Failed(f"{slide} at {width}x1080, preview={preview}, tick {p.tick}, {s.action}: {e}") from e
    return dict(slide=slide, warnings=sorted(warnings), checks=len(checks))


def running_order(factory):
    """Discover actual slide keys from the compiled deck, including generated slides."""
    s = factory(1920, True)
    s.step()
    count = s.player.slide["count"]
    seen = set()
    for index in range(count):
        if index:
            s.step(tap="right")
        slide = s.player.slide
        if slide["index"] != index or slide["count"] != count or slide["key"] in seen:
            raise Failed(f"Unexpected slide at position {index+1}: {slide}")
        seen.add(slide["key"])
        yield slide["key"]


def save(path, trace):
    # An interrupted recording must never leave a plausible partial trace.
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", delete=False) as stream:
        temp = Path(stream.name)
        json.dump(trace, stream, separators=(",", ":"), allow_nan=False)
    try:
        os.link(temp, path)
    finally:
        temp.unlink()


def run(args, library, header, gpu):
    # Follow both hosts' shader concatenation order. Check the entry points
    # without requiring a hardware adapter on the rehearsal machine.
    shaders = None
    if args.mode == "validate":
        base = build.shader() if gpu == build.OUT and not args.built else gpu / "stage.wgsl"
        layers = sorted((args.deck / "gpu").glob("*.wgsl"))
        try:
            _, shaders = bindings.definitions("\n".join(p.read_text() for p in [base, *layers]))
        except ValueError as exc:
            raise Failed(str(exc)) from exc
    replay = args.mode == "replay"
    trace = None
    if replay:
        trace = json.loads(Path(args.actions).read_text())
        if (not isinstance(trace, dict) or trace.get("version") != VERSION or
                not isinstance(trace.get("frames"), list) or not 0 < len(trace["frames"]) <= MAX_TICKS or
                not all(isinstance(row, list) and len(row) == 4 for row in trace["frames"]) or
                not isinstance(trace.get("commands"), list) or
                not all(isinstance(c, dict) and isinstance(c.get("action"), str) and c["action"].strip()
                        and isinstance(c.get("tick"), int) for c in trace["commands"])):
            raise ValueError("Unrecognized or empty recording")
        args.hz, args.width = trace["hz"], trace["width"]
    elif args.record:
        if args.record.exists():
            raise ValueError(f"Recording already exists: {args.record}")
        trace = dict(version=VERSION, deck=args.deck.name, hz=args.hz, width=args.width, commands=[], frames=[])
    if (type(args.hz) is not int or type(args.width) is not int or
            not 1 <= args.hz <= 240 or not 1 <= args.width <= 8192 or not 0 <= args.limit <= 65536):
        raise ValueError("Invalid frame rate, canvas width or inspection limit")
    def factory(width, preview=False):
        session = Session(args.deck, library, header, gpu, width, args.hz, args.limit, trace, replay, preview)
        session.player.shaders = shaders
        return session
    if args.mode == "validate":
        signal.alarm(VALIDATION_SECONDS)
        checks = json.loads(args.checks.read_text()) if args.checks else []
        if not isinstance(checks, list) or not all(isinstance(x, str) for x in checks):
            raise ValueError("Checks must be a JSON array of actions")
        slides = running_order(factory) if args.all else [args.actions]
        for slide in slides:
            signal.alarm(VALIDATION_SECONDS)
            send(True, 0, data=validate(factory, slide, checks))
        signal.alarm(0)
        return 0
    s = factory(args.width, args.preview)
    p = s.player
    try:
        s.step()
        if replay:
            actions = [cmd["action"] for cmd in trace["commands"]]
        elif args.mode == "start":
            send(True, p.tick, data=p.slide)
            actions = sys.stdin
        else:
            actions = args.actions.split(",") if args.actions else []
            if args.mode == "inspect":
                actions.append("inspect " + args.path)
        for i, action in enumerate(actions):
            if not action.strip():
                continue
            if args.mode == "start" and action.strip() == "stop":
                break
            result = s.execute(action)
            if replay:
                if trace["commands"][i]["tick"] != p.tick:
                    raise Failed(f"Replay reached a different tick after command {i+1}")
            else:
                if trace is not None:
                    trace["commands"].append(dict(action=s.action, tick=p.tick))
                send(True, p.tick, action=s.action, data=result)
        if replay:
            if p.tick != len(trace["frames"]):
                raise Failed(f"Replay stopped before tick {len(trace['frames'])}")
            send(True, p.tick, same=True, commands=len(trace["commands"]))
        elif args.record:
            save(args.record, trace)
            send(True, p.tick, recording=str(args.record))
    except (Failed, ValueError, TypeError, IndexError, OSError) as e:
        send(False, p.tick, action=s.action, error=str(e))
        return 1 if isinstance(e, Failed) else 2
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__, prog="stage")
    parser.add_argument("mode", choices=["run", "inspect", "start", "replay", "validate"])
    parser.add_argument("deck", type=lambda s: Path(s).resolve())
    parser.add_argument("actions", nargs="?", default="", help="comma-separated actions, a replay file, or a slide key")
    parser.add_argument("--path", default="frame", help="field to inspect after actions")
    parser.add_argument("--width", type=int, default=1920)
    parser.add_argument("--preview", action="store_true", help="inspect the presenter thumbnail")
    parser.add_argument("--hz", type=int, default=60)
    parser.add_argument("--limit", type=int, default=100, help="maximum objects and shapes per list in a frame report")
    parser.add_argument("--record", type=Path)
    parser.add_argument("--checks", type=Path, help="JSON list of validation actions")
    parser.add_argument("--all", action="store_true", help="validate every slide in the compiled running order")
    parser.add_argument("--built", nargs=2, type=Path, help=argparse.SUPPRESS)
    args = parser.parse_args()
    if not (args.deck/"package.blood").is_file():
        raise ValueError("Expected a deck folder with package.blood")
    if args.all and (args.mode != "validate" or args.actions or args.checks):
        raise ValueError("Use validate DECK --all without a key or slide-specific checks")
    if args.checks and args.mode != "validate":
        raise ValueError("Use --checks with validate")
    if args.preview and args.mode != "inspect":
        raise ValueError("Use --preview with inspect or shot")
    if args.mode in ("validate", "run", "replay") and not args.actions and not args.all:
        raise ValueError("Missing actions, slide key or replay file")
    if args.record and args.mode not in ("run", "start"):
        raise ValueError("Use --record with run or start")
    if args.mode == "validate":
        # A broken proposal cannot hold up the build queue indefinitely.
        # Default termination also works if a native frame never returns to Python.
        signal.signal(signal.SIGALRM, signal.SIG_DFL)
    if args.built:
        lib, header = args.built
        return run(args, lib, header.read_text(), Path(os.environ["STAGE_GPU_DIR"]))
    gpu = ROOT/"libexec"
    if not gpu.is_dir():
        build.OUT.mkdir(parents=True, exist_ok=True)
        gpu = build.compile_blood(False).parent
    with tempfile.TemporaryDirectory(dir=ROOT/".stage") as work:
        library = Path(work)/"deck.dylib"
        proc = subprocess.run(["sh", ROOT/"tools/build-deck.sh", ROOT, args.deck, work, library],
                              cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        if proc.returncode:
            raise ValueError(proc.stdout)
        return run(args, library, (Path(work)/"deck.h").read_text(), gpu)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, TypeError, IndexError, KeyError, Failed, subprocess.CalledProcessError) as exc:
        send(False, 0, error=str(exc))
        sys.exit(1 if isinstance(exc, Failed) else 2)
