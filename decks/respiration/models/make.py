"""Sculpts this deck's 3D models. Run it with Blender after changing anything here:

    blender --background --factory-startup --python decks/respiration/models/make.py -- [garden cell mito membrane]

Soft shapes are signed distance functions: negative inside, positive outside. Each is meshed with surface nets,
thinned by Blender, then given its exact normals and colours back from the function. Coordinates are the deck's:
x to the right, y up, z towards the camera. Every part is placed by its own origin. See `world.blood`.
"""
import json, math, os, struct, sys
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
TAU = math.tau
rng = np.random.default_rng(7)


def rgb(h):
    c = np.array([(h >> s) & 255 for s in (16, 8, 0)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return a * (1 - t) + b * t


# ------------------------------------------------------------------------------------------ Distance functions

def length(v): return np.sqrt((v * v).sum(-1))
def ball(p, c, r): return length(p - np.array(c)) - r


def egg(p, c, r):
    r = np.array(r)
    q = (p - np.array(c)) / r
    k = length(q)
    return k * (k - 1) / np.maximum(length(q / r), 1e-6)


def pill(p, a, b, r):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return length(p - a - t[..., None] * d) - r


def slab(p, c, half, r=0.0):
    q = np.abs(p - np.array(c)) - np.array(half) + r
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k): return -smin(-a, -b, k)


def lumps(p, f, seed=0.0):
    """Smooth bumps from about -1 to 1."""
    x, y, z = (p[..., i] * f + seed for i in range(3))
    return (np.sin(x + 1.7 * np.sin(y * 0.9 + 0.3)) * np.cos(y * 1.1 + 0.8 * np.sin(z)) + np.sin(z * 1.3 + 1.1 * np.sin(x * 0.8 + 2.0)) * np.cos(x * 0.7 + y * 0.6)) * 0.5


# ------------------------------------------------------------------------------------------------ Meshing

def net(f, lo, hi, h):
    """Naive surface nets: vertices and outward triangles of f = 0."""
    ax = [np.arange(lo[i], hi[i] + h, h, dtype=np.float32) for i in range(3)]
    yz = np.stack(np.meshgrid(ax[1], ax[2], indexing="ij"), -1)
    V = np.empty([len(a) for a in ax], np.float32)
    for i, x in enumerate(ax[0]):
        V[i] = f(np.concatenate([np.full(yz.shape[:2] + (1,), x), yz], -1).astype(np.float64))
    s = V < 0
    n = np.array(V.shape) - 1
    corner = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    count = sum(s[i:n[0] + i, j:n[1] + j, k:n[2] + k].astype(np.int8) for i, j, k in corner)
    cells = np.argwhere((count > 0) & (count < 8))
    vals = np.stack([V[tuple((cells + c).T)] for c in corner], 1)
    tot, num = np.zeros((len(cells), 3)), np.zeros(len(cells))
    for a in range(8):
        for b in range(a + 1, 8):
            ca, cb = np.array(corner[a]), np.array(corner[b])
            if abs(ca - cb).sum() != 1:
                continue
            m = (vals[:, a] < 0) != (vals[:, b] < 0)
            t = vals[m, a] / (vals[m, a] - vals[m, b])
            tot[m] += ca + t[:, None] * (cb - ca)
            num[m] += 1
    P = (cells + tot / num[:, None]) * h + np.array(lo)
    ident = np.full(tuple(n), -1, np.int64)
    ident[tuple(cells.T)] = np.arange(len(cells))
    quads = []
    for d in range(3):
        e, g = (d + 1) % 3, (d + 2) % 3
        up = [slice(None)] * 3
        dn = [slice(None)] * 3
        up[d], dn[d] = slice(1, None), slice(None, -1)
        at = np.argwhere(s[tuple(dn)] != s[tuple(up)])
        at = at[(at[:, e] > 0) & (at[:, g] > 0) & (at[:, e] < n[e]) & (at[:, g] < n[g])]
        ring = []
        for x, y in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
            c = at.copy()
            c[:, e] += x
            c[:, g] += y
            ring.append(ident[tuple(c.T)])
        q = np.stack(ring, 1)
        inside = s[tuple(at.T)]
        quads.append(np.where(inside[:, None], q, q[:, ::-1]))
    q = np.concatenate(quads)
    return P, np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def thin(P, T, faces):
    if len(T) <= faces:
        return P, T
    me = bpy.data.meshes.new("t")
    me.from_pydata(P.tolist(), [], T.tolist())
    o = bpy.data.objects.new("t", me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = faces / len(T)
    m.use_collapse_triangulate = True
    out = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    out.calc_loop_triangles()
    P = np.array([v.co[:] for v in out.vertices])
    T = np.array([t.vertices[:] for t in out.loop_triangles])
    bpy.data.objects.remove(o)
    return P, T


def slope(f, P, e):
    return np.stack([f(P + np.eye(3)[i] * e) - f(P - np.eye(3)[i] * e) for i in range(3)], -1) / (2 * e)


def sculpt(f, lo, hi, h, faces, color, mat):
    """`color` is a hex number, or a function of points giving linear colours."""
    P, T = net(f, lo, hi, h)
    P, T = thin(P, T, faces)
    for _ in range(3):
        g = slope(f, P, h * 0.3)
        k = (g * g).sum(-1)
        P = P - (np.clip(f(P), -h, h) / np.maximum(k, 0.2))[:, None] * g
    N = slope(f, P, h * 0.6)
    N /= np.maximum(length(N), 1e-9)[:, None]
    C = np.broadcast_to(rgb(color), P.shape) if isinstance(color, int) else color(P)
    return dict(P=P, N=N, C=C, T=T, mat=mat)


def sheet(P, C, mat, flip=False):
    """A grid of points (rows, columns, 3) as one smooth, two-sided surface."""
    a, b = P.shape[:2]
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    N /= np.maximum(length(N), 1e-12)[..., None]
    i = np.arange(a * b).reshape(a, b)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    if flip:
        N, T = -N, T[:, ::-1]
    return dict(P=P.reshape(-1, 3), N=N.reshape(-1, 3), C=np.broadcast_to(C, P.shape).reshape(-1, 3), T=T, mat=mat)


def tube(pts, radii, color, mat, around=12):
    """A round, tapering tube along a line of points."""
    pts = np.array(pts, float)
    d = np.gradient(pts, axis=0)
    d /= np.maximum(length(d), 1e-9)[:, None]
    ref = np.array([0, 0, 1.0]) if abs(d[0][2]) < 0.8 else np.array([1.0, 0, 0])
    rows = []
    for p, t, r in zip(pts, d, radii):
        u = np.cross(t, ref)
        u /= np.linalg.norm(u)
        v = np.cross(t, u)
        rows.append([p + (u * math.cos(a) + v * math.sin(a)) * r for a in np.linspace(0, TAU, around + 1)])
    rows.append([pts[-1] + d[-1] * radii[-1] * 0.6] * (around + 1))
    C = rgb(color) if isinstance(color, int) else color
    return sheet(np.array(rows), C if np.ndim(C) == 1 else np.concatenate([C, C[-1:]])[:, None, :], mat, flip=True)


ICO = {}


def bead(c, r, color, mat, detail=2):
    if detail not in ICO:
        import bmesh
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
        bm.verts.ensure_lookup_table()
        ICO[detail] = (np.array([v.co[:] for v in bm.verts]), np.array([[v.index for v in f.verts] for f in bm.faces]))
        bm.free()
    P, T = ICO[detail]
    r = np.broadcast_to(np.array(r, float), 3)
    N = P / r
    N /= length(N)[:, None]
    return dict(P=P * r + np.array(c), N=N, C=np.broadcast_to(rgb(color), P.shape), T=T, mat=mat)


# ------------------------------------------------------------------------------------------------ Saving

def material(rough=0.5, coat=0.0, alpha=1.0, glow=0.0):
    m = {"pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, alpha], "metallicFactor": 0, "roughnessFactor": rough}, "doubleSided": True}
    if coat:
        m["extensions"] = {"KHR_materials_clearcoat": {"clearcoatFactor": coat, "clearcoatRoughnessFactor": 0.1}}
    if alpha < 1:
        m["alphaMode"] = "BLEND"
    if glow:
        m["emissiveFactor"] = [glow] * 3
    return m


def save(name, parts):
    mats, nodes, meshes, views, access, blob = [], [], [], [], [], bytearray()

    def put(a, kind, ctype, target, **extra):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": a.nbytes, "target": target})
        blob.extend(a.tobytes())
        access.append({"bufferView": len(views) - 1, "componentType": ctype, "count": len(a), "type": kind, **extra})
        return len(access) - 1

    for part, bits in parts.items():
        prims = []
        for m in {json.dumps(b["mat"], sort_keys=True): b["mat"] for b in bits}.values():
            same = [b for b in bits if b["mat"] == m]
            base = np.cumsum([0] + [len(b["P"]) for b in same])
            P, N, C = (np.concatenate([b[k] for b in same]) for k in "PNC")
            T = np.concatenate([b["T"] + o for b, o in zip(same, base)])
            C = np.concatenate([np.clip(C, 0, 1), np.ones((len(C), 1))], 1)
            if m not in mats:
                mats.append(m)
            P = P.astype("<f4")
            prims.append({"attributes": {
                "POSITION": put(P, "VEC3", 5126, 34962, min=P.min(0).tolist(), max=P.max(0).tolist()),
                "NORMAL": put(N.astype("<f4"), "VEC3", 5126, 34962),
                "COLOR_0": put(np.round(C * 65535).astype("<u2"), "VEC4", 5123, 34962, normalized=True)},
                "indices": put(T.astype("<u4").reshape(-1), "SCALAR", 5125, 34963), "material": mats.index(m)})
        print("  ", part, sum(len(b["T"]) for b in bits), "triangles")
        meshes.append({"primitives": prims})
        nodes.append({"mesh": len(meshes) - 1, "name": part})
    doc = {"asset": {"version": "2.0"}, "extensionsUsed": ["KHR_materials_clearcoat"], "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}],
           "nodes": nodes, "meshes": meshes, "materials": mats, "accessors": access, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
    j = json.dumps(doc, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    blob += b"\0" * (-len(blob) % 4)
    with open(os.path.join(HERE, name + ".glb"), "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(blob), 0x004E4942) + blob)
    print(name, round((28 + len(j) + len(blob)) / 1e6, 2), "MB")


# ------------------------------------------------------------------------------------------------ The plant

# Air pockets in the cut face of the soil: x, y, width, height. `slides/flood.blood` fills the same ones.
PORES = [(-2.05, -0.62, 0.17, 0.10), (-1.45, -1.02, 0.20, 0.13), (-2.0, -1.45, 0.15, 0.11), (-1.25, -1.72, 0.17, 0.10), (-1.85, -2.12, 0.21, 0.12), (-0.62, -0.62, 0.14, 0.09),
         (-0.55, -1.42, 0.16, 0.12), (-0.72, -2.2, 0.17, 0.10), (0.42, -0.78, 0.15, 0.10), (0.55, -1.62, 0.18, 0.12), (0.38, -2.28, 0.15, 0.10), (1.05, -0.58, 0.17, 0.09),
         (1.3, -1.28, 0.19, 0.13), (1.15, -2.02, 0.17, 0.11), (1.95, -0.88, 0.18, 0.12), (2.05, -1.62, 0.15, 0.11), (1.85, -2.2, 0.20, 0.11)]
FACE = 1.6


def stem_at(h): return np.array([0.10 * math.sin(1.3 * h), h, 1.2 + 0.06 * math.sin(h * 1.9)])


def garden():
    stones = [(np.array([rng.uniform(-2.3, 2.3), rng.uniform(-2.4, -0.4), FACE - 0.02]), rng.uniform(0.05, 0.14), rng.integers(3)) for _ in range(70)]
    stones = [s for s in stones if all(math.hypot((s[0][0] - x) / (w + s[1] + 0.04), (s[0][1] - y) / (h + s[1] + 0.04)) > 1 for x, y, w, h in PORES) and abs(s[0][0]) > 0.2]

    def earth(p):
        d = slab(p, (0, -1.3, 0), (2.5, 1.3, FACE), 0.16) + 0.012 * lumps(p, 9)
        top = 0.05 * lumps(p, 2.2, 1.0) * np.clip((p[..., 1] + 0.5) * 2, 0, 1)
        d = d - top
        for x, y, w, h in PORES:
            d = smax(d, -egg(p, (x, y, FACE + 0.02), (w, h, 0.17)), 0.05)
        return d

    def layers(p):
        y = p[..., 1] + 0.09 * lumps(p * np.array([1, 0, 1]), 2.1, 3.0)
        grain = 0.5 + 0.5 * lumps(p, 17, 5.0)
        dark, mid, low = rgb(0x4B3324), rgb(0x74503A), rgb(0x9C7552)
        c = mix(mix(low, mid, (y + 1.95) * 7), dark, (y + 1.02) * 7)
        c = c * (0.82 + 0.3 * grain)[..., None]
        return mix(c, mix(rgb(0x5E9A3C), rgb(0x86B84B), grain), (y + 0.17) * 22)

    bits = [sculpt(earth, (-2.7, -2.75, -1.8), (2.7, 0.25, 1.85), 0.035, 60000, layers, material(0.95))]
    for c, r, k in stones:
        bits.append(bead(c, (r, r * 0.75, r * 0.45), (0xB9A68C, 0x8F8175, 0xD5C4A5)[k], material(0.8), 3))
    grass = []
    for _ in range(620):
        x, z = rng.uniform(-2.36, 2.36), rng.uniform(-1.46, 1.46)
        if math.hypot(x, z - 1.2) < 0.2:
            continue
        a, tall, lean = rng.uniform(0, TAU), rng.uniform(0.09, 0.24), rng.uniform(0.02, 0.10)
        side, out = np.array([math.cos(a), 0, math.sin(a)]) * 0.017, np.array([-math.sin(a), 0, math.cos(a)])
        rows = [[np.array([x, -0.03, z]) + np.array([0, tall * t, 0]) + out * lean * t * t + s * side * (1 - t ** 2) for s in (-1, 0, 1)] for t in np.linspace(0, 1, 5)]
        grass.append(sheet(np.array(rows), mix(rgb(0x5E9A3C), rgb(0xA4CF5E), np.linspace(0, 1, 5))[:, None, :], material(0.8)))
    bits += grass

    roots = []
    cream, tip = rgb(0xEAD6AE), rgb(0xFFF7E2)

    def root(at, way, long, r, depth):
        n = max(int(long / 0.045), 8)
        pts, a, p, wob = [], way, np.array(at, float), rng.uniform(0, TAU)
        for i in range(n):
            pts.append(p.copy())
            a += 0.10 * math.sin(i * 0.33 + wob) + (-math.pi / 2 - a) * 0.012
            p = p + np.array([math.cos(a), math.sin(a), 0]) * long / n
            p[0] = np.clip(p[0], -2.35, 2.35)
            p[1] = max(p[1], -2.45)
            p[2] = FACE + 0.02
        t = np.linspace(0, 1, n)
        roots.append(tube(pts, r * (1 - 0.82 * t), mix(cream, tip, t ** 2), material(0.6, 0.15), 12 if depth < 2 else 8))
        if depth < 2:
            for i in range(int(n * 0.14), n - 4, 7 if depth == 0 else 6):
                side = 1 if (i // (7 if depth == 0 else 6)) % 2 else -1
                k = 1 - i / n
                root(pts[i], -math.pi / 2 + side * rng.uniform(0.85, 1.25), (1.95 if depth == 0 else 0.55) * (0.35 + 0.65 * k) * rng.uniform(0.7, 1.05), r * (0.55 if depth == 0 else 0.5) * (0.5 + 0.5 * k), depth + 1)

    root((stem_at(0)[0], -0.10, FACE - 0.1), -math.pi / 2, 2.35, 0.08, 0)
    hs = np.linspace(-0.1, 2.95, 40)
    stem = [tube([stem_at(h) for h in hs], 0.066 - 0.013 * hs, mix(rgb(0x6E8F3E), rgb(0x9CC95A), (hs + 0.1) / 3), material(0.55, 0.3), 20)]

    # One leaf. It starts at the stem and reaches along +z.
    n, m = 90, 49
    u, v = np.linspace(0, 1, n), np.linspace(-1, 1, m)
    a = 0.62 - 1.35 * u ** 1.3
    z, y = 0.26 + np.cumsum(np.cos(a)) / n, 0.13 + np.cumsum(np.sin(a)) / n
    w = 0.315 * np.sin(math.pi * u ** 0.72) ** 0.82 * (1 - 0.1 * u)
    U, W = np.meshgrid(u, v, indexing="ij")
    ph = U * 8.5 - np.abs(W) * 1.5
    vein = np.exp(-((ph - np.round(ph)) / 0.075) ** 2) * np.clip(1.15 - np.abs(W), 0, 1) * np.clip(np.abs(W) * 30, 0, 1)
    rib = np.exp(-(W * w[:, None] / 0.011) ** 2)
    puff = 0.016 * np.abs(np.sin(ph * math.pi)) * (1 - W ** 2) + 0.012 * np.sin(U * 21 + np.sign(W)) * W ** 4
    P = np.stack([W * w[:, None], y[:, None] + np.abs(W) * w[:, None] * 0.42 - W ** 2 * w[:, None] * 0.30 + puff, np.broadcast_to(z[:, None], U.shape)], -1)
    C = mix(mix(rgb(0x2A9340), rgb(0x68BE48), 0.5 + 0.5 * np.sin(U * 3 + 1)), rgb(0xC6E48B), np.maximum(vein * 0.55, rib))
    s = np.linspace(0, 1, 14)
    stalk = [np.array([0, 0.13 * t ** 0.8, 0.275 * t]) for t in s]
    leaf = [sheet(P, C, material(0.42, 0.35), flip=True), tube(stalk, 0.021 - 0.008 * s, 0x9CC95A, material(0.55, 0.3), 12)]
    save("garden", {"block": bits, "roots": roots, "stem": stem, "leaf": leaf})


# ------------------------------------------------------------------------------------------ The mitochondrion

LONG, WIDE = 3.4, 2.0  # half the straight part, and the radius


def mito_skin(p): return pill(p, (-LONG, 0, 0), (LONG, 0, 0), WIDE) + 0.05 * lumps(p, 1.1, 2.0)


def mito_core(p):
    """The space inside the inner membrane, with its folds taken out."""
    d = mito_skin(p) + 0.42
    for i in range(10):
        x = -4.35 + i * 0.965
        side = 1 if i % 2 else -1
        q = p.copy()
        q[..., 0] -= 0.13 * np.sin(p[..., 1] * 2.1 + i * 1.7)
        fold = slab(q, (x, side * 1.45, 0), (0.15, 2.0 - 0.18 * (i % 3), 1.75), 0.15)
        d = smax(d, -fold, 0.22)
    return d


def mitochondrion(front=0.55):
    cut = lambda d, p, z: smax(d, p[..., 2] - z, 0.05)
    outer = lambda p: cut(np.maximum(mito_skin(p), -mito_skin(p) - 0.17), p, front)
    inner = lambda p: cut(np.maximum(mito_core(p), -mito_core(p) - 0.115), p, front)
    gel = lambda p: smax(mito_core(p) + 0.10, p[..., 2] - (front - 0.75) - 0.05 * lumps(p, 2.4), 0.06)
    lo, hi = (-5.6, -2.2, -2.2), (5.6, 2.2, front + 0.15)
    edge = lambda p: np.clip((p[..., 2] - front + 0.09) * 18, 0, 1)
    return outer, inner, gel, lo, hi, edge


def mito():
    outer, inner, gel, lo, hi, edge = mitochondrion()
    paint_out = lambda p: mix(mix(rgb(0xE8604C), rgb(0xF07A5C), 0.5 + 0.5 * lumps(p, 2.0)), rgb(0xFFC2A3), edge(p))
    paint_in = lambda p: mix(mix(rgb(0xD6402F), rgb(0xF0683A), 0.5 + 0.5 * lumps(p, 2.5, 1.0)), rgb(0xFFA65C), edge(p))
    paint_gel = lambda p: mix(rgb(0xB23A2C), rgb(0xD9602F), 0.5 + 0.5 * lumps(p, 3.1))
    # ATP synthase stands on the inside of the folds.
    z = 0.42
    g = np.stack(np.meshgrid(np.arange(-5.4, 5.4, 0.03), np.arange(-2.0, 2.0, 0.03), [z], indexing="ij"), -1).reshape(-1, 3)
    near = g[np.abs(mito_core(g) + 0.115) < 0.018]
    rng.shuffle(near)
    kept = []
    for p in near:
        if all(math.dist(p, q) > 0.21 for q in kept):
            kept.append(p)
    kept = np.array(kept)
    into = -slope(mito_core, kept, 0.02)
    into[:, 2] = 0
    into /= length(into)[:, None]
    knobs = []
    for p, d in zip(kept, into):
        knobs += [bead(p + d * 0.13, 0.062, 0xFFD25A, material(0.35, 0.8), 2), tube([p, p + d * 0.06, p + d * 0.13], [0.022] * 3, 0xE59A3A, material(0.5), 6)]
    save("mito", {
        "outer": [sculpt(outer, lo, hi, 0.05, 60000, paint_out, material(0.38, 0.6))],
        "inner": [sculpt(inner, lo, hi, 0.04, 130000, paint_in, material(0.34, 0.6))],
        "matrix": [sculpt(gel, lo, hi, 0.06, 26000, paint_gel, material(0.7))],
        "knobs": knobs})


# ------------------------------------------------------------------------------------------------ The cell

def cell():
    def rim(p): return 1.55 + 0.75 * np.clip(-p[..., 2] / 3.0, -1, 1)

    def plan(p):
        q = np.stack([np.abs(p[..., 0]) - 5.4 + 1.7, np.abs(p[..., 2]) - 3.6 + 1.7], -1)
        return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - 1.7 + 0.06 * lumps(p * np.array([1, 0, 1]), 0.9, 4.0)

    def wall(p):
        side = np.maximum(plan(p), -plan(p) - 0.34)
        d = np.minimum(side, np.maximum(plan(p), p[..., 1] - 0.0))
        return smax(smax(d, p[..., 1] - rim(p), 0.24), -p[..., 1] - 0.35, 0.2)

    gel = lambda p: smax(smax(plan(p) + 0.32, p[..., 1] - 0.42 - 0.07 * lumps(p, 1.3) - 0.25 * np.exp(-((plan(p) + 0.32) / 0.25) ** 2), 0.1), -p[..., 1] - 0.1, 0.1)
    lo, hi = (-5.7, -0.5, -3.9), (5.7, 2.6, 3.9)
    wall_paint = lambda p: mix(mix(rgb(0x5FA83C), rgb(0x8CC653), 0.5 + 0.5 * lumps(p, 2.2)), rgb(0xD9F09A), (p[..., 1] - rim(p) + 0.30) * 5)

    # A chloroplast, opened to show its stacks.
    stacks = [(-0.62, 0.05, 4), (-0.27, -0.22, 5), (-0.18, 0.24, 4), (0.17, 0.0, 5), (0.48, 0.23, 4), (0.55, -0.18, 4)]

    def coins(p):
        d = np.full(p.shape[:-1], 9.0)
        for x, z, n in stacks:
            for k in range(n):
                q = p - np.array([x, -0.10 + k * 0.085, z])
                r = np.hypot(q[..., 0], q[..., 2])
                d = np.minimum(d, length(np.maximum(np.stack([r - 0.125, np.abs(q[..., 1]) - 0.006], -1), 0)) - 0.03)
        return d

    hull = lambda p: egg(p, (0, 0, 0), (1.05, 0.46, 0.66))
    shell = lambda p: smax(np.maximum(hull(p), -hull(p) - 0.085), p[..., 1] - 0.13, 0.04)
    fill = lambda p: smax(hull(p) + 0.07, p[..., 1] + 0.03, 0.03)
    chloro = lambda p: np.minimum(np.minimum(shell(p), fill(p)), coins(p))
    chloro_paint = lambda p: np.where((coins(p) < np.minimum(shell(p), fill(p)))[..., None], rgb(0x1C7A34), np.where((shell(p) < fill(p))[..., None], mix(rgb(0x34A046), rgb(0xA5E070), (p[..., 1] - 0.06) * 14), rgb(0x86CF58)))

    # A nucleus with a wedge taken out.
    def nucleus(p):
        ball_ = ball(p, (0, 0, 0), 1.0) + 0.018 * lumps(p, 11)
        wedge = smax(smax(-p[..., 2] + 0.05, -p[..., 1] - 0.1, 0.05), -p[..., 0] - 0.35, 0.05)
        return np.minimum(np.minimum(smax(np.maximum(ball_, -ball_ - 0.09), -wedge, 0.04), smax(ball_ + 0.16, -(wedge + 0.0), 0.04)), ball(p, (0.2, 0.05, 0.0), 0.36))

    def nucleus_paint(p):
        r = length(p)
        c = mix(rgb(0xB59AE8), rgb(0x7C5CC4), (r - 0.80) * 12)
        return np.where((ball(p, (0.2, 0.05, 0.0), 0.36) < 0.03)[..., None], rgb(0x5B3AA8), c)

    outer, inner, matrix, mlo, mhi, edge = mitochondrion()
    small = [sculpt(outer, mlo, mhi, 0.08, 9000, lambda p: mix(rgb(0xF0634A), rgb(0xFFC2A3), edge(p)), material(0.38, 0.5)),
             sculpt(inner, mlo, mhi, 0.055, 16000, lambda p: mix(rgb(0xD6402F), rgb(0xFFA65C), edge(p)), material(0.38, 0.5)),
             sculpt(matrix, mlo, mhi, 0.09, 4000, 0xB8412C, material(0.8))]
    save("cell", {
        "wall": [sculpt(wall, lo, hi, 0.055, 46000, wall_paint, material(0.6, 0.2))],
        "gel": [sculpt(gel, lo, hi, 0.07, 16000, lambda p: mix(rgb(0xA9D86A), rgb(0xCBEB8B), 0.5 + 0.5 * lumps(p, 1.7)), material(0.32, 0.5))],
        "chloroplast": [sculpt(chloro, (-1.2, -0.6, -0.8), (1.2, 0.6, 0.8), 0.018, 34000, chloro_paint, material(0.4, 0.5))],
        "nucleus": [sculpt(nucleus, (-1.15,) * 3, (1.15,) * 3, 0.03, 26000, nucleus_paint, material(0.45, 0.4))],
        "vacuole": [sculpt(lambda p: egg(p, (0, 0, 0), (2.5, 1.15, 1.55)) + 0.09 * lumps(p, 1.5, 6.0), (-2.9, -1.5, -2), (2.9, 1.5, 2), 0.07, 14000, 0x6FC7E8, material(0.12, 1.0, 0.42))],
        "mito": small})


# ------------------------------------------------------------------------------------------------ The membrane

PROTEINS = [(-4.5, 1.65, 0.95), (-1.55, 0.85, 0.85), (0.95, 0.85, 0.8), (4.0, 1.25, 0.75)]  # x, half width, half depth. `slides/chain.blood` uses the same places.


def membrane():
    lipids = []
    for side in (1, -1):
        for j in range(8):
            for i in range(66):
                x = -11.7 + i * 0.36 + (j % 2) * 0.18 + rng.uniform(-0.03, 0.03)
                z = 0.95 - j * 0.33 + rng.uniform(-0.03, 0.03)
                if any(((x - a) / (w + 0.1)) ** 2 + (z / (d + 0.12)) ** 2 < 1 or (z > 0 and abs(x - a) < w + 0.02) for a, w, d in PROTEINS):
                    continue
                y = side * (0.62 + rng.uniform(-0.025, 0.025))
                lipids.append(bead((x, y, z), 0.172, 0xF2785A if side > 0 else 0xE8604C, material(0.35, 0.6), 3 if j < 2 else 2))
                for k in (-1, 1):
                    s = rng.uniform(0, TAU)
                    pts = [(x + k * 0.06 + 0.03 * math.sin(s + t * 5), y - side * (0.12 + t * 0.44), z + 0.02 * math.cos(s + t * 4)) for t in np.linspace(0, 1, 5)]
                    lipids.append(tube(pts, [0.036] * 5, 0xFFD9A8, material(0.6), 6))

    def lump(d, k=0.05): return lambda p: d(p) + k * lumps(p, 5.0, 1.0) + k * 0.3 * lumps(p, 9, 2.0)

    def paint(a, b): return lambda p: mix(rgb(a), rgb(b), 0.5 + 0.55 * lumps(p, 4.5, 3.0))

    one = lump(lambda p: smin(egg(p, (0, 0, 0), (1.62, 0.86, 0.8)), smin(pill(p, (-0.95, -0.5, 0), (-1.25, -1.75, 0), 0.46), ball(p, (-1.3, -2.2, 0), 0.5), 0.25), 0.4))
    three = lump(lambda p: smin(egg(p, (0, 0.1, 0), (0.82, 1.05, 0.72)), np.minimum(ball(p, (-0.38, -1.2, 0), 0.5), ball(p, (0.38, -1.2, 0), 0.5)), 0.35))
    four = lump(lambda p: smin(egg(p, (0, -0.1, 0), (0.78, 1.02, 0.7)), ball(p, (0.1, 0.85, 0), 0.42), 0.35))
    stator = lump(lambda p: smin(egg(p, (0.82, 0, 0), (0.40, 0.78, 0.55)), pill(p, (1.0, -0.3, 0), (1.03, -2.7, 0), 0.105), 0.25), 0.03)
    ring = []
    for k in range(10):
        a = TAU * k / 10
        c = 0xFFF0C8 if k == 0 else (0xF0A02C if k % 2 else 0xF7B548)
        ring.append(sculpt(lambda p: pill(p, (0.36 * math.sin(a), -0.66, 0.36 * math.cos(a)), (0.36 * math.sin(a), 0.62, 0.36 * math.cos(a)), 0.135),
                           (-0.6, -0.95, -0.6), (0.6, 0.95, 0.6), 0.035, 1800, c, material(0.35, 0.6)))
    shaft = lump(lambda p: smin(pill(p, (0, -0.6, 0), (0.05, -2.2, 0), 0.17), egg(p, (0.12, -0.95, 0.08), (0.24, 0.16, 0.2)), 0.15), 0.02)
    ring.append(sculpt(shaft, (-0.5, -2.6, -0.5), (0.6, -0.4, 0.5), 0.03, 5000, 0xFFD98A, material(0.4, 0.5)))
    head = []
    for k in range(6):
        a = TAU * (k + 0.5) / 6
        f = lump(lambda p: egg(p, (0.47 * math.sin(a), -2.25, 0.47 * math.cos(a)), (0.40, 0.68, 0.40)), 0.03)
        head.append(sculpt(f, (-1.05, -3.1, -1.05), (1.05, -1.4, 1.05), 0.04, 4200, paint(0xE98A1E, 0xF4A436) if k % 2 else paint(0xFFC95A, 0xFFDB86), material(0.4, 0.5)))
    skin = material(0.42, 0.45)
    save("membrane", {
        "lipids": lipids,
        "one": [sculpt(one, (-2.1, -3.0, -1.1), (1.9, 1.2, 1.1), 0.045, 22000, paint(0x6D7FE8, 0x93A4FF), skin)],
        "three": [sculpt(three, (-1.1, -2.0, -1.0), (1.1, 1.4, 1.0), 0.04, 16000, paint(0x7A6BE0, 0xA899FF), skin)],
        "four": [sculpt(four, (-1.1, -1.4, -1.0), (1.1, 1.6, 1.0), 0.04, 16000, paint(0x5C93E8, 0x8CBcFF), skin)],
        "stator": [sculpt(stator, (0.2, -3.0, -0.8), (1.5, 1.0, 0.8), 0.035, 9000, paint(0xC9731B, 0xDB8A2C), skin)],
        "rotor": ring, "head": head})


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for make in (garden, cell, mito, membrane):
        if not args or make.__name__ in args:
            rng = np.random.default_rng(7)
            make()
