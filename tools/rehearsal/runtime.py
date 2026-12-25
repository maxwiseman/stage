"""Drive the native deck and the shared physics solver without a window or GPU."""
import ctypes as C
import hashlib
import math
import re
import sys

from gpu.models import key


def types_from(header):
    """Read the plain C records in Blood's generated header, including array strides."""
    types = {"float": C.c_float, "double": C.c_double, "bool": C.c_bool}
    for prefix in ("", "u"):
        for bits in (8, 16, 32, 64):
            types[f"{prefix}int{bits}_t"] = getattr(C, f"c_{prefix}int{bits}")
    sizes = dict(re.findall(r"sizeof\((\w+)\) == (\d+)", header))
    for name, body in re.findall(r"typedef struct (\w+) \{([^}]+)\}", header):
        fields = []
        for line in body.strip().splitlines():
            ty, field = line.strip().rstrip(";").split()
            item = types[ty]
            for length in reversed(re.findall(r"\[(\d+)\]", field)):
                item *= int(length)
            fields.append((field.split("[")[0], item))
        record = type(name, (C.Structure,), {"_fields_": fields})
        if C.sizeof(record) != int(sizes[name]):
            raise ValueError(f"Unexpected native layout for {name}")
        types[name] = record
    state = re.search(r"extern void deck_init\((\w+) \*", header)[1]
    return types[state], types["stage_Input"], types["stage_Out"]


def plain(value):
    if isinstance(value, C.Structure):
        return {name: plain(getattr(value, name)) for name, _ in value._fields_}
    if isinstance(value, C.Array):
        return [plain(x) for x in value]
    return value


def field(value, path):
    if not re.fullmatch(r"[^.\[\]]+(?:\[\d+\]|\.[^.\[\]]+)*", path):
        raise ValueError(f"Invalid field path {path!r}")
    for part in path.replace("[", ".").replace("]", "").split("."):
        if isinstance(value, C.Structure) and part in dict(value._fields_):
            value = getattr(value, part)
        elif isinstance(value, (C.Array, list, tuple)) and part.isdecimal() and int(part) < len(value):
            value = value[int(part)]
        elif isinstance(value, dict) and part in value:
            value = value[part]
        else:
            raise ValueError(f"Unknown field {path!r} at {part!r}")
    return plain(value)


def library(path):
    lib = C.CDLL(str(path))
    lib.blood_last_trap_msg.restype = C.c_char_p
    return lib


def check(lib):
    if lib.blood_cdylib_last_trap():
        reason = lib.blood_last_trap_msg() or b"unknown error"
        raise ValueError("slide trapped: " + reason.decode(errors="replace"))


def commands(words):
    i = 0
    while i < len(words):
        if len(words) - i < 2:
            raise ValueError("Truncated command")
        op, n = words[i], words[i + 1]
        i += 2
        if not op.is_integer() or not n.is_integer() or n < 0 or n > len(words) - i:
            raise ValueError(f"Malformed command at word {i - 2}")
        end = i + int(n)
        yield int(op), words[i:end]
        i = end


def string(text, args, i):
    start, length = args[i:i + 2]
    if not start.is_integer() or not length.is_integer() or min(start, length) < 0 or start + length > len(text):
        raise ValueError("Invalid string range")
    return text[int(start):int(start + length)].decode()


def measure(label, size, width, leading, tracking):
    # Use the SDK's fallback glyph advance. Host font metrics still need a visual check.
    advance = max(.1, .55 + tracking) * size
    wrap = int(width / advance) if width > 0 and advance > 0 else 0
    lines = label.split("\n")
    rows = sum(max(1, math.ceil(len(line) / wrap)) for line in lines) if wrap else len(lines)
    widest = max(map(len, lines)) * advance
    return min(widest, width) if width > 0 else widest, rows * size * leading


KEYS = "left right up down space return escape pageup pagedown tab delete".split() + list("0123456789")


def bits(name):
    if name in KEYS:
        return 1 << KEYS.index(name), 0
    if len(name) == 1 and "a" <= name <= "z":
        return 0, 1 << (ord(name) - ord("a"))
    raise ValueError(f"Unknown key {name!r}")


