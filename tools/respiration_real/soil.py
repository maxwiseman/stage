"""A glass tank of garden soil, with the roots of the plant against the front pane.

    soil.py SOURCES OUT

One unit is one metre. The tank stands on the origin with its front towards +z. The soil has two parts, `soil` and
`stones`, and the roots one, `roots`. Prints the places the deck needs: the air pockets behind the glass and points
along the roots.
"""
from pathlib import Path
import sys

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"gpu"))
from write_glb import Glb, jpeg, unit

rng = np.random.default_rng(11)
# Inside of the glass: half the width, half the depth, and the height the soil reaches.
W, D, H = .300, .160, .245
TILE = .62


def scan(folder, name, side=2048):
    picture = cv2.imread(str(folder/f"{name}.jpg"), cv2.IMREAD_UNCHANGED)
    if picture is None:
        raise SystemExit(f"{folder/name}.jpg is missing. Run tools/respiration_real/sources.py first.")
    return cv2.resize(picture, (side, side), interpolation=cv2.INTER_AREA)


def noise(points, cell, seed, octaves=4):
    """Smooth noise at 3D points, about -1 to 1."""
    total, size, gain = np.zeros(len(points)), cell, 1.
    for k in range(octaves):
        q = points/size+17.3*(seed+k)
        i = np.floor(q).astype(np.int64)
        f = q-i
        u = f*f*(3-2*f)
        value = np.zeros(len(points))
        for c in range(8):
            o = np.array([c & 1, c >> 1 & 1, c >> 2])
            h = (i+o)@np.array([374761393, 668265263, 2147483647])+seed*1013904223
            h = (h ^ h >> 13)*1274126177 & 0x7fffffff
            value += ((h ^ h >> 16) % 65536)/32768*np.prod(np.where(o, u, 1-u), axis=1)-0
        total += (value-1)*gain
        size, gain = size/2.03, gain*.5
    return total/1.5


def grid(nx, ny):
    k = np.arange((nx+1)*(ny+1)).reshape(ny+1, nx+1)
    a, b, c, d = k[:-1, :-1].ravel(), k[:-1, 1:].ravel(), k[1:, 1:].ravel(), k[1:, :-1].ravel()
    return np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])


def normals(p, tris):
    n = np.zeros_like(p)
    face = np.cross(p[tris[:, 1]]-p[tris[:, 0]], p[tris[:, 2]]-p[tris[:, 0]])
    for k in range(3):
        np.add.at(n, tris[:, k], face)
    return unit(n)


def sample(image, u, v):
    """Bilinear, repeating."""
    h, w = image.shape[:2]
    x, y = u*w-.5, v*h-.5
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    f, g = x-i, y-j
    at = lambda a, b: image[b % h, a % w].astype(np.float64)
    return (at(i, j)*(1-f)+at(i+1, j)*f)*(1-g)+(at(i, j+1)*(1-f)+at(i+1, j+1)*f)*g


# The air pockets behind the front pane: x, y, half width, half height.
PORES = [(-.262, .168, .017, .009), (-.186, .117, .021, .012), (-.253, .062, .016, .011), (-.158, .030, .018, .009), (-.090, .172, .014, .008),
         (-.068, .068, .017, .011), (-.112, .098, .012, .008), (.056, .149, .016, .009), (.074, .046, .019, .012), (.040, .092, .013, .008),
         (.136, .176, .018, .009), (.166, .084, .020, .012), (.148, .030, .017, .009), (.249, .134, .019, .011), (.262, .054, .016, .010),
         (.222, .184, .014, .008), (-.020, .028, .015, .008)]


def surface(x, z):
    """Height of the ground, piled up around the plant."""
    r = np.hypot(x-.0, z-.01)
    return H+.010*np.exp(-(r/.07)**2)-.004*np.exp(-((np.abs(x)-W)/.02)**2)


