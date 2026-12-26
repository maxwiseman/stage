"""Download the pinned source files of a deck's models and skies.

    sources.py CACHE              fetch what is missing and check every file
    sources.py CACHE FOLDER...    fetch only the named folders
    sources.py CACHE --pin        look the Poly Haven files up again first

Each deck has a small `sources.py` that names its assets, and pins their checksums in `sources.json`.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import tempfile
import urllib.request

if __package__:
    from .asset_io import file_digest, stream_digest
else:
    from asset_io import file_digest, stream_digest

AGENT = {"User-Agent": "asset-fetch/1.0"}


def request(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=300)


def pinned(models, textures, skies, extra):
    """`models`, `textures` and `skies` map Poly Haven names to sizes. `extra` maps file names to URLs."""
    files = {}

    def add(name, entry):
        files[name] = {"url": entry["url"], "md5": entry["md5"]}

    def look(name):
        with request(f"https://api.polyhaven.com/files/{name}") as data:
            return json.load(data)

    for name, size in models.items():
        entry = look(name)["gltf"][size]["gltf"]
        add(f"{name}/{name}.gltf", entry)
        for path, part in entry["include"].items():
            add(f"{name}/{path}", part)
    for name, size in textures.items():
        doc = look(name)
        for part, file in (("Diffuse", "color"), ("nor_gl", "normal"), ("arm", "arm"), ("Displacement", "height")):
            if part in doc and (part != "Displacement" or name in extra.get("heights", ())):
                add(f"{name}/{file}.jpg", doc[part][size]["jpg"])
    for name, size in skies.items():
        add(f"{name}/{name}.hdr", look(name)["hdri"][size]["hdr"])
    for name, url in extra.get("files", {}).items():
        with request(url) as data:
            files[name] = {"url": url, "sha256": stream_digest(data).hex()}
    return files


def main(pins, models={}, textures={}, skies={}, extra={}):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("cache", type=Path)
    parser.add_argument("only", nargs="*", metavar="FOLDER")
    parser.add_argument("--pin", action="store_true")
    args = parser.parse_args()
    if args.pin:
        # Files from elsewhere keep the checksum they were first pinned with.
        old = json.loads(pins.read_text()) if pins.exists() else {}
        kept = {k: v for k, v in old.items() if "sha256" in v}
        files = {k: v for k, v in extra.get("files", {}).items() if k not in kept}
        pins.write_text(json.dumps({**kept, **pinned(models, textures, skies, {**extra, "files": files})}, indent=1)+"\n")
    files = json.loads(pins.read_text())
    if args.only:
        files = {name: entry for name, entry in files.items() if name.split("/")[0] in args.only}
        if not files:
            raise SystemExit(f"No such folder in {pins.name}")
    root = args.cache.resolve()

    def fetch(item):
        name, entry = item
        path = (root/name).resolve()
        if not path.is_relative_to(root):
            raise ValueError(f"{name} would leave the cache")
        kind = "sha256" if "sha256" in entry else "md5"
        if path.is_file() and file_digest(path, kind).hex() == entry[kind]:
            return 0
        path.parent.mkdir(parents=True, exist_ok=True)
        # Keep partial or unverified downloads out of the cache. Some tree
        # meshes approach a gigabyte and up to eight can arrive together.
        with tempfile.TemporaryDirectory(dir=path.parent) as work:
            part = Path(work) / "asset"
            with request(entry["url"]) as data, part.open("wb") as out:
                if stream_digest(data, kind, out).hex() != entry[kind]:
                    raise ValueError(f"Unexpected checksum for {name}")
                size = out.tell()
            part.replace(path)
            return size

    with ThreadPoolExecutor(8) as pool:
        got = sum(pool.map(fetch, files.items()))
    print(f"{len(files)} files, {got/1048576:.1f} MiB downloaded")
