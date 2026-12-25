#!/usr/bin/env bash
# Package the release CLI after web.engine() has built the shared web runtime.
set -euo pipefail
cd "$(dirname "$0")/.."
case "$(uname -sm):$1" in
    "Darwin arm64:macos-arm64"|"Linux x86_64:linux-x86_64"|MINGW*" x86_64:windows-x86_64") ;;
    *) echo "Build $1 on a matching runner" >&2; exit 1 ;;
esac
name="stage-$1"
work=$(mktemp -d .stage/package.XXXXXX)
mkdir -p .stage/dist
bundle="$work/$name"
mkdir -p "$bundle"/{sdk,web,runtime,engine}
cp sdk/*.blood "$bundle/sdk/"
cp package.lock "$bundle/"
printf 'Workspace { members: ["sdk"], toolchain: "0.0.22" }\n' > "$bundle/workspace.blood"
cp web/*.{html,css,js} "$bundle/web/"
cp .stage/distribution/{engine.js,engine_bg.wasm} "$bundle/runtime/"
cp -R engine/*.blood engine/shaders "$bundle/engine/"

case "$1" in
    macos-arm64)
        mkdir -p "$bundle"/{libexec,tools/gpu}
        blood --no-color pkg fetch
        blood --no-color build host.main --release -o "$PWD/$bundle/libexec/stage"
        cargo build --release --locked --manifest-path bevy/Cargo.toml --target-dir bevy/target
        cp bevy/target/release/libstage_bevy.dylib "$bundle/libexec/"
        cp stage "$bundle/"
        cp tools/{build-deck.sh,web.py} "$bundle/tools/"
        cp tools/gpu/build.py "$bundle/tools/gpu/"
        cp -R engine/native "$bundle/engine/"
        COPYFILE_DISABLE=1 tar -czf ".stage/dist/$name.tar.gz" -C "$work" "$name"
        ;;
    linux-x86_64|windows-x86_64)
        # Keep the SDK and player inside the executable on both browser platforms.
        (cd "$work" && python -m PyInstaller --onefile --name stage --add-data "$name:." ../../tools/web.py)
        if [[ "$1" == windows-* ]]; then
            python -m zipfile -c ".stage/dist/$name.zip" "$work/dist/stage.exe"
        else
            tar -czf ".stage/dist/$name.tar.gz" -C "$work/dist" stage
        fi
        ;;
esac
