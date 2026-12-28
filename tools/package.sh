#!/usr/bin/env bash
# Package the release CLI with the shared Blood runtime.
set -euo pipefail
cd "$(dirname "$0")/.."
case "$(uname -sm):$1" in
    "Darwin arm64:macos-arm64"|"Linux x86_64:linux-x86_64"|MINGW*" x86_64:windows-x86_64") ;;
    *) echo "Build $1 on a matching runner" >&2; exit 1 ;;
esac
name="stage-$1"
mkdir -p .stage/dist
work=$(mktemp -d .stage/package.XXXXXX)
if [[ "$1" == windows-* ]]; then python tools/gpu/build.py web
else python3 tools/gpu/build.py web
fi
bundle="$work/$name"
mkdir -p "$bundle"/{sdk,web,runtime}
cp -R starter "$bundle/Starter"
cp sdk/*.blood "$bundle/sdk/"
cp package.lock "$bundle/"
printf 'Workspace { members: ["sdk"], toolchain: "0.0.22" }\n' > "$bundle/workspace.blood"
cp web/*.{html,css,js} "$bundle/web/"
cp .stage/gpu/{engine.wasm,stage.wgsl} "$bundle/runtime/"
blood --no-color pkg fetch

case "$1" in
    macos-arm64|linux-x86_64)
        mkdir -p "$bundle/libexec"
        blood --no-color build author.main --release -o "$PWD/$bundle/libexec/stage-build"
        blood --no-color build host.main --release -o "$PWD/$bundle/libexec/stage"
        python3 tools/gpu/build.py native
        if [[ "$1" == macos-* ]]; then
            ext=dylib
            for tool in stage stage-build; do
                codesign --force --sign - --timestamp=none --entitlements tools/macos/Stage.entitlements "$bundle/libexec/$tool"
            done
        else ext=so; fi
        cp .stage/gpu/{engine."$ext",stage-runtime."$ext",renderer."$ext",stage.wgsl} .stage/gpu/native/lib/libwgpu_native."$ext" "$bundle/libexec/"
        cp stage "$bundle/"
        COPYFILE_DISABLE=1 tar -czf ".stage/dist/$name.tar.gz" -C "$work" "$name"
        ;;
    windows-x86_64)
        blood --no-color build author.main --release -o "$PWD/$bundle/stage.exe"
        python tools/gpu/build.py native
        cp .stage/gpu/{engine.dll,renderer.dll,native/lib/wgpu_native.dll} "$bundle/"
        python tools/windows/package.py "$bundle" ".stage/dist/$name"
        ;;
esac
rm -rf -- "$work"
