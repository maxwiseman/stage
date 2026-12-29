"""Build Stage for Apple silicon, its offline authoring tools and a Finder ZIP."""
import argparse
import hashlib
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile

from check_app import check_dependencies

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CACHE = ROOT / ".stage"
BLOOD = "0.0.22"
ID = "com.maxwiseman.Stage"
WORKER = "Helpers/stage-build"
WASI = "wasi-sdk-27.0-arm64-macos"
WASI_SHA256 = "055c3dc2766772c38e71a05d353e35c322c7b2c6458a36a26a836f9808a550f8"


def run(*args, **kwargs):
    subprocess.run(args, check=True, **kwargs)


def sign(item, *, runs_wasm=False):
    # Only the two JavaScriptCore hosts need permission to JIT WebAssembly.
    options = ["--entitlements", HERE / "Stage.entitlements"] if runs_wasm else []
    run("codesign", "--force", "--sign", "-", "--timestamp=none", *options, item)


def wasm_backend(contents):
    # Blood emits LLVM IR. Only the WebAssembly backend and linker are needed
    # at authoring time. No C headers, sysroot, or WASI runtime go into Stage.
    archive = CACHE / (WASI + ".tar.gz")
    if not archive.exists():
        url = "https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-27/" + archive.name
        with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
            download = Path(tmp) / archive.name
            run("curl", "-fsSL", "--retry", "3", url, "-o", download)
            download.replace(archive)
    with archive.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != WASI_SHA256:
            raise SystemExit(f"Unexpected WASI SDK checksum. Remove {archive} and rebuild.")
    tools = {
        "bin/clang-20": "Helpers/clang",
        "bin/lld": "Helpers/wasm-ld",
        "lib/libLLVM.dylib": "Frameworks/libLLVM.dylib",
        "lib/libclang-cpp.dylib": "Frameworks/libclang-cpp.dylib",
    }
    with tarfile.open(archive, "r|gz") as source:
        for member in source:
            key = member.name.removeprefix(WASI + "/")
            if key in tools and member.isfile():
                dest = contents / tools.pop(key)
                with source.extractfile(member) as src, dest.open("wb") as dst:
                    shutil.copyfileobj(src, dst)
                dest.chmod(0o755)
                run("install_name_tool", "-rpath", "@loader_path/../lib", "@loader_path/../Frameworks", dest)
                sign(dest)
    if tools:
        raise SystemExit(f"Missing WebAssembly tools in {archive}: {list(tools)}")


def compiler(resources, blood):
    helpers = resources.parent / "Helpers"
    shutil.copy2(blood / "blood", helpers)
    shutil.copytree(blood / "std-store", resources / "std-store")
    # Blood's standard library checks the matching compiler image byte-for-byte.
    run("codesign", "--verify", "--strict", helpers / "blood")
    wasm_backend(resources.parent)
    shutil.copytree(blood / "share/skill", resources / "blood")
    (resources / "docs").mkdir()
    for name in ("agent-protocol.md", "motion.md", "rendering.md", "rehearsal.md"):
        shutil.copyfile(ROOT / "docs" / name, resources / "docs" / name)

    (resources / "sdk").mkdir()
    for source in (ROOT / "sdk").glob("*.blood"):
        if source.is_file():
            shutil.copyfile(source, resources / "sdk" / source.name)
    (resources / "workspace.blood").write_text('Workspace { members: ["sdk", "deck"], toolchain: "' + BLOOD + '" }\n')
    lock = ROOT / "package.lock"
    shutil.copyfile(lock, resources / "package.lock")
    # A dedicated verified cache keeps unrelated packages and Git clones out of
    # the app. Blood uses the receipts to resolve .Blood dependencies offline.
    packages = CACHE / "mac-packages" / hashlib.sha256(lock.read_bytes()).hexdigest()
    run(blood / "blood", "--no-color", "pkg", "fetch", cwd=ROOT,
        env=dict(os.environ, BLOOD_PKG_CACHE=str(packages)))
    target = resources / "packages"
    target.mkdir()
    for digest in re.findall(r'hash: "blake3:([a-f0-9]{64})"', lock.read_text()):
        shutil.copytree(packages / digest, target / digest)
    for receipt in packages.iterdir():
        if re.fullmatch(r"\.(git|tag|ws)-[a-f0-9]{64}", receipt.name):
            shutil.copyfile(receipt, target / receipt.name)

    # An SDK or compiler change must invalidate user builds even when the deck
    # has not changed since the previous version of Stage.
    digest = hashlib.sha256(WASI_SHA256.encode())
    for path in [lock, resources / "workspace.blood", resources / "std-store/sysroot.k2",
                 ROOT / "author/build.blood", ROOT / "author/entry.blood",
                 *sorted((resources / "sdk").glob("*.blood"))]:
        digest.update(path.name.encode() + b"\0" + path.read_bytes())
    (resources / "build-id").write_text(digest.hexdigest())

    notices = resources / "Licenses"
    shutil.copytree(HERE / "licenses", notices)
    for name in ("LICENSE", "THIRD-PARTY-NOTICES.md", "UNICODE-LICENSE.txt"):
        shutil.copyfile(blood / name, notices / ("Blood-" + name))


