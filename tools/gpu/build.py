"""Build the standalone Blood renderer, separate from reloadable decks."""
import argparse
import os
import platform
from pathlib import Path
import shlex
import shutil
import subprocess
import sys
import tempfile
import zipfile

if __package__:
    from .asset_io import file_digest
else:
    from asset_io import file_digest

ROOT = Path(sys._MEIPASS) if getattr(sys, "frozen", False) else Path(__file__).resolve().parents[2]
ENGINE = ROOT / "engine"
OUT = ROOT / ".stage/gpu"
NATIVE = OUT / "native"
RELEASE = "v27.0.4.1"  # macOS needs the shared-queue accessor in this release.
DIGESTS = {
    "macos-aarch64": "214fa6aa3a6d011643f1dcbc5a971db6f9d110f97f94a4c0b7e1e31271ef3b00",
    "windows-x86_64-msvc": "cbb15ac6499476bd555190922142a466ba91ec9032cc6bef5e59063e829425ea",
    "linux-x86_64": "9385b8a9e4e6f0b00264757577511097104fedf6db7819aa3e34a106c3dc0a42",
    "linux-aarch64": "0d8b0172ccc811a811d6813c2d97e0a7e89926f8f618694b595a8c9f7f89e059",
}


def wgpu():
    name = "macos-aarch64" if sys.platform == "darwin" else f"linux-{platform.machine()}"
    if os.name == "nt" and platform.machine().lower() in ("amd64", "x86_64"):
        name = "windows-x86_64-msvc"
    if name not in DIGESTS:
        raise SystemExit(f"No pinned wgpu-native library for {name}")
    library = "libwgpu_native.dylib" if sys.platform == "darwin" else "libwgpu_native.so"
    if os.name == "nt":
        library = "wgpu_native.dll"
    marker = NATIVE / "wgpu-native-meta/wgpu-native-git-tag"
    if marker.is_file() and marker.read_text().strip() == RELEASE and (NATIVE/"lib"/library).exists():
        return
    archive = OUT / "wgpu.zip"
    if not archive.is_file() or file_digest(archive).hex() != DIGESTS[name]:
        url = f"https://github.com/gfx-rs/wgpu-native/releases/download/{RELEASE}/wgpu-{name}-release.zip"
        subprocess.run(["curl", "-fsSL", "--retry", "2", url, "-o", archive], check=True)
        if file_digest(archive).hex() != DIGESTS[name]:
            raise ValueError("Unexpected wgpu-native archive checksum")
    with zipfile.ZipFile(archive) as z:
        z.extractall(NATIVE)


def changed(target, sources):
    try:
        built = target.stat().st_mtime_ns
    except FileNotFoundError:
        return True
    return any(f.stat().st_mtime_ns > built for f in sources)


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
        opts = ["-dynamiclib", "-mmacosx-version-min=26.0"] if name=="renderer.dylib" else ["-fobjc-arc","-framework","Metal","-framework","Foundation"]
        subprocess.run(["clang","-Wall","-O3","-std=gnu11","-I",OUT,"-I",NATIVE/"include","-I",gpu,*opts,
                        gpu/"gpu.c",source,"-L",NATIVE/"lib","-lwgpu_native","-lz",lib,
                        "-Wl,-rpath,@loader_path","-Wl,-rpath,@loader_path/native/lib","-o",target],check=True)
    return target


def linux():
    """Keep GUI dependencies out of the CLI, check and Blood unit tests."""
    wgpu()
    lib = compile_blood(False)
    gpu, host = ENGINE / "native", ROOT / "host"
    ui = host / "linux"
    target = OUT / "renderer.so"
    sources = [gpu / "gpu.c", *(ui / s for s in ("render.c", "scene.c", "glyphs.c", "effects.c", "window.c"))]
    if not changed(target, [*sources, *ui.glob("*.h"), host/"runtime/view.h", host/"native/stage.h", host/"native/wire.h",
                            gpu/"gpu.h", gpu/"scene.inc", lib, Path(__file__)]):
        return
    try:
        flags = subprocess.check_output(["pkg-config", "--cflags", "--libs", "gtk+-3.0", "epoxy"], text=True)
    except (OSError, subprocess.CalledProcessError):
        raise SystemExit("Linux rendering needs pkg-config and the GTK 3 and libepoxy development packages")
    subprocess.run([os.environ.get("BLOOD_CC", "clang"), "-Wall", "-O3", "-std=gnu11",
                    "-I", OUT, "-I", NATIVE/"include", "-I", gpu, "-fPIC", "-shared", *sources,
                    *shlex.split(flags), "-L", NATIVE/"lib", "-lwgpu_native", "-lz", "-lm",
                    "-L", OUT, "-l:engine.so", "-Wl,-z,defs", "-Wl,-rpath,$ORIGIN:$ORIGIN/native/lib",
                    "-o", target], check=True)


