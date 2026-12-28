"""Publish the native player into the CLI archive, including its C runtime."""
import os
from pathlib import Path
import shutil
import subprocess
import sys

from check import files

ROOT = Path(__file__).resolve().parents[2]


def runtime():
    # wgpu_native.dll and the MSVC-targeted Blood engine use the release CRT.
    # Search only the redistributable directory, never a system installation.
    if redist := os.environ.get("VCToolsRedistDir"):
        versions = [Path(redist)]
    else:
        vswhere = Path(os.environ["ProgramFiles(x86)"]) / "Microsoft Visual Studio/Installer/vswhere.exe"
        home = subprocess.check_output(
            [vswhere, "-latest", "-products", "*", "-requires", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64",
             "-property", "installationPath", "-utf8"], encoding="utf-8"
        ).strip()
        versions = sorted((Path(home) / "VC/Redist/MSVC").glob("14.*"), reverse=True) if home else []
    for base in versions:
        for folder in sorted(base.glob("x64/Microsoft.VC*.CRT"), reverse=True):
            if (folder / "vcruntime140.dll").is_file():
                return folder
    raise SystemExit("Missing the Visual C++ x64 redistributable. Check VCToolsRedistDir.")


def examples(worker, bundle):
    # Use the source workspace's dependencies and cache. Only the compiled
    # examples should end up in the distribution.
    for source, name in [("decks/inertia", "Inertia"), ("tools/controls", "Controls")]:
        subprocess.run([worker, "build", ROOT / source, "--out", bundle / "Examples" / f"{name}.stage"],
                       cwd=ROOT, env=dict(os.environ, STAGE_ROOT=str(ROOT)), check=True)


def publish(bundle, archive):
    examples(bundle / "stage.exe", bundle)
    subprocess.run(["dotnet", "publish", ROOT / "host/windows/StagePlayer.csproj", "-c", "Release",
                    "-r", "win-x64", "--self-contained", "-o", bundle], check=True)
    for dll in runtime().glob("vcruntime140*.dll"):
        shutil.copy2(dll, bundle / dll.name)
    files(bundle)
    shutil.make_archive(str(archive), "zip", bundle)


if __name__ == "__main__":
    publish(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
