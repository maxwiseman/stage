"""Keep each pass's resource list in step with its WGSL.

WebGPU derives a pass layout from the resources its entry points reach. Walk
the same call graph here, so a helper that starts reading a texture cannot
leave a pass with a stale list. `--write` updates the plan in place.
"""
import argparse
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
PLANS = [ROOT / "engine/plan.blood"]
SHADERS = ROOT / "engine/shaders"


def definitions(source):
    """One WGSL module contains both engine and deck functions. WGSL has no user overloads."""
    source = re.sub(r"//[^\n]*|/\*.*?\*/", " ", source, flags=re.S)
    bodies = {}
    for match in re.finditer(r"\bfn\s+(\w+)\s*\(", source):
        if match[1] in bodies:
            raise ValueError(f"Duplicate WGSL function {match[1]!r} in the combined shader")
        # A return type can hold attributes but never a brace.
        start = source.index("{", match.end())
        depth, end = 0, start
        while True:
            if end == len(source):
                raise ValueError(f"Unclosed WGSL function {match[1]!r}")
            depth += {"{": 1, "}": -1}.get(source[end], 0)
            end += 1
            if depth == 0:
                break
        bodies[match[1]] = source[match.end():end]
    return source, bodies


def reachable(extra):
    source = "\n".join(p.read_text() for p in sorted(SHADERS.glob("*.wgsl")) if p.name != "probe.wgsl")
    source += "\n" + (ROOT / "engine/scene.wgsl").read_text()
    source, bodies = definitions(source + "\n" + extra)
    # Group 1 is bound per mesh, independently of the pass plan.
    resources = {name: int(slot) for slot, name in
                 re.findall(r"@group\(0\)\s*@binding\((\d+)\)\s*var(?:<[^>]*>)?\s+(\w+)", source)}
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


def update(text, extra):
    bodies, visit = reachable(extra)

    def entries(match):
        kind, ident = match[1], match[2]
        if int(ident) <= 3:
            return match[0]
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
    plans = [(p, "") for p in PLANS]
    for gpu in [*(ROOT / "decks").glob("*/gpu"), ROOT / "tools/renderer/gpu"]:
        extra = "\n".join(p.read_text() for p in gpu.glob("*.wgsl"))
        plans.extend((p, extra) for p in gpu.parent.rglob("*.blood") if p.is_file() and ".blood" not in p.parts)
    for plan, extra in plans:
        before = plan.read_text()
        if "p.draw(" not in before and "p.mesh(" not in before and "p.compute(" not in before:
            continue
        try:
            after = update(before, extra)
        except ValueError as exc:
            raise SystemExit(f"{plan.relative_to(ROOT)}: {exc}") from exc
        if before == after:
            continue
        if args.write:
            plan.write_text(after)
            continue
        for a, b in zip(before.splitlines(), after.splitlines()):
            if a != b:
                print("-", a.strip(), "\n+", b.strip())
        raise SystemExit(f"{plan.name} bindings are out of date. Run tools/gpu/bindings.py --write.")


if __name__ == "__main__":
    main()
