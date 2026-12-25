"""Build the standalone Blood renderer, separate from reloadable decks."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(sys._MEIPASS) if getattr(sys, "frozen", False) else Path(__file__).resolve().parents[2]
ENGINE = ROOT / "engine"
OUT = ROOT / ".stage/gpu"
NATIVE = OUT / "native"
RELEASE = "v27.0.4.1"  # macOS needs the shared-queue accessor in this release.
ARCHIVE = "wgpu-macos-aarch64-release.zip"
DIGEST = "214fa6aa3a6d011643f1dcbc5a971db6f9d110f97f94a4c0b7e1e31271ef3b00"


def wgpu():
    marker = NATIVE / "wgpu-native-meta/wgpu-native-git-tag"
    if marker.is_file() and marker.read_text().strip() == RELEASE and (NATIVE/"lib/libwgpu_native.dylib").exists():
        return
    archive = OUT / "wgpu.zip"
    if not archive.is_file() or hashlib.sha256(archive.read_bytes()).hexdigest() != DIGEST:
        url = f"https://github.com/gfx-rs/wgpu-native/releases/download/{RELEASE}/{ARCHIVE}"
        subprocess.run(["curl", "-fsSL", "--retry", "2", url, "-o", archive], check=True)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Unexpected wgpu-native archive checksum")
    with zipfile.ZipFile(archive) as z:
        z.extractall(NATIVE)


def changed(target, sources):
    return not target.exists() or any(f.stat().st_mtime_ns > target.stat().st_mtime_ns for f in sources)


def compile_blood(wasm):
    suffix = "dll" if os.name == "nt" else "dylib" if sys.platform == "darwin" else "so"
    result = OUT / ("engine.wasm" if wasm else f"engine.{suffix}")
    sources = [p for p in ENGINE.glob("*.blood") if p.is_file()]  # not the .blood cache
    if changed(result, [*sources, Path(__file__)]) or (not wasm and not (OUT/"engine.h").exists()):
        with tempfile.TemporaryDirectory(dir=OUT) as t:
            work = Path(t)
            for p in sources:
                shutil.copyfile(p, work/p.name)
            args = ["--target", "wasm32-unknown-unknown"] if wasm else ["--emit-header", "engine.h"]
            (work/"objects").mkdir()
            subprocess.run(["blood", "--no-color", "build", "stage_engine", "--emit", "cdylib", *args, "-o", result.name],
                           cwd=work, check=True, env=dict(os.environ, BLOOD_OBJ_CACHE=str(work/"objects")))
            if not wasm:
                (work/"engine.h").replace(OUT/"engine.h")
            (work/result.name).replace(result)
    return result


def shader(probe=False):
    src = ENGINE / "shaders"
    paths = [src/"common.wgsl"]
    if probe:
        paths.append(src/"probe.wgsl")
    else:
        paths += sorted(p for p in src.glob("*.wgsl") if p.name not in ("probe.wgsl","common.wgsl"))
    if not probe:
        paths.append(ENGINE/"scene.wgsl")
    out = OUT / ("probe.wgsl" if probe else "stage.wgsl")
    text = "\n".join(p.read_text() for p in paths)
    if not out.exists() or text!=out.read_text():
        out.write_text(text)
    return out


def native(name):
    wgpu()
    lib = compile_blood(False)
    gpu = ENGINE / "native"
    source = gpu/"bridge.c" if name=="renderer.dylib" else Path(__file__).parent/(name+".m")
    target = OUT/name
    if changed(target,[source, gpu/"gpu.c", gpu/"gpu.h", gpu/"scene.inc", lib, Path(__file__)]):
        opts = ["-dynamiclib"] if name=="renderer.dylib" else ["-fobjc-arc","-framework","Metal","-framework","Foundation"]
        subprocess.run(["clang","-Wall","-O3","-std=gnu11","-I",OUT,"-I",NATIVE/"include","-I",gpu,*opts,
                        gpu/"gpu.c",source,"-L",NATIVE/"lib","-lwgpu_native","-lz",lib,
                        "-Wl,-rpath,@loader_path","-Wl,-rpath,@loader_path/native/lib","-o",target],check=True)
    return target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["probe","web","native","engine"])
    args = parser.parse_args()
    mode = args.mode
    if mode in ( "native", "probe") and sys.platform != "darwin":
        parser.error("Use engine to build the shared library and shaders for a native host, or web for the browser")
    OUT.mkdir(parents=True,exist_ok=True)
    source = shader(mode=="probe")
    if mode == "engine":
        compile_blood(False)
    if mode in ("probe","web"):
        compile_blood(True)
    if mode=="probe":
        shutil.copyfile(ROOT/"web/gpu.js",OUT/"gpu.js")
        shutil.copyfile(Path(__file__).with_name("probe.html"),OUT/"probe.html")
        subprocess.run([native("probe"),source,OUT/"native-"],check=True)
        print("Serve .stage/gpu on localhost and open probe.html to compare the browser pixels.")
    if mode=="native":
        native("renderer.dylib")


if __name__ == "__main__":
    main()