class Roots:
    """Grow downwards from the stem. Whatever meets the glass follows it."""
    def __init__(self):
        self.lines = []
        for i in range(30):
            around = i*2.39996+rng.normal(0, .25)
            # Most go to the front, where they can be seen.
            way = np.array([np.cos(around)*(1.25 if i % 3 else .8), -.35-.65*rng.random(), abs(np.sin(around))*.9+.35 if i % 4 else -abs(np.sin(around))])
            start = np.array([np.cos(around)*.007, H+.004, .012+np.sin(around)*.007])
            self.grow(start, unit(way), rng.uniform(.0011, .0019), rng.uniform(.20, .46), 0)

    def grow(self, p, way, r, length, order):
        step = [.004, .0032, .0024][order]
        n = int(length/step)
        points, radii = [p.copy()], [r]
        swerve = rng.normal(0, 1, 3)
        for k in range(n):
            swerve = swerve*.86+rng.normal(0, .5, 3)
            down = np.array([0, -[.050, .018, .006][order], 0])
            to_glass = np.array([0, 0, .035 if order == 0 and way[2] > -.2 else 0])
            way = unit(way+swerve*[.055, .085, .12][order]+down+to_glass)
            p = p+way*step
            for axis, limit in ((0, W-.004), (2, D)):
                rr = r*(1-.7*k/n)
                edge = limit-rr*.55
                if abs(p[axis]) > edge:
                    p[axis] = np.sign(p[axis])*edge
                    way[axis] *= -.05
                    way = unit(way)
            if p[1] < .006:
                p[1] = .006
                way[1] = abs(way[1])*.2
                way = unit(way)
            top = surface(p[0], p[2])-.003
            if p[1] > top and k > 3:
                p[1] = top
                way[1] = -abs(way[1])
            points.append(p.copy())
            radii.append(r*(1-.72*(k/n)**.8))
        points, radii = np.array(points), np.array(radii)
        self.lines.append((points, radii, order))
        if order == 2:
            return
        gap = [.0085, .012][order]
        for k in range(int([.018, .008][order]/step), n-3, max(1, int(gap/step))):
            if rng.random() < [.12, .45][order]:
                continue
            along = unit(points[k+1]-points[k])
            side = unit(np.cross(along, rng.normal(0, 1, 3)))
            seen = points[k][2] > D-.006
            if seen:
                # Along the glass its branches spread in the plane of the pane.
                side = unit(np.array([along[1], -along[0], 0])*rng.choice([-1, 1])+[0, 0, .12])
            elif order == 1 or rng.random() < .55:
                continue
            self.grow(points[k], unit(side+along*.45), max(radii[k]*[.42, .50][order], .00017), rng.uniform(*[(.015, .085), (.006, .024)][order]), order+1)

    def tubes(self):
        ps, ns, ts, cs = [], [], [], []
        base = 0
        for points, radii, order in self.lines:
            sides = [8, 5, 4][order]
            along = unit(np.gradient(points, axis=0))
            up = np.array([0., 0., 1.])
            a = unit(np.cross(along, np.where(np.abs(along@up)[:, None] > .9, [1., 0, 0], up)))
            b = np.cross(along, a)
            t = np.linspace(0, 2*np.pi, sides, endpoint=False)
            n = a[:, None]*np.cos(t)[None, :, None]+b[:, None]*np.sin(t)[None, :, None]
            bumps = 1+.10*noise(points, .006, 5, 2)[:, None] if order == 0 else np.ones((len(points), 1))
            p = points[:, None]+n*(radii[:, None]*bumps)[..., None]
            m = len(points)
            k = np.arange(m*sides).reshape(m, sides)
            c, d = k[:-1], k[1:]
            c2, d2 = np.roll(c, -1, 1), np.roll(d, -1, 1)
            ts.append(np.concatenate([np.stack([c, c2, d2], -1).reshape(-1, 3), np.stack([c, d2, d], -1).reshape(-1, 3)])+base)
            ps.append(p.reshape(-1, 3))
            ns.append(n.reshape(-1, 3))
            # Young tips are white, old roots tan.
            age = np.linspace(1, 0, m)[:, None]*[1, .5, .25][order]
            stain = .5+.5*noise(points, .011, 9, 3)[:, None]
            color = np.array([.86, .78, .60])*(1-age)+np.array([.62, .45, .26])*age
            cs.append(np.repeat(color*(.80+.25*stain), sides, axis=0))
            base += m*sides
        return tuple(map(np.concatenate, (ps, ns, ts, cs)))


