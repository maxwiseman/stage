"""Bake a day of captured skies, and the light inside a cell, into the deck's asset pack.

    sky.py SOURCES decks/respiration_real/gpu/assets.stagepack

The seven Qwantani skies were taken from one spot between one moonlit night and the next. `garden.blood` in the deck
fades from each to the next, and needs the table that this prints. The last two are painted here.
"""
from pathlib import Path
import sys

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"gpu"))
import probes

W, H = 2048, 1024
# Name, compass direction of the sun (0 is behind the plant, 90 to its right), exposure, strength of the sun, tint.
# It rises and sets behind the plant, for the glow in its leaves, and lights the soil from the front by day.
DAY = [
    ("moon_noon", -140, .085, .55, (1, 1, 1)),
    ("dawn", 27, .16, 1, (.98, .98, 1.02)),
    ("sunrise", 21, .42, 1.5, (1, .98, .98)),
    ("morning", 112, .90, .62, (1, .985, .95)),
    ("noon", 155, 1.10, .60, (1, .985, .95)),
    ("late_afternoon", -107, .95, .62, (1.03, .985, .92)),
    ("sunset", -25, .46, .85, (1.04, .97, .95)),
]
GRASS = [.045, .058, .024]


def sun_at(azimuth, altitude):
    return np.array((np.sin(azimuth)*np.cos(altitude), np.sin(altitude), -np.cos(azimuth)*np.cos(altitude)))


def captured(source, name, compass, exposure, strength, tint):
    hdr = cv2.imread(str(source/f"qwantani_{name}_puresky/qwantani_{name}_puresky.hdr"), cv2.IMREAD_UNCHANGED)[..., ::-1]
    luma = cv2.GaussianBlur(hdr.mean(axis=2)[:H//2], (0, 0), 3)
    y, x = np.unravel_index(np.argmax(luma), luma.shape)
    y, x = np.unravel_index(np.argmax(np.where(cv2.circle(np.zeros(luma.shape, "u1"), (int(x), int(y)), 12, 1, -1), hdr.mean(axis=2)[:H//2], -1)), luma.shape)
    # Turn every sky so that its sun stands in the same column. They can then fade into each other.
    hdr = np.roll(hdr, W//2-x, axis=1).copy()
    altitude, azimuth = np.pi*(.5-(y+.5)/H), np.radians(compass)
    if name == "moon_noon":
        # A camera that waits long enough sees a brown night. We see a blue one.
        hdr = (hdr.mean(axis=2, keepdims=True)*np.array([.46, .76, 1.50])*.85+hdr*.15).astype("f")
    if hdr.max() < 100:  # No sun yet. The brightest pixel still has to be the marker.
        hdr[y, W//2] = hdr.max()*1.001
    print(f"    ({np.round(sun_at(azimuth, altitude), 4).tolist()})  {name}, {np.degrees(altitude):.1f} degrees up")
    return dict(azimuth=azimuth, altitude=altitude, u=(W//2+.5)/W, exposure=exposure, sun=strength, balance=tint,
                neutral=0, cloud=.2, ground=GRASS), hdr


def noise(seed, cells):
    """Smooth random blotches that wrap around."""
    rng = np.random.default_rng(seed)
    small = rng.random((max(2, cells//2), cells))
    small = np.concatenate((small[:, -4:], small, small[:, :4]), axis=1).astype("f")
    k = W//cells
    return cv2.resize(small, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)[:H, 4*k:4*k+W]


def painted(top, middle, low, windows, seed, sun, warmth, compass, altitude, lamp=(0, 0, 1), fill=(0, 0, 0)):
    """Light from inside living tissue: a soft gradient with brighter patches where thin places let light in.

    `fill` is a wide, plain light from the way of `lamp`, where no camera looks. It keeps colours true.
    """
    d, _ = probes.directions(H, W)
    up = d[..., 1:2]
    s = np.clip(up*.5+.5, 0, 1)
    top, middle, low = map(np.array, (top, middle, low))
    hdr = np.where(s > .5, middle+(top-middle)*np.clip(2*s-1, 0, 1)**.8, middle+(low-middle)*np.clip(1-2*s, 0, 1)**.6)
    cloud = .55*noise(seed, 16)+.3*noise(seed+1, 32)+.15*noise(seed+2, 64)
    hdr = hdr*(.45+1.1*cloud)[..., None]
    hdr = hdr+(np.clip(d@(np.array(lamp)/np.linalg.norm(lamp))*1.1-.1, 0, 1)**1.5)[..., None]*np.array(fill)
    for azimuth, height, size, power, tint in windows:
        a = d@sun_at(np.radians(azimuth), np.radians(height))
        hdr += (power*1/(1+np.exp((np.degrees(np.arccos(np.clip(a, -1, 1)))-size)/(size*.12))))[..., None]*np.array(tint)
    azimuth, altitude = np.radians(compass), np.radians(altitude)
    y = int(round((.5-altitude/np.pi)*H-.5))
    altitude = np.pi*(.5-(y+.5)/H)
    # The sky map is laid out around the sun.
    hdr = np.roll(hdr, W//2-int(round((azimuth/(2*np.pi)+.5)*W)), axis=1).astype("f").copy()
    glow = np.exp(-((np.hypot(*np.meshgrid(np.arange(W)-W//2, np.arange(H)-y))/9)**2))
    hdr += (glow*4000*sun)[..., None]*np.array(warmth)
    print(f"    ({np.round(sun_at(azimuth, altitude), 4).tolist()})  painted")
    return dict(azimuth=azimuth, altitude=altitude, u=(W//2+.5)/W, exposure=1, sun=1, balance=(1, 1, 1), neutral=0,
                cloud=0, ground=lambda d: np.array(low)*.0+.18), hdr


def main(source, dest):
    skies = []
    for row in DAY:
        setup, hdr = captured(source, *row)
        skies.append((row[0], hdr, setup))
    # Inside a leaf cell the light has come through green tissue.
    setup, hdr = painted((.19, .24, .17), (.040, .085, .050), (.006, .022, .016),
                         [(-60, 50, 16, 1.5, (1, 1, .84)), (70, 34, 11, 1.3, (.9, 1, .8)), (170, 42, 20, .8, (.95, 1, .86)), (15, 68, 12, 1.2, (1, 1, .86))],
                         3, 1.55, (1, .95, .78), -34, 47)
    skies.append(("cell", hdr, setup))
    # Deeper in it is blue and dark, with one warm lamp.
    setup, hdr = painted((.17, .29, .36), (.045, .090, .120), (.010, .020, .028),
                         [(-52, 46, 15, 3.0, (1, .95, .86)), (78, 24, 12, 1.5, (.45, .8, 1)), (180, 38, 22, .9, (.8, .92, 1)), (25, 64, 10, 1.4, (1, .97, .9))],
                         9, 1.7, (1, .90, .76), -128, 45, (-.3, .4, 1), (.26, .235, .21))
    skies.append(("mitochondrion", hdr, setup))
    pack = probes.Pack()
    probes.skies(pack, skies)
    pack.save(dest)


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))