def worker(contents, blood):
    helper = contents / WORKER
    run(blood / "blood", "--no-color", "build", "author.main", "--release", "-o", helper, cwd=ROOT)
    sign(helper, runs_wasm=True)


def viewer(contents, blood):
    run(blood / "blood", "--no-color", "build", "host.main", "--release", "-o", contents / "MacOS/Stage", cwd=ROOT)
    run(sys.executable, ROOT / "tools/gpu/build.py", "native", cwd=ROOT)
    run(sys.executable, ROOT / "tools/gpu/build.py", "web", cwd=ROOT)
    gpu = CACHE / "gpu"
    libs = contents / "Frameworks"
    for source in ("engine.dylib", "stage-runtime.dylib", "renderer.dylib", "native/lib/libwgpu_native.dylib"):
        shutil.copy2(gpu / source, libs)
    for lib in libs.glob("*.dylib"):
        run("install_name_tool", "-id", "@rpath/" + lib.name, lib)
        sign(lib)
    resources = contents / "Resources"
    for name in ("stage.wgsl", "engine.wasm"):
        shutil.copyfile(gpu / name, resources / name)
    web = resources / "web"
    web.mkdir()
    for asset in (ROOT / "web").iterdir():
        if asset.is_file() and asset.suffix in {".html", ".css", ".js"}:
            shutil.copyfile(asset, web / asset.name)
    (libs / "stage.wgsl").symlink_to("../Resources/stage.wgsl")


def icon(contents, work):
    # Compile the Icon Composer layers and let actool name both the adaptive
    # icon in Assets.car and the fallback used by older icon readers.
    info = work / "icon.plist"
    run("xcrun", "actool", HERE / "Stage.icon", "--platform", "macosx", "--target-device", "mac",
        "--minimum-deployment-target", "26.0", "--app-icon", "Stage", "--standalone-icon-behavior", "all",
        "--compile", contents / "Resources", "--output-partial-info-plist", info,
        "--output-format", "human-readable-text", "--warnings", "--notices")
    return plistlib.loads(info.read_bytes())


def examples(contents, work):
    resources = contents / "Resources"
    home = work / "home"
    home.mkdir()
    # Prime both decks with the same offline authoring path used after install.
    for name, source, seed in [("Starter", ROOT / "starter", "starter-build"),
                               ("Inertia", ROOT / "decks/inertia", "example-build")]:
        deck = resources / name
        shutil.copytree(source, deck, ignore=shutil.ignore_patterns(".*", "*.py", "proposals", "__pycache__"))
        cache = work / "cache" / name
        run(contents / WORKER, resources, deck, cache / "work-live", work / (name + ".wasm"),
            env=dict(HOME=str(home), PATH="/nonexistent", CFFIXED_USER_HOME=str(home), STAGE_GPU_DIR=str(contents / "Frameworks")))
        shutil.copytree(cache / "build", resources / seed, ignore=shutil.ignore_patterns(".lock"))


