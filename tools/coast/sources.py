"""Material inputs are public CC0 assets. Validate bytes before decoding."""
from pathlib import Path
import hashlib
import json
import subprocess

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / ".stage/sources"
CHECKSUMS = json.loads(Path(__file__).with_suffix(".json").read_text())


def verified(path, url):
    checksum = CHECKSUMS[path]
    f = SRC / path
    if not f.is_file():
        f.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["curl", "-fsSL", "--retry", "3", "-A", "StageCoast/1.0", "-o", f,
                        "https://dl.polyhaven.org/file/ph-assets/" + url], check=True)
    if hashlib.sha256(f.read_bytes()).hexdigest() != checksum:
        raise ValueError("Unexpected source file " + path)
    return f


def scan(name, ext):
    if ext in ("gltf", "bin"):
        res = "4k" if name in ("shrub_04", "periwinkle_plant") else "8k"
        if ext == "gltf":
            res = "1k"
        file = f"{name}_1k.gltf" if ext == "gltf" else f"{name}.bin"
        return verified(f"{name}/{file}", f"Models/gltf/{res}/{name}/{file}")
    file = f"{name}_{ext}_1k.jpg"
    return verified(f"{name}/textures/{file}", f"Models/jpg/1k/{name}/{file}")
