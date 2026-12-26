"""Render an animated layer and an embedded GLB map with the production launcher."""
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import zlib


def swatch():
    # A red/green checker with a blue/yellow bottom row. Use a non-default
    # UV set so the test catches loaders that hard-code TEXCOORD_0.
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">2I5B", 2, 2, 8, 2, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(bytes.fromhex("00 ff0000 00ff00 00 0000ff ffff00")))
           + chunk(b"IEND", b""))
    # Interleave positions and normalized UVs. The final UV ends exactly
    # at the buffer boundary, with no padding before the indices.
    vertices = b"".join(struct.pack("<3f2H", x,y,0,u,v) for x,y,u,v in [
        (0.5, 1, 0, 0), (0.5, -1, 0, 65535), (2.5, -1, 65535, 65535), (2.5, 1, 65535, 0)])
    indices = struct.pack("<6H", 0, 1, 2, 0, 2, 3)
    blob = vertices + indices + png
    doc = {
        "asset": {"version": "2.0"},
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": "swatch", "mesh": 0}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "TEXCOORD_1": 1},
                                    "indices": 2, "material": 0}]}],
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": 4, "type": "VEC3",
             "min": [0.5, -1, 0], "max": [2.5, 1, 0]},
            {"bufferView": 0, "byteOffset": 12, "componentType": 5123, "normalized": True, "count": 4, "type": "VEC2"},
            {"bufferView": 1, "componentType": 5123, "count": 6, "type": "SCALAR"},
        ],
        "materials": [{"pbrMetallicRoughness": {"baseColorTexture": {"index": 0, "texCoord": 1},
                                                "metallicFactor": 0}}],
        "textures": [{"source": 0, "sampler": 0}],
        "samplers": [{"magFilter": 9728, "wrapS": 33071, "wrapT": 33071}],
        "images": [{"bufferView": 2, "mimeType": "image/png"}],
        "bufferViews": [
            {"buffer": 0, "byteLength": len(vertices), "byteStride": 16},
            {"buffer": 0, "byteOffset": len(vertices), "byteLength": len(indices)},
            {"buffer": 0, "byteOffset": len(vertices)+len(indices), "byteLength": len(png)},
        ],
        "buffers": [{"byteLength": len(blob)}],
    }
    header = json.dumps(doc).encode()
    header += b" " * (-len(header) % 4)
    blob += bytes(-len(blob) % 4)
    return (struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(blob), len(header), b"JSON")
            + header + struct.pack("<I4s", len(blob), b"BIN\0") + blob)


def pixels(path):
    # Read the same uncompressed 24-bit BMP on both hosts. Rows may be top-down.
    with tempfile.TemporaryDirectory() as temp:
        bmp = Path(temp) / "frame.bmp"
        if sys.platform == "darwin":
            command = ["sips", "-s", "format", "bmp", path, "--out", bmp]
        else:
            converter = shutil.which("magick") or shutil.which("convert")
            if not converter:
                raise SystemExit("Install ImageMagick to check renderer pixels on Linux")
            command = [converter, path, "-alpha", "off", "-type", "TrueColor",
                       "-depth", "8", f"bmp3:{bmp}"]
        subprocess.run(command, stdout=subprocess.DEVNULL, check=True)
        data = bmp.read_bytes()
    offset, _, width, height, _, bits, compression = struct.unpack_from("<IIIiHHI", data, 10)
    if (width, abs(height), bits, compression) != (1920, 1080, 24, 0):
        raise SystemExit(f"{path}: unexpected BMP layout")

    stride = width * 3
    data = data[offset:offset + stride * abs(height)]
    if height > 0:
        data = b"".join(data[i:i+stride] for i in range(len(data)-stride, -1, -stride))
    return data


def pixel(data, x, y):
    start = (y * 1920 + x) * 3
    return tuple(data[start:start + 3][::-1])


