"""Download the pinned source files of the Inertia (real) deck.

    sources.py CACHE                       fetch what is missing and check every file
    sources.py CACHE rural_asphalt_road    fetch only the named folders, here the sky
    sources.py CACHE --pin                 look the Poly Haven files up again first

Everything here is free to use without credit except the truck, which is CC BY 4.0. See the README.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import urllib.request

PINS = Path(__file__).with_name("sources.json")
AGENT = {"User-Agent": "asset-fetch/1.0"}
MODELS = {"rubber_duck_toy": "2k", "fir_tree_01": "1k", "pine_tree_01": "1k", "tree_small_02": "1k", "fern_02": "1k",
          "celandine_01": "1k", "rock_moss_set_01": "1k", "tree_stump_01": "1k", "dead_tree_trunk_02": "1k"}
TEXTURES = {"grass_path_3": "2k", "forrest_ground_01": "2k", "rocky_trail": "1k", "snow_02": "1k", "weathered_planks": "1k", "brown_leather": "1k"}
SKIES = {"rural_asphalt_road": "4k"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=120) as r:
        return r.read()


def pin():
    files = {}

    def add(name, entry):
        files[name] = {"url": entry["url"], "md5": entry["md5"]}

    for kind in (MODELS, TEXTURES, SKIES):
        for name, size in kind.items():
            doc = json.loads(get(f"https://api.polyhaven.com/files/{name}"))
            if kind is SKIES:
                add(f"{name}/{name}.hdr", doc["hdri"][size]["hdr"])
            elif kind is TEXTURES:
                for part, file in (("Diffuse", "color"), ("nor_gl", "normal"), ("arm", "arm")):
                    add(f"{name}/{file}.jpg", doc[part][size]["jpg"])
            else:
                entry = doc["gltf"][size]["gltf"]
                add(f"{name}/{name}.gltf", entry)
                for path, part in entry["include"].items():
                    add(f"{name}/{path}", part)
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("only", nargs="*", metavar="FOLDER")
    parser.add_argument("--pin", action="store_true")
    args = parser.parse_args()
    if args.pin:
        old = json.loads(PINS.read_text()) if PINS.exists() else {}
        PINS.write_text(json.dumps({**{k: v for k, v in old.items() if "sha256" in v}, **pin()}, indent=1)+"\n")
    files = json.loads(PINS.read_text())
    if args.only:
        files = {name: entry for name, entry in files.items() if name.split("/")[0] in args.only}
        if not files:
            raise SystemExit("No such folder in sources.json")
    root = args.cache.resolve()

    def fetch(item):
        name, entry = item
        path = (root/name).resolve()
        if not path.is_relative_to(root):
            raise ValueError(f"{name} would leave the cache")
        kind = "sha256" if "sha256" in entry else "md5"
        if path.is_file() and hashlib.new(kind, path.read_bytes()).hexdigest() == entry[kind]:
            return 0
        data = get(entry["url"])
        if hashlib.new(kind, data).hexdigest() != entry[kind]:
            raise ValueError(f"Unexpected checksum for {name}")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return len(data)

    with ThreadPoolExecutor(8) as pool:
        got = sum(pool.map(fetch, files.items()))
    print(f"{len(files)} files, {got/1048576:.1f} MiB downloaded")


if __name__ == "__main__":
    main()
