"""Bake the captured sky into the deck's asset pack.

    sky.py SOURCES decks/inertia_real/gpu/assets.stagepack
"""
from pathlib import Path
import sys

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"gpu"))
import probes


def without_spikes(hdr, x, y):
    """The lens drew a star around the sun. Keep each ring's typical light."""
    h, w, _ = hdr.shape
    k = w/2048
    rows, cols = np.mgrid[:h, :w]
    r = np.hypot((cols-x)*np.sin(np.pi*(y+.5)/h), rows-y)/k
    near = r < 110
    ring = r[near]
    values = hdr[near]
    profile = np.array([np.percentile(values[(ring >= i) & (ring < i+2)], 30, axis=0) for i in range(12, 110, 2)])
    at = np.arange(13, 111, 2)
    smooth = np.stack([np.interp(ring, at, profile[:, c]) for c in range(3)], axis=1)
    keep = np.clip((ring-62)/40, 0, 1)[:, None]
    keep = keep*keep*(3-2*keep)
    core = (ring < 12)[:, None]
    hdr[near] = np.where(core, values, values*keep+smooth*(1-keep)).astype("f")
    return hdr


def without_clutter(hdr):
    """Paint traffic lights, signs and a warehouse roof out of the treeline."""
    h, w, _ = hdr.shape
    k = w//4096
    mask = np.zeros((h, w), np.uint8)
    for x, y, wide, high in ((694, 948, 44, 34), (318, 950, 24, 22), (1862, 1016, 44, 60), (2172, 1000, 44, 72), (622, 964, 44, 22)):
        mask[y*k:(y+high)*k, x*k:(x+wide)*k] = 1
    # A roof is light and grey where leaves are dark and green.
    r, g, b = np.moveaxis(hdr, 2, 0)
    roof = (np.minimum(r, b) > g*.72) & (hdr.sum(axis=2) > .35)
    roof[:960*k], roof[1034*k:] = False, False
    roof[:, :2700*k], roof[:, 3500*k:] = False, False
    # The sky shows above the roof on the right, so stop lower there.
    keep = np.zeros_like(roof)
    keep[992*k:, 2700*k:2990*k] = keep[962*k:, 2990*k:3500*k] = True
    mask |= cv2.dilate((roof & keep).astype(np.uint8), np.ones((5, 5), np.uint8))
    # Fill each hole from ever coarser copies of what surrounds it.
    keep = 1-mask.astype(np.float32)
    levels = [(hdr*keep[..., None], keep)]
    for _ in range(6):
        c, a = levels[-1]
        levels.append((cv2.resize(c, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), cv2.resize(a, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)))
    c, a = levels.pop()
    whole = c/np.maximum(a, 1e-4)[..., None]
    for c, a in reversed(levels):
        whole = cv2.resize(whole, (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR)
        whole = c+whole*(1-a[..., None]) if a is keep else np.where(a[..., None] > .02, c/np.maximum(a, 1e-4)[..., None], whole)
    # Bare gradients look retouched. Borrow the grain of the leaves below.
    grain = np.roll(hdr/np.maximum(cv2.GaussianBlur(hdr, (0, 0), 4*k), 1e-4), -44*k, axis=0).clip(.4, 1.8)
    leafy = np.clip(1.4-whole.sum(axis=2), 0, 1)
    soft = (cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.2*k)*leafy)[..., None]
    return (whole*(1+(grain-1)*soft)).astype(np.float32)


def main(source, dest):
    hdr = cv2.imread(str(source/"rural_asphalt_road/rural_asphalt_road.hdr"), cv2.IMREAD_UNCHANGED)[..., ::-1].copy()
    y, x = np.unravel_index(np.argmax(hdr.mean(axis=2)), hdr.shape[:2])
    h, w, _ = hdr.shape
    hdr = without_clutter(without_spikes(hdr, x, y))
    u, altitude = (x+.5)/w, np.pi*(.5-(y+.5)/h)
    azimuth = (u-.5)*2*np.pi
    sun = np.array((np.sin(azimuth)*np.cos(altitude), np.sin(altitude), -np.cos(azimuth)*np.cos(altitude)))
    print(f"sun_u {u:.6f}, altitude {np.degrees(altitude):.2f}, sun {np.round(sun, 5)}")
    setup = dict(azimuth=azimuth, altitude=altitude, u=u, exposure=EXPOSURE, sun=SUN, balance=(1, 1, 1),
                 neutral=0, cloud=.5, ground=[.050, .060, .028], warmth=[1, .71, .40])
    pack = probes.Pack()
    probes.skies(pack, [("rural_asphalt_road", hdr, setup)])
    pack.save(dest)


EXPOSURE, SUN = 1.6, 1.6
if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))
