"""Draw a square of clear lake ice, 6 m across, that repeats: cracks, bubbles, scratches and a dusting of snow.

    ice.py CACHE        writes CACHE/ice/{color,normal,arm}.jpg
"""
from pathlib import Path
import sys

import cv2
import numpy as np

SIDE = 2048
rng = np.random.default_rng(11)


def noise(cells, seed):
    """Smooth noise with `cells` features across that wraps around."""
    grid = np.random.default_rng(seed).random((cells, cells), "f")
    grid = np.pad(grid, 3, mode="wrap")
    k = SIDE/cells
    big = cv2.resize(grid, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
    a = round(3*k)
    return big[a:a+SIDE, a:a+SIDE]


def cloud(cells, seed, octaves=5):
    out, size, total = np.zeros((SIDE, SIDE), "f"), 1.0, 0.0
    for i in range(octaves):
        out += size*noise(min(cells*2**i, SIDE//2), seed+i)
        total += size
        size *= .55
    return out/total


def cracks(cells, seed, share, width):
    """Edges between wandering cells. Each edge has its own strength and one hazy side, like a plane going down."""
    r = np.random.default_rng(seed)
    points = r.random((cells*cells, 2))
    points = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells), indexing="ij"), -1).reshape(-1, 2)+.15+.7*points)/cells
    ys, xs = np.mgrid[:SIDE, :SIDE].astype("f")/SIDE
    ys = ys+.05/cells*8*(cloud(5, seed+50)-.5)+.012*(cloud(24, seed+51)-.5)
    xs = xs+.05/cells*8*(cloud(5, seed+60)-.5)+.012*(cloud(24, seed+61)-.5)
    first = np.full((SIDE, SIDE), 9, "f")
    second = first.copy()
    one = np.zeros((SIDE, SIDE), np.int32)
    two = one.copy()
    for i, (y, x) in enumerate(points):
        dy = np.abs(ys-y)
        dx = np.abs(xs-x)
        d = np.minimum(dy, 1-dy)**2+np.minimum(dx, 1-dx)**2
        near = d < first
        next_ = ~near & (d < second)
        second = np.where(near, first, np.where(next_, d, second))
        two = np.where(near, one, np.where(next_, i, two))
        first = np.where(near, d, first)
        one = np.where(near, i, one)
    gap = np.sqrt(second)-np.sqrt(first)
    lo, hi = np.minimum(one, two), np.maximum(one, two)
    strength = r.random(cells**4+cells*cells)[(lo*cells*cells+hi) % (cells**4)]
    strength = np.clip((strength-(1-share))/share, 0, 1)*(.35+.65*cloud(9, seed+70))
    side = one < two
    line = np.exp(-gap/width)
    plane = np.where(side, np.exp(-gap/(width*16)), 0)
    return (line*strength).astype("f"), (plane*strength).astype("f")


def main(cache):
    dest = cache/"ice"
    dest.mkdir(parents=True, exist_ok=True)
    broad = cloud(3, 1)
    milky = np.clip((cloud(4, 20)-.50)/.22, 0, 1)
    fine = cloud(40, 30)
    a, a_plane = cracks(3, 100, .85, .0011)
    b, b_plane = cracks(7, 200, .55, .0007)
    c, c_plane = cracks(16, 300, .35, .0005)
    lines = np.clip(a+.7*b+.45*c, 0, 1)
    planes = np.clip(.55*a_plane+.42*b_plane+.25*c_plane, 0, 1)*(.4+.9*fine)
    # Frozen bubbles, in drifts.
    bubbles = np.zeros((SIDE, SIDE), "f")
    where = np.clip((cloud(5, 40)-.55)/.12, 0, 1)
    for _ in range(5200):
        y, x = rng.integers(0, SIDE, 2)
        if rng.random() < where[y, x]:
            r = 1+int(7*rng.random()**4)
            v = float(.25+.6*rng.random())
            for dy in (-SIDE, 0, SIDE):
                for dx in (-SIDE, 0, SIDE):
                    if -9 < y+dy < SIDE+9 and -9 < x+dx < SIDE+9:
                        cv2.circle(bubbles, (int(x+dx), int(y+dy)), r, v, -1, cv2.LINE_AA)
    # Skates and sleds leave long shallow curves.
    scratches = np.zeros((SIDE, SIDE), "f")
    for _ in range(150):
        p, angle, bend = rng.random(2)*SIDE, rng.random()*np.pi, (rng.random()-.5)*.0016
        n = int(60+rng.random()**2*700)
        t = np.arange(0, n, 6.)
        line = p+np.stack([np.cumsum(np.cos(angle+bend*t))*6, np.cumsum(np.sin(angle+bend*t))*6], -1)
        layer = np.zeros((SIDE, SIDE), "f")
        for dy in (-SIDE, 0, SIDE):
            for dx in (-SIDE, 0, SIDE):
                cv2.polylines(layer, [np.round((line+(dx, dy))*8).astype(np.int32)], False, 1., 1, cv2.LINE_AA, 3)
        scratches = np.maximum(scratches, layer*float(.10+.30*rng.random()))
    scratches *= .3+.9*fine
    dust = np.clip((cloud(6, 80, 7)*.72+cloud(60, 90, 4)*.28-.585)/.10, 0, 1)

    deep, pale, white, snow = (np.array(v, "f")/255 for v in ((58, 112, 122), (132, 182, 188), (214, 228, 231), (238, 241, 243)))
    color = deep+(pale-deep)*(np.clip((broad-.25)/.5, 0, 1)*.75+.12*fine)[..., None]
    for amount, tone in ((milky*.42*(.5+fine), white), (planes*.75, white), (bubbles*.7, white), (lines*.85, white), (scratches, white), (dust*.80, snow)):
        color += (tone-color)*np.clip(amount, 0, 1)[..., None]
    rough = np.clip(.07+.20*milky*fine+.35*lines+.5*scratches+.75*dust+.05*cloud(9, 95), 0, 1)
    height = .0010*broad+.00006*cloud(30, 97)-.0016*lines+.0006*dust-.0004*scratches
    height = cv2.GaussianBlur(np.pad(height, 8, mode="wrap"), (0, 0), .8)
    step = 6/SIDE
    slope = [(np.roll(height, -1, k)-np.roll(height, 1, k))[8:-8, 8:-8]/(2*step) for k in (1, 0)]
    n = np.stack([-slope[0], slope[1], np.ones((SIDE, SIDE), "f")], -1)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    arm = np.stack([1-.25*lines, rough, np.zeros((SIDE, SIDE), "f")], -1)
    for name, image in (("color", color), ("normal", n*.5+.5), ("arm", arm)):
        cv2.imwrite(str(dest/f"{name}.jpg"), np.clip(image[..., ::-1]*255+.5, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 93])
    print("ice", dest, "color", color.mean(axis=(0, 1)).round(3), "rough", rough.mean().round(3))


main(Path(sys.argv[1]))