def check_frame(path, top, shift=0, markers=None):
    data = pixels(path)

    def expect(x, y, expected, tolerance=45):
        rgb = pixel(data, x, y)
        if any(abs(actual - target) > tolerance for actual, target in zip(rgb, expected)):
            raise SystemExit(f"{path}: pixel ({x}, {y}) expected near {expected}, got {rgb}")

    expect(960 + shift, 540, (255, 0, 255))  # The procedural triangle
    expect(1180 + shift, 510, (210, 30, 30))  # The GLB occludes it
    expect(630 + shift, 430, top)
    expect(630 + shift, 650, (0, 0, 188))  # 50% blue over black in linear light
    expect(1180 + shift, 430, (210, 30, 30))
    expect(1390 + shift, 430, (30, 210, 30))
    expect(1180 + shift, 650, (30, 30, 210))
    expect(1390 + shift, 650, (210, 210, 30))
    if shift:
        expect(70 if shift > 0 else 1850, 540, (255, 255, 255))
    if markers is not None:
        for x, level in zip((850, 1070), markers):
            expect(x, 190, (level,) * 3, tolerance=1)
    return data


def check_shadows(out):
    # Each new pose must redraw the shadow, then reuse it for the other samples.
    for cache in ("0", "1"):
        steps = (f"go stop, wait 2, snap {out}/stop-{cache}.png, use brake, wait 1, "
                 f"snap {out}/brake-{cache}.png, wait 3")
        run = subprocess.run(
            ["./stage", "shot", "decks/inertia", out / f"landing-{cache}.png", steps],
            env=dict(os.environ, STAGE_SHADOW_CACHE=cache, STAGE_SHADOW_STATS="1", STAGE_SHOT_SAMPLES="3"),
            capture_output=True, text=True)
        log = run.stdout + run.stderr
        if run.returncode or "stage: WebGPU rendered" not in log or "slide trapped" in log:
            raise SystemExit(log)
        if cache == "1":
            masks = re.findall(r"shadows active=(\d+) reused=(\d+)", log)
            if masks != [("1", "0"), ("1", "1"), ("1", "1")] * 3:
                raise SystemExit(f"Unexpected shadow reuse across poses\n{log}")
    for frame in ("stop", "brake", "landing"):
        if pixels(out / f"{frame}-0.png") != pixels(out / f"{frame}-1.png"):
            raise SystemExit(f"Cached shadows changed the {frame} picture")
    print("Shadow cache matched a full redraw through braking and landing.")


def white_sky():
    # A constant white sky with zero direct sunlight isolates ambient light.
    white = struct.pack("<4e", 1, 1, 1, 1)

    def record(slot, w, h, body):
        return struct.pack("<6I", slot, 2, w, h, 1, len(body)) + body

    data = record(12, 64, 32, white * 2048)
    data += record(56, 64, 33, white * 2048 + bytes(64 * 8))
    return b"SPK1" + struct.pack("<I", len(data)) + zlib.compress(data)


def check_sky(deck, out):
    frames = ["roof", "sun", "moved", "legacy", "excluded"]
    for cache in ("0", "1"):
        steps = ", ".join(f"tap {i}, snap {out}/{name}-{cache}.png"
                          for i, name in enumerate(frames[:-1], 4))
        run = subprocess.run(
            ["./stage", "shot", deck, out / f"excluded-{cache}.png", steps + ", tap 8"],
            env=dict(os.environ, STAGE_SHADOW_CACHE=cache, STAGE_SHADOW_STATS="1", STAGE_SHOT_SAMPLES="3"),
            capture_output=True, text=True)
        log = run.stdout + run.stderr
        if run.returncode or "stage: WebGPU rendered" not in log or "slide trapped" in log:
            raise SystemExit(log)
        if cache == "1":
            masks = re.findall(r"shadows active=(\d+) reused=(\d+)", log)
            first = [("17", "0"), ("17", "16"), ("17", "0"), ("9", "0"), ("17", "1")]
            if masks != [pair for active, kept in first
                         for pair in [(active, kept), (active, active), (active, active)]]:
                raise SystemExit(f"Unexpected sky invalidation\n{log}")
    center = []
    for name in frames:
        data = pixels(out / f"{name}-1.png")
        if data != pixels(out / f"{name}-0.png"):
            raise SystemExit(f"Cached sky changed the {name} picture")
        center.append(pixel(data, 960, 540)[0])
    if abs(center[0]-center[1]) > 2 or min(center[2:]) < max(center[:2]) + 50:
        raise SystemExit(f"Unexpected floor brightness under the roof and open sky: {center}")
    print("Directional sky matched a full redraw and shaded the floor independently of the sun.", center)


