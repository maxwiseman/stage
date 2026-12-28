"""Exercise the extracted Windows distribution, independent of the source tree."""
import argparse
from pathlib import Path
import json
import os
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]


def imports():
    # Keep the archive check in step with the actual P/Invokes, including
    # scene features that a machine without a GPU cannot exercise.
    src = ROOT / "host/windows"
    return {
        "renderer": re.findall(r"extern \w+ (stage_\w+)\(", (src / "Scene.cs").read_text(encoding="utf-8")),
        "engine": re.findall(r'EntryPoint = "(\w+)"', (src / "Playback.cs").read_text(encoding="utf-8")),
    }


def files(bundle):
    names = {p.name.lower() for p in bundle.iterdir() if p.is_file()}
    required = {"stage.exe", "stageplayer.exe", "stageplayer.dll", "microsoft.winui.dll",
                "microsoft.graphics.canvas.dll", "microsoft.graphics.canvas.interop.dll",
                "microsoft.ui.xaml.dll", "wasmtime.dll",
                "coreclr.dll", "renderer.dll", "engine.dll", "wgpu_native.dll", "vcruntime140.dll",
                "wasmtime.dotnet.dll", "winrt.runtime.dll", "stageplayer.runtimeconfig.json"}
    if missing := required - names:
        raise SystemExit(f"Incomplete Windows archive, missing {sorted(missing)}")
    # Dependency indexes (e.g. Microsoft.UI.Xaml.pri) cannot substitute for
    # the resources used by the application itself.
    indexes = sorted(name for name in names if name.endswith(".pri"))
    print("WinUI resource indexes:", indexes, flush=True)
    if not names.intersection({"resources.pri", "stageplayer.pri"}):
        raise SystemExit("Missing StagePlayer resource index")
    for item in ["runtime/stage.wgsl", "runtime/engine.wasm", "sdk/package.blood",
                 "Starter/package.blood", "web/wire.js", "Examples/Inertia.stage/models.sgm",
                 "Examples/Inertia.stage/deck.wasm", "Examples/Controls.stage/deck.wasm"]:
        assert (bundle / item).is_file(), item
    if os.name == "nt":
        import ctypes
        with os.add_dll_directory(str(bundle)):
            for library, symbols in imports().items():
                assert symbols, f"Cannot find the bindings for {library}"
                dll = ctypes.WinDLL(str(bundle / f"{library}.dll"))
                for name in symbols:
                    getattr(dll, name)


def test(bundle, temp, gpu):
    cli = bundle / "stage.exe"
    exe = bundle / "StagePlayer.exe"

    def run(*args, env=None):
        subprocess.run(args, cwd=temp, check=True, timeout=180, env=env)

    source = temp / "New talk"
    run(cli, "new", source)
    run(cli, "check", source)
    starter = temp / "Starter.stage"
    inertia = temp / "Moving deck.stage"
    controls = temp / "Controls.stage"
    # Exercise both a procedural shader and one sampling a rendered layer.
    forge = temp / "Calculus Forge.stage"
    moths = temp / "Moths.stage"
    for deck, output in [(source, starter), (ROOT / "decks/inertia", inertia), (ROOT / "tools/controls", controls),
                         (ROOT / "decks/calculus_forge", forge), (ROOT / "decks/moths", moths)]:
        run(cli, "build", deck, "--out", output)
        assert (output / "deck.wasm").read_bytes()[:4] == b"\0asm"
        assert not list(output.rglob("*.blood"))
    env = dict(os.environ, PATH=str(bundle) + os.pathsep + os.environ["PATH"])
    run("dotnet", "run", "--project", ROOT / "tools/windows/PlayerProbe.csproj", "-c", "Release",
        "--", inertia, starter, controls, *([bundle / "runtime/stage.wgsl"] if gpu else []), env=env)

    # No SDK, local developer tools or server needed to open a presentation.
    env = dict(os.environ, PATH=os.path.join(os.environ["SystemRoot"], "System32"))
    run(cli, "check", inertia, env=env)
    gallery = bundle / "Examples/Controls.stage"
    example = bundle / "Examples/Inertia.stage"
    for saved in (gallery, example):
        run(cli, "check", saved, env=env)
        assert not list(saved.rglob("*.blood"))
    launches = [(starter, "title", 0), (gallery, "controls", 24), (forge, "opening", None), (moths, "start", None)]
    if gpu:
        launches.append((example, "hook", None))
    for deck, key, count in launches:
        print(f"Launching {deck.name} in WinUI", flush=True)
        report = temp / f"{key}.json"
        err = Path(str(report) + ".error")
        # A startup exception can terminate WinUI before a window exists to
        # write the smoke report. Only surface a log updated by this launch.
        log = Path(os.environ["LOCALAPPDATA"]) / "Stage/last-error.txt"
        before = log.stat().st_mtime_ns if log.exists() else None
        try:
            run(exe, "--smoke", report, deck, env=env)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as failure:
            status = Path(str(report) + ".status")
            phase = status.read_text(encoding="utf-8") if status.exists() else "starting the WinUI runtime"
            print(f"StagePlayer stopped while {phase}", flush=True)
            if err.exists():
                raise RuntimeError(err.read_text(encoding="utf-8")) from failure
            if log.exists() and log.stat().st_mtime_ns != before:
                raise RuntimeError(log.read_text(encoding="utf-8")) from failure
            raise
        if err.exists():
            raise RuntimeError(err.read_text(encoding="utf-8"))
        data = json.loads(report.read_text())
        assert data["frames"] >= 4 and data["key"] == key, data
        if count is not None:
            assert data["controls"] == count, data
    print("WinUI audience playback, 2D shaders, native controls, compilation, Wasm and physics passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("--files", action="store_true", help="Only inspect distribution contents")
    parser.add_argument("--gpu", action="store_true", help="Also run the 3D scene on a Windows GPU")
    options = parser.parse_args()
    directory = options.bundle.resolve()
    files(directory)
    if not options.files:
        with tempfile.TemporaryDirectory(prefix="Stage smoke ") as work:
            test(directory, Path(work), options.gpu)
