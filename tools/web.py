"""Build a browser player, optionally following edits in a local deck."""

import argparse
import contextlib
import functools
import hashlib
import http.server
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from typing import ClassVar

from gpu import build as renderer

ROOT = renderer.ROOT
RUNTIME = ROOT / "runtime"
# A single-file release unpacks to a temporary directory. Exports must survive exit.
CACHE = (Path.cwd() if RUNTIME.is_dir() else ROOT) / ".stage"
ASSETS = {".glb", ".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".svg", ".avif"}


def engine():
    if RUNTIME.is_dir():
        return RUNTIME
    # Keep the large runtime independent of the fast Blood rebuild loop.
    out = CACHE / "distribution"
    tool = CACHE / "toolchain/bin/wasm-bindgen"
    if not tool.exists():
        tool = shutil.which("wasm-bindgen")
    if not tool:
        raise SystemExit("Install wasm-bindgen-cli 0.2.130 (see README.md)")
    target = ROOT / "bevy/target"
    subprocess.run(
        [
            "cargo",
            "build",
            "--locked",
            "--manifest-path",
            ROOT / "bevy/Cargo.toml",
            "--profile",
            "distribution",
            "--target",
            "wasm32-unknown-unknown",
            "--target-dir",
            target,
        ],
        check=True,
    )
    binary = target / "wasm32-unknown-unknown/distribution/stage_bevy.wasm"
    if (
        not (out / "engine.js").exists()
        or not (out / "engine_bg.wasm").exists()
        or (out / "engine_bg.wasm").stat().st_mtime_ns < max(
            binary.stat().st_mtime_ns, Path(__file__).stat().st_mtime_ns
        )
    ):
        subprocess.run(
            [
                tool,
                "--target",
                "web",
                "--out-dir",
                out,
                "--out-name",
                "engine",
                "--no-typescript",
                "--remove-name-section",
                "--remove-producers-section",
                binary,
            ],
            check=True,
        )
    return out


def source_files(path):
    for p in path.rglob("*"):
        if any(
            s.startswith(".") or s in {"node_modules", "proposals"}
            for s in p.relative_to(path).parts
        ):
            continue
        if (
            p.is_file()
            and not p.is_symlink()
            and p.suffix.lower() in ASSETS | {".blood"}
        ):
            yield p


def stamp(deck):
    paths = [p for d in (ROOT / "sdk", deck) for p in source_files(d)]
    manifest = deck / "environments"
    if manifest.is_file():
        paths.append(manifest)
        paths.extend(p for p in renderer.ENGINE.glob("*.blood") if p.is_file())
        paths.extend((renderer.ENGINE / "shaders").glob("*.wgsl"))
        paths.extend((renderer.ENGINE / "assets").glob("*.stagepack"))
    return sorted(
        (str(p), p.stat().st_mtime_ns, p.stat().st_size)
        for p in paths
    )


def layout(header):
    """Copy only fields, never trailing padding where a new default may live."""
    state = re.search(r"extern void deck_init\((\w+) \*", header)[1]
    declarations = dict(re.findall(r"typedef struct (\w+) \{([^}]+)\}", header))
    sizes = {k: int(v) for k, v in re.findall(r"sizeof\((\w+)\) == (\d+)", header)}
    align = {k: int(v) for k, v in re.findall(r"alignof\((\w+)\) == (\d+)", header)}
    assert sizes["stage_Motion"] == 44, "Update physics pose stride in the web player and engine"
    assert sizes["stage_Input"] == 5392, (
        "Update the web input layout to match the Stage SDK"
    )
    for ty in ["bool", "float", "double"] + [
        f"{s}int{n}_t" for n in (8, 16, 32, 64) for s in ("", "u")
    ]:
        size = {"bool": 1, "float": 4, "double": 8}.get(ty) or int(
            re.search(r"\d+", ty)[0]
        ) // 8
        sizes[ty] = align[ty] = size

    def fields(name):
        offset = 0
        result = []
        for line in declarations[name].strip().splitlines():
            ty, field = line.strip().split()
            offset = (offset + align[ty] - 1) // align[ty] * align[ty]
            count = 1
            for n in re.findall(r"\[(\d+)\]", field):
                count *= int(n)
            offset += sizes[ty] * count
            result.append(
                [ty, field, offset, fields(ty) if ty in declarations else None]
            )
        assert offset <= sizes[name]
        return result

    return fields(state)


def remove_obsolete(out, manifest):
    # Only remove old content-addressed outputs. Leave user files untouched.
    keep = {manifest["wasm"], *manifest["assets"].values(), *manifest.get("gpu", {}).values()}
    for path in out.iterdir():
        if path.name in keep or path.suffix not in ASSETS | {".wasm", ".wgsl", ".stagepack"}:
            continue
        if (
            re.fullmatch("[0-9a-f]{24}", path.stem)
            and path.is_file()
            and not path.is_symlink()
            and hashlib.sha256(path.read_bytes()).hexdigest().startswith(path.stem)
        ):
            path.unlink()


def publish(deck, out, live):
    name = re.search(r'name:\s*"([^"]+)"', (deck / "package.blood").read_text())[1]
    with tempfile.TemporaryDirectory(dir=CACHE) as t:
        root = Path(t)
        for src, sub in [(deck, "deck"), (ROOT / "sdk", "sdk")]:
            for p in source_files(src):
                dest = root / sub / p.relative_to(src)
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(p, dest)
        shutil.copyfile(ROOT / "package.lock", root / "package.lock")
        (root / "workspace.blood").write_text(
            'Workspace { members: ["sdk", "deck"], toolchain: "0.0.22" }\n'
        )
        env = dict(os.environ, BLOOD_OBJ_CACHE=str(root / "objs"))
        (root / "objs").mkdir()
        subprocess.run(
            [
                "blood",
                "--no-color",
                "build",
                name,
                "--target",
                "wasm32-unknown-unknown",
                "--emit",
                "cdylib",
                "--emit-header",
                "deck.h",
                "-o",
                "deck.wasm",
            ],
            cwd=root,
            env=env,
            check=True,
        )
        fields = layout((root / "deck.h").read_text())

        def store(p):
            key = hashlib.sha256(p.read_bytes()).hexdigest()[:24] + p.suffix.lower()
            if not (out / key).exists():
                shutil.copyfile(p, out / key)
            return key

        assets = {}
        for p in source_files(root / "deck"):
            if p.suffix.lower() not in ASSETS:
                continue
            path = p.relative_to(root / "deck").as_posix()
            if p.suffix.lower() in {".tif", ".tiff"}:
                converted = root / "converted.png"
                if shutil.which("sips"):
                    subprocess.run(
                        ["sips", "-s", "format", "png", p, "--out", converted],
                        check=True,
                    )
                else:
                    subprocess.run(["magick", p, converted], check=True)
                p = converted
            assets[path] = store(p)
        manifest = {
            "name": name,
            "layout": fields,
            "wasm": store(root / "deck.wasm"),
            "assets": assets,
            "live": live,
            "revision": str(time.time_ns()),
        }
        names = renderer.environments(deck / "environments")
        if names:
            renderer.OUT.mkdir(parents=True, exist_ok=True)
            manifest["gpu"] = {
                "planner": store(renderer.compile_blood(True)),
                "shader": store(renderer.shader(False)),
                **{name: store(renderer.ENGINE / "assets" / (name + ".stagepack"))
                   for name in names},
            }
        # The browser must never see a manifest referencing a half-written module.
        temp = out / ".next"
        temp.write_text(json.dumps(manifest))
        temp.replace(out / "deck.json")
        if not live:
            remove_obsolete(out, manifest)
        print(f"Published {name} ({manifest['wasm']})", flush=True)


def watch(deck, out, previous):
    while True:
        time.sleep(0.35)
        try:
            current = stamp(deck)
            if current != previous:
                previous = current
                publish(deck, out, True)
        # Also tolerate half-written source files and malformed compiler output.
        except (
            OSError,
            subprocess.CalledProcessError,
            ValueError,
            AssertionError,
            KeyError,
            TypeError,
            IndexError,
        ) as err:
            print("Build rejected. Keeping the current presentation.", err, flush=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map: ClassVar = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["web", "export"])
    parser.add_argument("deck", type=Path)
    parser.add_argument("--web", action="store_true")
    parser.add_argument("--port", type=int, default=8764)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    deck = args.deck.resolve()
    live = args.mode == "web"
    if not (deck / "package.blood").is_file():
        parser.error("expected a deck folder")
    if args.mode == "export" and not args.web:
        parser.error("use ./stage export DECK --web")
    if live and args.out:
        parser.error("--out applies to static exports only")
    if RUNTIME.is_dir():
        if not shutil.which("blood") or not shutil.which("wasm-ld"):
            parser.error("Install Blood 0.0.22 and wasm-ld to compile decks")
        # Keep the frozen Python runtime's shared libraries out of compiler processes.
        if getattr(sys, "frozen", False) and sys.platform == "linux":
            os.environ.pop("LD_LIBRARY_PATH", None)
            if "LD_LIBRARY_PATH_ORIG" in os.environ:
                os.environ["LD_LIBRARY_PATH"] = os.environ["LD_LIBRARY_PATH_ORIG"]
        subprocess.run(["blood", "--no-color", "pkg", "fetch"], cwd=ROOT, check=True)
    CACHE.mkdir(exist_ok=True, parents=True)
    with contextlib.ExitStack() as stack:
        build(args, deck, live, parser, stack)


def build(args, deck, live, parser, stack):
    runtime = engine()
    if live:
        out = Path(
            stack.enter_context(tempfile.TemporaryDirectory(prefix="live-", dir=CACHE))
        )
    else:
        out = args.out or CACHE / ("web-" + deck.name)
        if out.exists() and any(out.iterdir()) and not (out / "deck.json").exists():
            parser.error("choose an empty export folder")
        out.mkdir(exist_ok=True, parents=True)
        if out.resolve().is_relative_to(deck):
            parser.error("export outside the source deck to keep assets separate")
    for src in (ROOT / "web", runtime):
        for p in src.iterdir():
            if p.suffix in {".html", ".js", ".css", ".wasm"}:
                shutil.copyfile(p, out / p.name)
    previous = stamp(deck)
    publish(deck, out, live)
    if not live:
        print(f"Static web export: {out.resolve()}")
        return
    with http.server.ThreadingHTTPServer(
        ("127.0.0.1", args.port), functools.partial(Handler, directory=str(out))
    ) as server:
        print(f"Stage live at http://127.0.0.1:{server.server_port}/", flush=True)
        threading.Thread(target=watch, args=(deck, out, previous), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