class Player:
    def __init__(self, lib, header, gpu, width=1920, hz=60, preview=False):
        state, inputs, output = types_from(header)
        self.deck = library(lib)
        self.engine = library(gpu / ("engine.dylib" if sys.platform == "darwin" else "engine.so"))
        self.deck.deck_size.restype = C.c_uint64
        if self.deck.deck_size() != C.sizeof(state):
            raise ValueError("Deck header and library do not match")
        self.deck.deck_frame.argtypes = [C.POINTER(state), C.POINTER(inputs), C.c_void_p,
                                          C.c_size_t, C.c_void_p, C.c_size_t, C.POINTER(output)]
        self.engine.stage_simulate.argtypes = [C.c_void_p, C.c_float, C.c_void_p, C.c_size_t, C.c_void_p, C.c_size_t]
        self.engine.stage_plan.argtypes = [C.c_uint32, C.c_uint32, C.c_float, C.c_float, C.c_void_p,
                                           C.c_size_t, C.c_void_p, C.c_size_t]
        self.state, self.out = state(), output()
        self.worlds = C.create_string_buffer(self.engine.stage_worlds_size())
        self.input = inputs(w=width, h=1080, scale=1, dt=1 / hz, mode=int(preview), physics=int(not preview))
        self.data = (C.c_float * (6 << 20))()
        self.buffer = C.create_string_buffer(1 << 20)
        self.held = (0, 0)
        self.shaders = None
        self.tick = 0
        self.deck.deck_init(C.byref(self.state))
        check(self.deck)

    def check_plans(self):
        """Exercise every quality tier, including procedural passes, without a GPU."""
        plan = (C.c_float * 2048)()
        start = None
        offset = 0
        for op, a in self.ops:
            if op == 30:
                start = offset + 2
                width, height = max(1, round(a[2])), max(1, round(a[3]))
            elif op == 36 and start is not None:
                for tier in range(3):
                    n = self.engine.stage_plan(width, height, tier, 1, C.byref(self.data, start*4),
                                               offset-start, plan, len(plan))
                    check(self.engine)
                    if not 64 < n <= len(plan):
                        raise ValueError(f"Invalid render plan at quality {tier}")
                    if self.shaders is not None:
                        i = 64
                        while i < n:
                            op, shader = int(plan[i]), int(plan[i+1])
                            if op in (1, 4):
                                i += 5
                                continue
                            head = 6 if op == 2 else 8
                            for stage in (("cs",) if op == 2 else ("vs", "fs")):
                                name = f"{stage}{shader}"
                                if name not in self.shaders:
                                    raise ValueError(f"Missing WGSL function {name!r} at quality {tier}")
                            i += head + int(plan[i+head-1])
                start = None
            offset += len(a) + 2

    def advance(self, go="", tap="", control=None, pointer=None):
        inp = self.input
        inp.t += inp.dt
        inp.go = key(go) if go else 0
        k, letters = bits(tap) if tap else (0, 0)
        # Each tap is a distinct press, even on consecutive frames.
        inp.hits = k | (self.held[0] & ~inp.keys)
        inp.letter_hits = letters | (self.held[1] & ~inp.letters)
        inp.keys, inp.letters = k | self.held[0], letters | self.held[1]
        inp.n_ctl = int(control is not None)
        if control:
            inp.ctl[0].id, inp.ctl[0].value, inp.ctl[0].event = key(control[0]), control[1], 1
        inp.pressed = inp.released = 0
        if pointer:
            action, inp.px, inp.py = pointer
            inp.pressed = int(action in ("press", "click"))
            inp.released = int(action in ("release", "click"))
            if action != "move":
                inp.down = int(action == "press")
        self.tick += 1
        before = bytes(self.state)
        # Retry from the same deck state, then submit physics just once.
        for attempt in range(4):
            if attempt:
                C.memmove(C.byref(self.state), before, len(before))
            self.out.words = self.out.text = 0
            self.deck.deck_frame(C.byref(self.state), C.byref(inp), self.data, len(self.data),
                                 self.buffer, len(self.buffer), C.byref(self.out))
            check(self.deck)
            if not 0 < self.out.words <= len(self.data) or self.out.text > len(self.buffer):
                raise ValueError("Empty or oversized frame")
            self.words = memoryview(self.data).cast("B").cast("f")[:self.out.words]
            self.text = self.buffer[:self.out.text]
            self.ops = list(commands(self.words))
            missing = False
            for op, a in self.ops:
                if op != 2 or any(inp.measure[i].id == a[0] for i in range(inp.n_measure)):
                    continue
                if inp.n_measure == len(inp.measure):
                    inp.n_measure = 0
                item = inp.measure[inp.n_measure]
                item.id = int(a[0])
                item.w, item.h = measure(string(self.text, a, 6), a[1], a[3], a[4], a[5])
                inp.n_measure += 1
                missing = True
            if not missing:
                break
        self.controls = {}
        self.slide = None
        for op, a in self.ops:
            if op == 1:
                if self.slide or len(a) != 11:
                    raise ValueError("Invalid slide metadata")
                self.slide = dict(key=string(self.text, a, 9), title=string(self.text, a, 3),
                                  index=int(a[0]), count=int(a[1]))
                if not self.slide["key"] or key(self.slide["key"]) != a[2] or not 0 <= a[0] < a[1]:
                    raise ValueError("Inconsistent slide metadata")
            elif op == 33 and inp.n_mesh < len(inp.mesh):
                inp.mesh[inp.n_mesh] = int(a[0])
                inp.n_mesh += 1
            elif op == 50:
                name = string(self.text, a, 18)
                if key(name) != a[0] or name in self.controls or not name:
                    raise ValueError(f"Invalid or duplicate control {name!r}")
                label = string(self.text, a, 9)
                kind = ("button", "main", "slider", "segments", "toggle", "quiet")[int(a[1])]
                lo, hi = (0, label.count("\n")) if kind == "segments" else a[7:9]
                self.controls[name] = dict(label=label, kind=kind, bounds=list(a[2:6]), value=a[6],
                                           min=lo, max=hi, disabled=bool(a[17]))
        if not self.slide:
            raise ValueError("Missing slide metadata")
        if go and self.slide["key"] != go:
            raise ValueError(f"Requested slide {go!r}, reached {self.slide['key']!r}")
        if inp.physics:
            inp.n_body = self.engine.stage_simulate(self.worlds, inp.dt, self.data, len(self.words),
                                                    inp.bodies, len(inp.bodies) * 11)
            check(self.engine)
            if inp.n_body > len(inp.bodies):
                raise ValueError("Physics pose buffer overflow")

    def fingerprints(self):
        # Separate fingerprints distinguish a changed simulation from a drawing-only edit.
        poses = memoryview(self.input.bodies).cast("B")[:44 * self.input.n_body]
        return [hashlib.blake2b(data, digest_size=16).hexdigest()
                for data in (self.state, poses, self.words, self.text)]