def package(blood, version, archive):
    if (platform.system(), platform.machine()) != ("Darwin", "arm64"):
        raise SystemExit("Build Stage.app on Apple silicon.")
    if not (blood / "blood").is_file() or not (blood / "std-store").is_dir():
        raise SystemExit(f"Pass --blood with the extracted Blood {BLOOD} distribution directory.")
    os.environ["PATH"] = str(blood) + os.pathsep + os.environ["PATH"]
    os.environ["BLOOD_TOOLCHAIN"] = "local"
    if not subprocess.check_output([blood / "blood", "--version"], text=True).startswith(f"blood {BLOOD} "):
        raise SystemExit(f"Expected Blood {BLOOD}")
    CACHE.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
        work = Path(tmp)
        app = work / "Stage.app"
        contents = app / "Contents"
        for name in ("MacOS", "Helpers", "Frameworks", "Resources"):
            (contents / name).mkdir(parents=True)
        app_icon = icon(contents, work)
        (contents / "Info.plist").write_bytes(plistlib.dumps(dict(
            CFBundleIdentifier=ID, CFBundleExecutable="Stage", CFBundleName="Stage", CFBundlePackageType="APPL",
            CFBundleShortVersionString=version, CFBundleVersion=version, **app_icon,
            NSPrincipalClass="NSApplication",
            NSHighResolutionCapable=True, LSMinimumSystemVersion="26.0",
            UTExportedTypeDeclarations=[dict(UTTypeIdentifier=ID + ".presentation",
                UTTypeDescription="Stage Presentation", UTTypeConformsTo=["com.apple.package"],
                UTTypeTagSpecification={"public.filename-extension": ["stage"]})],
            CFBundleDocumentTypes=[
                dict(CFBundleTypeName="Stage Presentation", CFBundleTypeRole="Viewer", LSTypeIsPackage=True,
                     LSItemContentTypes=[ID + ".presentation"], LSHandlerRank="Owner"),
                dict(CFBundleTypeName="Stage deck folder", CFBundleTypeRole="Viewer",
                     LSItemContentTypes=["public.folder"], LSHandlerRank="None")],
        )))
        viewer(contents, blood)
        compiler(contents / "Resources", blood)
        worker(contents, blood)
        check_dependencies(contents)
        examples(contents, work)
        sign(app, runs_wasm=True)
        run("codesign", "--verify", "--deep", "--strict", app)

        if archive:
            zipfile = CACHE / "dist/stage-macos-arm64.zip"
            zipfile.parent.mkdir(exist_ok=True)
            run("ditto", "-c", "-k", "--keepParent", "--norsrc", app, work / zipfile.name)
            (work / zipfile.name).replace(zipfile)
            print(zipfile)
        output = ROOT / app.name
        if output.exists():
            if output.is_symlink() or not (output / "Contents/Resources/build-id").is_file():
                raise SystemExit(f"Refusing to replace an unrecognized app at {output}")
            output.rename(work / "previous.app")
        app.rename(output)
        print(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blood", type=Path, default=Path.home() / ".blood/toolchains" / ("v" + BLOOD))
    tag = re.match(r"^v(\d+\.\d+\.\d+)", os.environ.get("RELEASE_TAG") or os.environ.get("GITHUB_REF_NAME", ""))
    parser.add_argument("--version", default=tag[1] if tag else "0.1.0")
    parser.add_argument("--no-zip", action="store_true")
    args = parser.parse_args()
    package(args.blood.resolve(), args.version, not args.no_zip)
