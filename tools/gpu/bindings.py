"""Keep each pass's resource list in coast.blood in step with its WGSL.

WebGPU derives a pass layout from the resources its entry points reach. Walk
the same call graph here, so a helper that starts reading a texture cannot
leave a pass with a stale list. `--write` updates the plan in place.
"""
import argparse
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
PLAN = ROOT / "engine/coast.blood"
SHADERS = ROOT / "engine/shaders"


def reachable():
    source = "\n".join(p.read_text() for p in sorted(SHADERS.glob("*.wgsl")) if p.name != "probe.wgsl")
    source = re.sub(r"//[^\n]*", "", source)
    resources = {name: int(slot) for slot, name in
                 re.findall(r"@binding\((\d+)\)\s*var(?:<[^>]*>)?\s+(\w+)", source)}
    bodies = {}
    for match in re.finditer(r"\bfn\s+(\w+)\s*\(", source):
        # A return type can hold attributes but never a brace.
        start = source.index("{", match.end())
        depth, end = 0, start
        while True:
            depth += {"{": 1, "}": -1}.get(source[end], 0)
            end += 1
            if depth == 0:
                break
        bodies[match[1]] = source[match.end():end]
    uses = {}
    for name, body in bodies.items():
        # Skip member names, and locals that shadow a resource.
        words = set(re.findall(r"(?<![\w.])([A-Za-z_]\w*)", body))
        words -= set(re.findall(r"\b(?:let|var)\s+(\w+)", body))
        words -= set(re.findall(r"(\w+)\s*:", body.split("{", 1)[0]))
        uses[name] = words

    def visit(name, seen):
        if name in seen:
            return set()
        seen.add(name)
        found = {resources[w] for w in uses[name] if w in resources}
        for word in uses[name]:
            if word in bodies:
                found |= visit(word, seen)
        return found
    return bodies, visit


def update(text):
    bodies, visit = reachable()

    def entries(match):
        kind, ident = match[1], match[2]
        stages = ["cs"] if kind == "compute" else ["vs", "fs"]
        slots = set()
        for stage in stages:
            slots |= visit(stage + ident, set())
        return match[0][:match.start(3)-match.start(0)] + ", ".join(map(str, sorted(slots)))+"])"
    return re.sub(r"p\.(compute|draw|mesh)\((\d+),[^\n]*\[([^\]]*)\]\)", entries, text)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    before = PLAN.read_text()
    after = update(before)
    if before == after:
        return
    if args.write:
        PLAN.write_text(after)
        return
    for a, b in zip(before.splitlines(), after.splitlines()):
        if a != b:
            print("-", a.strip(), "\n+", b.strip())
    raise SystemExit("Pass bindings are out of date. Run tools/gpu/bindings.py --write.")


if __name__ == "__main__":
    main()