def check_lens(deck, out):
    path = out / "lens.png"
    subprocess.run(["./stage", "shot", deck, path, "tap 9"], check=True)
    data = pixels(path)
    for y in (440, 640):  # Through clear glass, then directly.
        edge = [pixel(data, x, y)[0] for x in (957, 963, 980)]
        if edge[0] - edge[1] < 155 or abs(edge[1] - edge[2]) > 12:
            raise SystemExit(f"Soft foreground edge or red halo at y={y}: {edge}")
        far = [pixel(data, x, y)[0] for x in range(1230, 1270)]
        if sum(min(far) + 15 < v < max(far) - 15 for v in far) < 6:
            raise SystemExit(f"Missing background blur at y={y}: {far}")
    print("Focus range and background blur passed directly and through glass.")


def check_motion(deck, out):
    # End on the same green panel after the same camera pan. Only the
    # previous frame differs. A settled shot would hide any trails.
    frames = []
    for color, rgb in [("red", (255, 0, 0)), ("green", (0, 255, 0))]:
        before = out / f"before-{color}.png"
        after = out / f"after-{color}.png"
        steps = f"snap {before}, wait 0.65" if color == "red" else f"wait 0.65, snap {before}"
        subprocess.run(["./stage", "shot", deck, after, steps + ", tap 2"],
                       env=dict(os.environ, STAGE_SHOT_SAMPLES="1"), check=True)
        check_frame(before, rgb)
        frames.append(check_frame(after, (0, 255, 0), -240))
    if frames[0] != frames[1]:
        raise SystemExit("A previous frame leaked into the moving view with shutter off")

    # Zero camera motion. Both previously lit pixels should turn black on
    # the very next render, even though the revealed surface has no velocity.
    before, after = out / "covered.png", out / "revealed.png"
    subprocess.run(["./stage", "shot", deck, after, f"snap {before}, wait 0.65"],
                   env=dict(os.environ, STAGE_SHOT_SAMPLES="1"), check=True)
    check_frame(before, (255, 0, 0), markers=(24, 153))
    check_frame(after, (0, 255, 0), markers=(0, 0))


def render(out):
    deck = out / "probe"
    deck.mkdir(exist_ok=True)
    for source in Path(__file__).parent.glob("*.blood"):
        shutil.copy(source, deck)
    shutil.copytree(Path(__file__).parent / "gpu", deck / "gpu", dirs_exist_ok=True)
    (deck / "map.glb").write_bytes(swatch())
    (deck / "gpu/assets.stagepack").write_bytes(white_sky())
    run = subprocess.run(
        ["./stage", "shot", deck, out / "center.png",
         f"snap {out}/first.png, wait 0.65, snap {out}/next.png, wait 0.55, "
         f"snap {out}/resized.png, tap 1, snap {out}/left.png, tap 2, snap {out}/right.png, tap 3"],
        capture_output=True, text=True, check=False,
    )
    log = run.stdout + run.stderr
    print(log, end="")
    if run.returncode or any(msg in log for msg in ("slide trapped","scene render failed","GPU error")) or "stage: WebGPU rendered" not in log:
        raise SystemExit("Stage did not render the probe")
    check_frame(out / "first.png", (255, 0, 0))
    check_frame(out / "next.png", (0, 255, 0))
    check_frame(out / "resized.png", (0, 255, 0))
    check_frame(out / "left.png", (255, 0, 0), 240)
    check_frame(out / "right.png", (0, 255, 0), -240)
    check_frame(out / "center.png", (0, 255, 0))
    check_motion(deck, out)
    check_shadows(out)
    check_sky(deck, out)
    check_lens(deck, out)
    print("WebGPU passed shared procedural depth, panel updates, alpha, resize, GLB base color maps, camera shifts and motion history.")


if __name__ == "__main__":
    render(Path(sys.argv[1]))