def pressed(roots, height):
    """The soil behind the front pane, as depths below the glass on a grid."""
    step = .0016
    nx, ny = int(2*W/step), int((H+.02)/step)
    x = np.linspace(-W, W, nx+1)
    y = np.linspace(0, 1, ny+1)[:, None]*surface(x, np.full_like(x, D))
    x = np.broadcast_to(x, y.shape)
    flat = np.stack([x.ravel(), y.ravel(), np.zeros(x.size)], 1)
    lumps = sample(height, x/TILE, -y/TILE)
    broad = noise(flat, .035, 2).reshape(x.shape)
    fine = noise(flat, .0045, 3, 3).reshape(x.shape)
    # About half of it touches the glass.
    deep = (lumps-.60)*.030+broad*.0032+fine*.0011-.0011
    for px, py, rx, ry in PORES:
        q = np.stack([x.ravel(), y.ravel(), np.zeros(x.size)], 1)
        wobble = .22*noise(q, .010, 21, 3).reshape(x.shape)
        r = np.hypot((x-px)/rx, (y-py)/ry)+wobble
        deep = np.minimum(deep, np.where(r < 1.3, -.013*np.sqrt(np.clip(1.15-r, 0, None))-.0005, 9))
    # Roots lie in grooves of their own.
    groove = np.zeros_like(x)
    for points, radii, order in roots.lines:
        near = points[:, 2] > D-.005
        if order == 2 or not near.any():
            continue
        for p, r in zip(points[near], radii[near]):
            i, j = int((p[0]+W)/step), int(p[1]/y[-1, 0]*ny)
            reach = int(r*2.4/step)+2
            a, b = slice(max(0, j-reach), j+reach+1), slice(max(0, i-reach), i+reach+1)
            d = np.hypot(x[a, b]-p[0], y[a, b]-p[1])
            groove[a, b] = np.maximum(groove[a, b], np.clip(1.25-d/(r*1.7), 0, 1)*r*2.0)
    touching = np.clip(1+deep/.0004, 0, 1)
    deep = np.minimum(deep, 0)-groove
    return x, y, deep, touching*(groove == 0), nx, ny


def soil(folder, roots):
    height = scan(folder, "height").astype(np.float32)
    height = (height if height.ndim == 2 else height[..., 0])/height.max()
    height = (height-np.percentile(height, 1))/np.ptp(np.percentile(height, [1, 99]))
    parts = []

    def shade(p, dark):
        # Humus on top, paler and redder below.
        down = np.clip((surface(p[:, 0], p[:, 2])-p[:, 1])/.24+.10*noise(p, .05, 7, 3), 0, 1)[:, None]
        s = np.clip((down-.18)/.5, 0, 1)
        s = s*s*(3-2*s)
        color = np.array([.60, .56, .54])*(1-s)+np.array([1.0, .86, .70])*s
        return color*(1+.16*noise(p, .018, 8, 3)[:, None])*dark[:, None]
    x, y, deep, touching, nx, ny = pressed(roots, height)
    p = np.stack([x, y, D+deep], -1).reshape(-1, 3)
    t = grid(nx, ny)
    # Soil held against the glass is damp and dark.
    parts.append((p, normals(p, t), np.stack([p[:, 0], -p[:, 1]], 1)/TILE, t, shade(p, np.clip(1+deep*38, .30, 1).ravel()*(1-.24*touching.ravel()))))
    nx, nz = 200, 110
    x, z = np.meshgrid(np.linspace(-W, W, nx+1), np.linspace(D, -D, nz+1))
    flat = np.stack([x.ravel(), np.zeros(x.size), z.ravel()], 1)
    lumps = sample(height, x/TILE, z/TILE+.4)-.5
    y = surface(x, z)+(lumps*.022+.0035*noise(flat, .03, 12).reshape(x.shape))*np.clip(np.minimum(W-np.abs(x), D-np.abs(z))/.012, 0, 1)
    p = np.stack([x, y, z], -1).reshape(-1, 3)
    t = grid(nx, nz)
    parts.append((p, normals(p, t), np.stack([p[:, 0], p[:, 2]+.4*TILE], 1)/TILE, t, shade(p, np.clip(.92+(lumps.ravel())*.7, .45, 1.1))))
    for side in (-1, 1):
        nz, ny = 100, 80
        z, k = np.meshgrid(np.linspace(D, -D, nz+1)*side, np.linspace(0, 1, ny+1))
        y = k*surface(np.full_like(z, W), z)
        q = np.stack([z.ravel(), y.ravel(), np.full(z.size, side*3.)], 1)
        lumps = sample(height, z/TILE+.3*side, -y/TILE)
        deep = np.minimum((lumps-.60)*.030+.0032*noise(q, .035, 2).reshape(z.shape)+.0010*noise(q, .0045, 3, 3).reshape(z.shape)-.0011, 0)
        deep *= np.clip(np.minimum(D-np.abs(z), .02)/.004, 0, 1)
        p = np.stack([side*(W+deep), y, z], -1).reshape(-1, 3)
        t = grid(nz, ny)
        parts.append((p, normals(p, t), np.stack([p[:, 2]*-side+.3*side*TILE, -p[:, 1]], 1)/TILE, t, shade(p, np.clip(1+deep*38, .3, 1).ravel()*.9)))
    x, y = np.meshgrid(np.linspace(W, -W, 13), np.linspace(0, H, 5))
    p = np.stack([x, y, np.full_like(x, -D)], -1).reshape(-1, 3)
    t = grid(12, 4)
    parts.append((p, normals(p, t), np.stack([-p[:, 0], -p[:, 1]], 1)/TILE, t, shade(p, np.full(len(p), .9))))
    return parts


