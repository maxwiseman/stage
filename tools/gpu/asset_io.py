"""Shared file discovery and bounded reads for model, source and web assets."""
import hashlib
import os
from pathlib import Path


def source_files(root, suffixes):
    """Prune ignored trees before descending, including on every live web poll."""
    for folder, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if not d.startswith(".") and d not in {"node_modules", "proposals"}]
        for name in files:
            if name.startswith("."):
                continue
            path = Path(folder) / name
            if path.suffix.lower() in suffixes and not path.is_symlink() and path.is_file():
                yield path


def stream_digest(source, kind="sha256", dest=None):
    """Hash a stream in one pass, optionally saving its bytes as they arrive."""
    digest = hashlib.new(kind)
    while chunk := source.read(1 << 20):
        digest.update(chunk)
        if dest is not None:
            dest.write(chunk)
    return digest.digest()


def file_digest(path, kind="sha256"):
    with path.open("rb") as source:
        return stream_digest(source, kind)