def windows_zlib(prefix):
    # vcpkg's MSVC static build uses libzs.lib with zlib 1.4.
    # Older releases named the same archive zlib.lib or zlibstatic.lib.
    lib = prefix / "lib"
    if (prefix / "include/zlib.h").is_file():
        for name in ("libzs.lib", "zlib.lib", "zlibstatic.lib"):
            if (lib / name).is_file():
                return lib / name
    found = sorted(p.name for p in lib.glob("*.lib"))
    raise SystemExit(f"Cannot find static zlib in {prefix} (libraries: {found}). "
                     "Set STAGE_ZLIB to the x64-windows-static-md prefix. See docs/windows.md.")


def windows():
    """Link the same C renderer and Blood engine used on the other desktops."""
    import re
    wgpu()
    compile_blood(False)
    zlib = Path(os.environ.get("STAGE_ZLIB", OUT / "zlib"))
    archive = windows_zlib(zlib)
    print(f"Linking {archive}", flush=True)
    # The compiler writes a DLL, but the linker's temporary import library
    # isn't a public output. Derive its exports from the emitted header.
    names = re.findall(r"^extern \w+ (stage_\w+)\(", (OUT/"engine.h").read_text(), re.M)
    definition = OUT / "engine.def"
    definition.write_text("LIBRARY engine.dll\nEXPORTS\n" + "\n".join(names) + "\n")
    subprocess.run(["lld-link", "/lib", "/machine:x64", f"/def:{definition}", f"/out:{OUT/'engine.lib'}"], check=True)
    functions = ["stage_gpu_create", "stage_gpu_free", "stage_gpu_load", "stage_gpu_budget",
                 "stage_gpu_fixed_scale", "stage_gpu_readback", "stage_scene_create", "stage_scene_free",
                 "stage_scene_image", "stage_scene_draw", "stage_scene_mesh"]
    dll = OUT / "renderer.dll"
    subprocess.run(["clang", "-O3", "-std=gnu11", "-fuse-ld=lld", "-fms-runtime-lib=dll", "-shared",
                    "-I", OUT, "-I", NATIVE/"include", "-I", zlib/"include", ENGINE/"native/gpu.c",
                    OUT/"engine.lib", NATIVE/"lib/wgpu_native.dll.lib", archive,
                    *[f"-Wl,/export:{name}" for name in functions], "-o", dll], check=True)


def runtime():
    """Compile the native Wasm adapter without loading GTK or the GPU."""
    host = ROOT / "host"
    mac = sys.platform == "darwin"
    target = OUT / ("stage-runtime.dylib" if mac else "stage-runtime.so")
    source = host / "runtime/wasm.c"
    engine = compile_blood(False)
    if not changed(target, [source, source.with_name("runtime.h"), host / "native/stage.h",
                            host / "native/wire.h", engine, Path(__file__)]):
        return
    if mac:
        flags = ["-dynamiclib", "-mmacosx-version-min=26.0", "-framework", "JavaScriptCore",
                 engine, "-Wl,-rpath,@loader_path"]
    else:
        js = subprocess.check_output(["pkg-config", "--cflags", "--libs", "javascriptcoregtk-4.1"], text=True)
        flags = ["-shared", "-fPIC", *shlex.split(js), "-L", OUT, "-l:engine.so", "-Wl,-z,defs", "-Wl,-rpath,$ORIGIN"]
    subprocess.run(["clang", "-O2", "-Wall", "-std=gnu11", "-I", OUT, source, *flags, "-o", target], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["probe","web","native","engine"])
    args = parser.parse_args()
    mode = args.mode
    if (mode=="native" and sys.platform not in ("darwin","linux","win32")) or (mode=="probe" and sys.platform!="darwin"):
        parser.error("Use engine to build the shared library and shaders for a native host, or web for the browser")
    OUT.mkdir(parents=True,exist_ok=True)
    source = shader(mode=="probe")
    if os.name == "nt" and mode in ("native", "engine"):
        if mode == "native":
            windows()
        else:
            compile_blood(False)
        return
    if mode in ("engine", "native"):
        runtime()
    if mode in ("probe","web"):
        compile_blood(True)
    if mode=="probe":
        shutil.copyfile(ROOT/"web/gpu.js",OUT/"gpu.js")
        shutil.copyfile(Path(__file__).with_name("probe.html"),OUT/"probe.html")
        subprocess.run([native("probe"),source,OUT/"native-"],check=True)
        print("Serve .stage/gpu on localhost and open probe.html to compare the browser pixels.")
    if mode=="native" and sys.platform=="linux":
        linux()
    elif mode=="native":
        native("renderer.dylib")


if __name__ == "__main__":
    main()
