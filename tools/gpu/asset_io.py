"""Bounded reads for renderer sources and downloads."""
import hashlib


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
