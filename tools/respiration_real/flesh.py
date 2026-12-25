"""What the soft things in a cell have in common: a block of space to shape them in, and the way to a mesh."""
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"gpu"))
from surface import blur, nets, reduce, sample
from write_glb import Glb, unit


def hexes(*colors):
    return [np.array([int(c[i:i+2], 16)/255 for i in (0, 2, 4)]) for c in colors]


def smooth(x, a=0., b=1.):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def union(a, b, k):
    """The lower of two distances, with the corner between them filled in."""
    h = np.maximum(k-np.abs(a-b), 0)
    return np.minimum(a, b)-h*h/(4*k)


def common(a, b, k):
    """The higher of two distances, with the edge rounded off."""
    return -union(-a, -b, k)


def slab(a, b):
    """The distance to where both `a` and `b` are below 0, if they are measured at right angles."""
    return np.minimum(np.maximum(a, b), 0)+np.hypot(np.maximum(a, 0), np.maximum(b, 0))


class Block:
    """A block of space. `x`, `y` and `z` broadcast against each other."""
    def __init__(self, low, high, step):
        self.low, self.step = np.array(low, float), step
        n = np.ceil((np.array(high)-self.low)/step).astype(int)+1
        self.shape = tuple(n)
        self.x, self.y, self.z = (np.float32(l+step*np.arange(k)).reshape([-1 if i == j else 1 for j in range(3)])
                                  for i, (l, k) in enumerate(zip(low, n)))

    def noise(self, size, seed, waves=14):
        """Lumps about `size` across, mostly between -1 and 1."""
        rng = np.random.default_rng(seed)
        total = np.zeros(self.shape, np.float32)
        for _ in range(waves):
            k = unit(rng.normal(size=3))*np.pi/size*rng.uniform(.75, 1.3)
            phase = rng.uniform(0, 6.283)
            a, b, c = (np.exp(1j*w*v).astype(np.complex64) for w, v in zip(k, (self.x, self.y, self.z)))
            total += ((a*np.complex64(np.exp(1j*phase))*b)*c).real
        return total*np.float32(1.4/np.sqrt(waves))

    def at(self, volume, points):
        return sample(volume, points, self.step, self.low)

    def mesh(self, distance):
        """The skin around where `distance` is below 0."""
        return nets(-distance, 0, self.step, self.low)

    def shade(self, distance, points, reach, dark=.35, bright=1.1):
        """Darker in clefts and paler on what stands out."""
        s = max(1, int(round(reach/self.step/2.5)))
        n = [k//s*s for k in distance.shape]
        full = (distance[:n[0], :n[1], :n[2]] < 0).astype(np.float32)
        full = full.reshape(n[0]//s, s, n[1]//s, s, n[2]//s, s).mean((1, 3, 5))
        full = blur(np.pad(full, 1), 2.5)
        q = sample(full, points, self.step*s, self.low+(self.step*(s-1)/2)-self.step*s)
        return np.clip(bright+(dark-bright)*smooth(q, .30, .85), 0, 1.2)


def ball(rings):
    """An octahedron, split and blown up."""
    p = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float)
    t = np.array([(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)])
    for _ in range(rings):
        e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1)
        e, back = np.unique(e, axis=0, return_inverse=True)
        m = back.ravel().reshape(3, -1)+len(p)
        p = unit(np.concatenate([p, p[e].mean(axis=1)]))
        x, y, z = t.T
        t = np.concatenate([np.stack(q, 1) for q in ((x, m[0], m[2]), (m[0], y, m[1]), (m[2], m[1], z), (m[0], m[1], m[2]))])
    return p, t


def tube(line, radius, sides=8, closed=False):
    """A pipe along points that lie close together. `radius` is a number or one for each point."""
    line = np.asarray(line, float)
    way = unit(np.roll(line, -1, 0)-np.roll(line, 1, 0)) if closed else unit(np.gradient(line, axis=0))
    side = unit(np.cross(way[0], [.31, .87, .39]))
    ps, ns = [], []
    a = np.linspace(0, 2*np.pi, sides, endpoint=False)
    for p, w, r in zip(line, way, np.broadcast_to(radius, len(line))):
        side = unit(side-w*(side@w))
        n = np.cos(a)[:, None]*side+np.sin(a)[:, None]*np.cross(w, side)
        ps.append(p+n*r)
        ns.append(n)
    k = np.arange(len(line)*sides).reshape(-1, sides)
    if closed:
        k = np.vstack([k, k[:1]])
    a, b, c, d = k[:-1], k[1:], np.roll(k[1:], -1, 1), np.roll(k[:-1], -1, 1)
    t = np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([a, d, c], -1).reshape(-1, 3)])
    return np.concatenate(ps), np.concatenate(ns), t


class Heap:
    """Many small pieces in one mesh."""
    def __init__(self):
        self.p, self.n, self.t, self.c, self.count = [], [], [], [], 0

    def add(self, p, n, t, color):
        self.p.append(p)
        self.n.append(n)
        self.t.append(t+self.count)
        self.c.append(np.ones((len(p), 1))*color)
        self.count += len(p)

    def balls(self, at, size, color, rings=1):
        p, t = ball(rings)
        size, color = np.broadcast_to(size, len(at)), np.broadcast_to(color, (len(at), 3))
        for q, r, c in zip(at, size, color):
            self.add(q+p*r, p, t, c)

    def part(self, material):
        p, n, t, c = map(np.concatenate, (self.p, self.n, self.t, self.c))
        return material, p, n, None, t, np.clip(c, 0, 1)


def apart(points, gap, rng, most=10**9):
    """Picks points that keep `gap` between them, in no order."""
    taken, out = {}, []
    for i in rng.permutation(len(points)):
        cell = tuple(np.floor(points[i]/gap).astype(int))
        close = (taken.get((cell[0]+a, cell[1]+b, cell[2]+c)) for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1))
        if all(q is None or np.sum((points[q]-points[i])**2) >= gap*gap for q in close):
            taken[cell] = i
            out.append(i)
            if len(out) == most:
                break
    return np.array(out)


__all__ = ["Block", "Glb", "Heap", "apart", "ball", "blur", "common", "hexes", "nets", "reduce", "sample", "slab", "smooth", "tube", "union", "unit"]