def ball(cuts):
    """A cube blown up into a sphere."""
    k = np.linspace(-1, 1, cuts+1)
    u, v = np.meshgrid(k, k)
    ps, ts = [], []
    for axis in range(3):
        for side in (-1, 1):
            q = np.zeros((u.size, 3))
            q[:, axis], q[:, (axis+1) % 3], q[:, (axis+2) % 3] = side, u.ravel()*side, v.ravel()
            ts.append(grid(cuts, cuts)+sum(map(len, ps)))
            ps.append(unit(q*(1.0-.0*q)))
    return np.concatenate(ps), np.concatenate(ts)


def stones(roots):
    """Pebbles in the front face and on top."""
    p0, t0 = ball(9)
    ps, ns, ts, cs, base = [], [], [], [], 0
    line = np.concatenate([p for p, _, o in roots.lines if o == 0])
    placed = []
    while len(placed) < 74:
        top = len(placed) > 52
        r = .0028*np.exp(rng.normal(.55, .52))
        r = min(r, .013)
        if top:
            at = np.array([rng.uniform(-W, W)*.96, 0, rng.uniform(-D, D)*.95])
            at[1] = surface(at[0], at[2])+r*.15
        else:
            at = np.array([rng.uniform(-W, W)*.97, rng.uniform(.01, H-.02), D-r*rng.uniform(.15, .8)])
            if any(np.hypot((at[0]-x)/(w+r), (at[1]-y)/(h+r)) < 1.2 for x, y, w, h in PORES):
                continue
        if any(np.linalg.norm(at-q) < r+s+.002 for q, s in placed) or np.linalg.norm(line-at, axis=1).min() < r+.001:
            continue
        placed.append((at, r))
        shape = np.array([1, rng.uniform(.55, .8), rng.uniform(.75, 1)])
        turn = np.linalg.qr(rng.normal(0, 1, (3, 3)))[0]
        q = (p0*(1+.20*noise(p0+len(placed)*3.1, .9, 4, 3)[:, None])*shape*r)@turn
        q = q+at
        if not top:
            q[:, 2] = np.minimum(q[:, 2], D-.0001)
        tone = rng.choice([0, 1, 2, 3], p=[.35, .3, .2, .15])
        color = np.array([[.36, .33, .30], [.50, .42, .32], [.24, .22, .21], [.62, .58, .52]][tone])
        speck = noise(q, r*.35, 31, 3)[:, None]
        ps.append(q)
        flip = t0 if np.linalg.det(turn) > 0 else t0[:, ::-1]
        ns.append(normals(q, flip))
        ts.append(flip+base)
        cs.append(np.clip(color*(1+.30*speck), 0, 1))
        base += len(q)
    return tuple(map(np.concatenate, (ps, ns, ts, cs)))


def main(source, out):
    folder = source/"farm_soil"
    glb = Glb(compact=True)
    rgb = scan(folder, "color", 1024)[..., ::-1]
    image = lambda x, q: glb.image(jpeg(x, 1024, q))
    earth = glb.material("soil", image(rgb, 86), image(scan(folder, "normal", 1024)[..., ::-1], 84), finish=image(scan(folder, "arm", 1024)[..., ::-1], 80), rough=1)
    roots = Roots()
    glb.node("soil", [(earth, *q) for q in soil(folder, roots)])
    p, n, t, c = stones(roots)
    glb.node("stones", [(glb.material("stone", rough=.72), p, n, None, t, c)])
    p, n, t, c = roots.tubes()
    glb.node("roots", [(glb.material("root", rough=.48), p, n, None, t, c)])
    glb.save(out/"soil.glb")
    print("Pores:", ", ".join(f"({x}, {y}, {w}, {h})" for x, y, w, h in PORES))
    seen = np.concatenate([p[(p[:, 2] > D-.004) & (p[:, 1] > .03) & (p[:, 1] < .2)] for p, _, o in roots.lines if o == 0])
    chosen = [seen[0]]
    while len(chosen) < 14:
        d = np.min([np.linalg.norm(seen-c, axis=1) for c in chosen], axis=0)
        chosen.append(seen[d.argmax()])
    print("Along the roots:", ", ".join(f"({p[0]:.3f}, {p[1]:.3f})" for p in chosen))


main(*map(Path, sys.argv[1:3]))
