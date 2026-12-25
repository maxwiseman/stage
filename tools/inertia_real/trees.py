"""Turn scanned trees of millions of triangles into models for a live scene.

    trees.py CACHE OUT [name ...]

A scan models every needle. This groups the foliage into clusters, draws the
most typical clusters into one atlas and rebuilds each tree from bent cards
that carry the nearest of those pictures. Wood keeps its scanned bark on a
simplified mesh. Every variant has three levels of detail:

    a_near, a_near_leaves   trunk and branches, and bent cards
    a_mid, a_mid_leaves     a plain trunk, and fewer, larger cards
    a_far_leaves            two crossed pictures of the whole tree
    a_far                   the same of the wood alone, for trees that turn in autumn

Leaves are parts of their own so that a deck can tint them for autumn.

Needs numpy, opencv-python and meshoptimizer.
"""
import ctypes
import json
from pathlib import Path
import struct
import sys

import cv2
import meshoptimizer
import numpy as np

# The binding leaves out the types of this call, so sizes would pass as 32 bits.
F, U, N = ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_uint), ctypes.c_size_t
_simplify = meshoptimizer.simplifier.lib.meshopt_simplifyWithAttributes
_simplify.argtypes = [U, U, N, F, N, N, F, N, F, N, ctypes.POINTER(ctypes.c_ubyte), N, ctypes.c_float, ctypes.c_uint, F]
_simplify.restype = N

SIDE, CELL, SS = 2048, 256, 3
PROTOTYPES = 48
rng = np.random.default_rng(7)

SPECIES = {
    # squash > 1 keeps clusters flat, like the layered branches of a fir.
    "fir": dict(source="fir_tree_01", nodes={"a": "fir_tree_01_a_LOD0", "b": "fir_tree_01_b_LOD0"},
                leaves=["fir_tree_01_twig"], squash=2.4, near=760, mid=240, trunk=3400, branch=4200, tint=(1.0, 1.0, 1.0), bark=1024),
    "pine": dict(source="pine_tree_01", nodes={"a": "pine_tree_01_a_LOD0", "b": "pine_tree_01_b_LOD0"},
                 leaves=["pine_tree_01_twig"], squash=1.4, near=760, mid=240, trunk=3400, branch=5200, tint=(1.0, 1.0, 1.0), bark=1024),
    "ash": dict(source="tree_small_02", nodes={"a": "tree_small_02_LOD0"}, leaves=["tree_small_02_leaves"], squash=1.25,
                near=1000, mid=300, trunk=2600, branch=5200, tint=(1.0, 1.0, 1.0), scale=3.1, bark=1024, turns=True),
}


def load(folder, name, only=None):
    doc = json.loads((folder/name/f"{name}.gltf").read_text())
    blobs = [np.memmap(folder/name/b["uri"], np.uint8, "r") for b in doc["buffers"]]

    def read(i):
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        kind = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        start = v.get("byteOffset", 0)+a.get("byteOffset", 0)
        if v.get("byteStride", 0) not in (0, n*kind().nbytes):
            raise ValueError("Interleaved buffers are not supported")
        return blobs[v["buffer"]][start:start+a["count"]*n*kind().nbytes].view(kind).reshape(-1, n)

    def picture(m, slot):
        t = m["pbrMetallicRoughness"].get("baseColorTexture") if slot == "color" else m.get("normalTexture")
        uri = doc["images"][doc["textures"][t["index"]]["source"]]["uri"]
        return cv2.imread(str(folder/name/uri))[..., ::-1]
    images = {m["name"]: (picture(m, "color"), picture(m, "normal")) for m in doc["materials"]}
    nodes = {}
    for node in doc["nodes"]:
        if "mesh" not in node or only and node["name"] not in only:
            continue
        # A few dead twigs have no UVs. Nobody will miss them.
        nodes[node["name"]] = [
            (doc["materials"][p["material"]]["name"], read(p["attributes"]["POSITION"]), read(p["attributes"]["NORMAL"]),
             read(p["attributes"]["TEXCOORD_0"]), read(p["indices"]).reshape(-1, 3).astype(np.uint32))
            for p in doc["meshes"][node["mesh"]]["primitives"] if "TEXCOORD_0" in p["attributes"]]
    return nodes, images


def unit(v):
    return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def pieces(p, tris):
    """A label for every triangle, equal where triangles touch."""
    _, weld = np.unique(np.round(p*2000).astype(np.int64), axis=0, return_inverse=True)
    t = weld.ravel()[tris]
    label = np.arange(t.max()+1)
    while True:
        low = label[t].min(axis=1)
        new = label.copy()
        for k in range(3):
            np.minimum.at(new, t[:, k], low)
        new = new[new]
        if (new == label).all():
            return label[t[:, 0]]
        label = new


def simplify(p, n, uv, tris, target):
    """Collapse a mesh to about `target` triangles, keeping its UV seams."""
    # Some scans share no vertices at all, which leaves nothing to collapse.
    _, first, weld = np.unique(np.hstack([np.round(p*5000), np.round(uv*4096)]).astype(np.int32), axis=0, return_index=True, return_inverse=True)
    tris = weld.ravel()[tris].astype(np.uint32)
    tris = tris[(tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 2] != tris[:, 0])]
    p, n, uv = (np.ascontiguousarray(x[first], np.float32) for x in (p, n, uv))
    extra = np.ascontiguousarray(np.hstack([n, uv]), np.float32)
    keep = np.arange(len(tris))
    part, area = None, None
    while True:
        ix = np.ascontiguousarray(tris[keep].ravel(), np.uint32)
        if len(keep) > target:
            out = np.zeros_like(ix)
            got = meshoptimizer.simplify_with_attributes(out, ix, p, extra, np.array([.03, .03, .03, .12, .12], np.float32), len(ix), len(p), 12, 20, 5,
                                                         None, target*3, 1.)
            ix = out[:got]
        if len(ix) <= target*3*1.2:
            break
        # A twig is a tube that can get no simpler. Leave out the thinnest.
        if part is None:
            part = pieces(p, tris)
            area = np.linalg.norm(np.cross(p[tris[:, 1]]-p[tris[:, 0]], p[tris[:, 2]]-p[tris[:, 0]]), axis=1)
            size = np.bincount(part, area)[part]
        sizes = np.unique(size[keep])
        if len(sizes) == 1:
            break
        keep = keep[size[keep] >= sizes[max(1, len(sizes)//3)]]
    used, ix = np.unique(ix, return_inverse=True)
    return p[used], n[used], uv[used], ix.reshape(-1, 3).astype(np.uint32)


class Leaves:
    """The foliage of one variant, as triangles."""
    def __init__(self, parts, images):
        self.p = np.concatenate([p[t] for _, p, _, _, t in parts])
        self.n = np.concatenate([n[t].mean(axis=1) for _, _, n, _, t in parts])
        self.uv = np.concatenate([uv[t] for _, _, _, uv, t in parts])
        self.image = images[parts[0][0]][0]
        self.c = self.p.mean(axis=1)
        self.area = np.linalg.norm(np.cross(self.p[:, 1]-self.p[:, 0], self.p[:, 2]-self.p[:, 0]), axis=1)*.5
        self.low, self.high = self.c.min(axis=0), self.c.max(axis=0)
        self.voxels()

    def voxels(self):
        self.step = max(self.high-self.low)/48
        self.dims = np.ceil((self.high-self.low)/self.step).astype(int)+1
        at = ((self.c-self.low)/self.step).astype(int)
        flat = np.ravel_multi_index(at.T, self.dims)
        self.grid = np.bincount(flat, self.area, np.prod(self.dims)).reshape(self.dims)/self.step**3

    def open(self, points):
        """How much of the sky above each point the foliage lets through."""
        light = np.zeros(len(points))
        total = 0.
        for up in (.1, .45, .8, 1.):
            for k in range(1 if up == 1. else 8):
                a = k*np.pi/4
                r = np.sqrt(1-up*up)
                d = np.array([r*np.cos(a), up, r*np.sin(a)])
                deep = np.zeros(len(points))
                for s in range(1, 14):
                    q = ((points+d*s*self.step-self.low)/self.step).astype(int)
                    ok = np.all((q >= 0) & (q < self.dims), axis=1)
                    deep[ok] += self.grid[tuple(q[ok].T)]*self.step
                w = .35+up
                light += np.exp(-.5*deep)*w
                total += w
        return light/total

    def clusters(self, count, squash):
        """Group triangles by place. Returns a label for every triangle."""
        k = np.array([1., squash, 1.], np.float32)
        pick = rng.choice(len(self.c), min(len(self.c), 220*count), p=self.area/self.area.sum())
        _, _, centers = cv2.kmeans((self.c[pick]*k).astype(np.float32), count, None, (3, 12, 1e-3), 1, cv2.KMEANS_PP_CENTERS)
        label = np.empty(len(self.c), np.int32)
        for i in range(0, len(self.c), 100000):
            x = (self.c[i:i+100000]*k).astype(np.float32)
            label[i:i+100000] = ((centers**2).sum(axis=1)[None]-2*x@centers.T).argmin(axis=1)
        return label


def frames(leaves, label, count):
    """Fit a bent card to every cluster."""
    order = np.argsort(label, kind="stable")
    starts = np.searchsorted(label[order], np.arange(count+1))
    middle = (leaves.low+leaves.high)*.5
    out = []
    for k in range(count):
        ix = order[starts[k]:starts[k+1]]
        if len(ix) < 24:
            continue
        some = ix if len(ix) < 3000 else rng.choice(ix, 3000, replace=False)
        x, w = leaves.c[some], leaves.area[some]
        c = np.average(x, axis=0, weights=w)
        q = x-c
        _, axes = np.linalg.eigh((q*w[:, None]).T@q/w.sum())
        n = axes[:, 0]
        away = c-np.array([middle[0], leaves.low[1]+(middle[1]-leaves.low[1])*.55, middle[2]])
        if n@(unit(away)+np.array([0, .8, 0])) < 0:
            n = -n
        u = away-(away@n)*n
        u = unit(u) if np.linalg.norm(u) > .05 else unit(axes[:, 2])
        v = np.cross(n, u)
        st = np.stack([q@u, q@v], axis=1)
        low, high = np.percentile(st, 1.2, axis=0), np.percentile(st, 98.8, axis=0)
        size = np.maximum(high-low, .02)
        s = np.clip((st-low)/size, 0, 1)
        basis = lambda s: np.stack([np.ones(len(s)), s[:, 0], s[:, 1], s[:, 0]**2, s[:, 0]*s[:, 1], s[:, 1]**2], axis=1)
        fit = np.linalg.lstsq(basis(s)*np.sqrt(w)[:, None], (q@n)*np.sqrt(w), rcond=None)[0]
        nodes = np.stack(np.meshgrid([0, .5, 1], [0, .5, 1], indexing="ij"), axis=-1).reshape(-1, 2)
        lift = np.clip(basis(nodes)@fit, -.3*size.max(), .3*size.max())
        full = np.histogram2d(s[:, 0], s[:, 1], 14, [[0, 1], [0, 1]], weights=w)[0]
        full = np.minimum(full/max(full.max()*.35, 1e-9), 1)
        out.append(dict(ix=ix, c=c, u=u, v=v, n=n, low=low, size=size, lift=lift,
                        feature=np.append(cv2.GaussianBlur(full, (0, 0), 1.).ravel(), np.log(size[0]/size[1])*2.2)))
    return out


def splat(size, xy, z, rgb, normal):
    """Draw points into a picture, nearest on top."""
    w, h = size
    ix = np.floor(xy).astype(int)
    ok = (ix[:, 0] >= 0) & (ix[:, 0] < w) & (ix[:, 1] >= 0) & (ix[:, 1] < h)
    order = np.argsort(z[ok], kind="stable")
    at = (ix[ok, 1]*w+ix[ok, 0])[order]
    color = np.zeros((h*w, 3), np.float32)
    bump = np.zeros((h*w, 3), np.float32)
    deep = np.full(h*w, -1e9, np.float32)
    color[at], bump[at], deep[at] = rgb[ok][order], normal[ok][order], z[ok][order]
    return color.reshape(h, w, 3), bump.reshape(h, w, 3), deep.reshape(h, w)


def sample(leaves, ix, scale, density):
    """Random points on triangles, enough to cover them at `scale` pixels per metre."""
    n = np.ceil(leaves.area[ix]*scale**2*density).astype(int).clip(1, 20000)
    t = np.repeat(ix, n)
    a, b = rng.random((2, len(t)))
    over = a+b > 1
    a[over], b[over] = 1-a[over], 1-b[over]
    w = np.stack([1-a-b, a, b], axis=1)[..., None].astype(np.float32)
    p = (leaves.p[t]*w).sum(axis=1)
    uv = (leaves.uv[t]*w).sum(axis=1) % 1
    h, wide = leaves.image.shape[:2]
    rgb = leaves.image[np.minimum((uv[:, 1]*h).astype(int), h-1), np.minimum((uv[:, 0]*wide).astype(int), wide-1)]
    return p, leaves.n[t], rgb.astype(np.float32)/255


def shrink(color, bump, deep, w, h, depth):
    """Darken what lies deep, then average down to the final size."""
    full = (deep > -1e8).astype(np.float32)
    top = np.where(full > 0, deep, deep[full > 0].min() if full.any() else 0).astype(np.float32)
    near = cv2.GaussianBlur(cv2.dilate(top, np.ones((9, 9))), (0, 0), 6)
    shade = np.clip(1.06-(near-top)/depth, .5, 1)[..., None]
    a = cv2.resize(full, (w, h), interpolation=cv2.INTER_AREA)
    mix = lambda x: cv2.resize(x*full[..., None], (w, h), interpolation=cv2.INTER_AREA)/np.maximum(a, 1e-4)[..., None]
    return mix(color*shade), mix(bump), a


def cell(leaves, f):
    n = CELL*SS
    scale = n/f["size"].max()
    p, normal, rgb = sample(leaves, f["ix"], scale, 1.6)
    q = p-f["c"]
    margin = .03
    s = ((q@f["u"]-f["low"][0])/f["size"][0]*(1-2*margin)+margin)*n
    t = ((q@f["v"]-f["low"][1])/f["size"][1]*(1-2*margin)+margin)*n
    m = np.stack([normal@f["u"], normal@f["v"], normal@f["n"]], axis=1)
    m *= np.where(m[:, 2:] < 0, -1, 1)
    # Images run downward, so the picture's up is +v.
    return shrink(*splat((n, n), np.stack([s, n-t], axis=1), q@f["n"], rgb, m), CELL, CELL, f["size"].max()*.35)


def bleed(rgb, a):
    """Spread colour under the transparent parts so no edge turns dark."""
    levels = [(rgb*a[..., None], a)]
    while min(levels[-1][0].shape[:2]) > 2:
        c, w = levels[-1]
        levels.append((cv2.resize(c, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), cv2.resize(w, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)))
    c, w = levels.pop()
    whole = c/np.maximum(w, 1e-5)[..., None]
    while levels:
        c, w = levels.pop()
        whole = cv2.resize(whole, (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR)
        k = np.minimum(w*4, 1)[..., None]
        whole = c/np.maximum(w, 1e-5)[..., None]*k+whole*(1-k)
    return whole


def packed(rgba):
    """An indexed PNG. Foliage has few colours, and this is a third of the size."""
    x = rgba.reshape(-1, 4).astype(np.float32)
    solid = x[:, 3] > 2
    pick = x[solid][rng.choice(solid.sum(), 60000)]
    k = np.array([1, 1, 1, .7], np.float32)
    _, _, table = cv2.kmeans(pick*k, 240, None, (3, 14, .4), 1, cv2.KMEANS_PP_CENTERS)
    # The rest of the palette holds the colour spread under the gaps.
    _, _, under = cv2.kmeans(x[~solid][rng.choice((~solid).sum(), 20000)]*k, 16, None, (3, 10, .4), 1, cv2.KMEANS_PP_CENTERS)
    table = np.concatenate([table, under])
    index = np.empty(len(x), np.uint8)
    for i in range(0, len(x), 65536):
        q = x[i:i+65536]*k
        index[i:i+65536] = ((table**2).sum(axis=1)[None]-2*q@table.T).argmin(axis=1)
    table = np.clip(np.round(table/k), 0, 255).astype(np.uint8)
    table[240:, 3] = 0
    h, w = rgba.shape[:2]
    import zlib
    rows = np.hstack([np.zeros((h, 1), np.uint8), index.reshape(h, w)]).tobytes()

    def chunk(kind, data):
        return struct.pack(">I", len(data))+kind+data+struct.pack(">I", zlib.crc32(kind+data))
    return (b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 3, 0, 0, 0))+chunk(b"PLTE", table[:, :3].tobytes())
            + chunk(b"tRNS", table[:, 3].tobytes())+chunk(b"IDAT", zlib.compress(rows, 9))+chunk(b"IEND", b""))


def cards(leaves, fits, slots, bent):
    """Vertices of every card. Normals lean outward so the crown reads as one volume."""
    grid = [0, .5, 1] if bent else [0, 1]
    n = len(grid)
    nodes = np.array([(s, t) for s in grid for t in grid])
    pick = np.arange(9) if bent else np.array([0, 2, 6, 8])
    quads = []
    for i in range(n-1):
        for j in range(n-1):
            a, b, c, d = i*n+j, (i+1)*n+j, (i+1)*n+j+1, i*n+j+1
            quads += [(a, b, c), (a, c, d)]
    quads = np.array(quads)
    middle = (leaves.low+leaves.high)*.5
    middle[1] = leaves.low[1]+(leaves.high[1]-leaves.low[1])*.38
    span = (leaves.high-leaves.low)*.5
    p, normal, uv, tris = [], [], [], []
    grow = 1.06
    for f, slot in zip(fits, slots):
        st = (nodes-.5)*grow+.5
        q = f["low"]+st*f["size"]
        at = f["c"]+q[:, :1]*f["u"]+q[:, 1:]*f["v"]+f["lift"][pick][:, None]*f["n"]
        out = unit((at-middle)/span)
        slope = f["n"]-.7*(st[:, :1]-.5)*f["u"]*0
        tris.append(quads+sum(map(len, p)))
        p.append(at)
        normal.append(unit(unit(slope)*.55+out*.75))
        cx, cy = slot % (SIDE//CELL), slot//(SIDE//CELL)
        inside = np.clip(st, 0, 1)
        uv.append(np.stack([(cx+.03+inside[:, 0]*.94)*CELL/SIDE, (cy+.97-inside[:, 1]*.94)*CELL/SIDE], axis=1))
    p = np.concatenate(p)
    shade = .28+.72*np.clip(leaves.open(p)*1.25, 0, 1)
    return p, np.concatenate(normal), np.concatenate(uv), np.concatenate(tris), shade


def portrait(leaves, wood, images, angle, w, h, only=None):
    """A picture of the whole tree from the side, or of `only` its leaves or its wood."""
    ca, sa = np.cos(angle), np.sin(angle)
    right, n = np.array([ca, 0, sa]), np.array([-sa, 0, ca])
    points = [sample(leaves, np.arange(len(leaves.area)), h*SS/leaves.high[1]*.6, .8)]
    points[0][2][:] *= (.28+.72*np.clip(leaves.open(points[0][0])*1.25, 0, 1))[:, None]
    for name, p, nn, uv, t in wood:
        bark = Leaves.__new__(Leaves)
        bark.p, bark.n, bark.uv, bark.image = p[t], nn[t].mean(axis=1), uv[t], images[name][0]
        bark.area = np.linalg.norm(np.cross(bark.p[:, 1]-bark.p[:, 0], bark.p[:, 2]-bark.p[:, 0]), axis=1)*.5
        points.append(sample(bark, np.arange(len(t)), h*SS/leaves.high[1], 1.5))
    top = leaves.high[1]*1.01
    reach = max(np.abs(p@right).max() for p, _, _ in points)*1.01
    points = {None: points, "leaves": points[:1], "wood": points[1:]}[only]
    p, normal, rgb = (np.concatenate(x) for x in zip(*points))
    s, t = (p@right/reach*.5+.5)*w*SS, (1-p[:, 1]/top)*h*SS
    m = np.stack([normal@right, normal[:, 1], normal@n], axis=1)
    m *= np.where(m[:, 2:] < 0, -1, 1)
    return shrink(*splat((w*SS, h*SS), np.stack([s, t], axis=1), p@n, rgb, m), w, h, 2.5), right, n, reach, top


def crossed(views, rects):
    p, normal, uv, tris = [], [], [], []
    for (_, right, n, reach, top), (x, y, w, h) in zip(views, rects):
        base = sum(map(len, p))
        for s, t in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
            p.append([right*s*reach+np.array([0, t*top, 0])])
            normal.append([unit(n+right*s*.8+np.array([0, .35, 0]))])
            uv.append([[(x+(s*.5+.5)*w)/SIDE, (y+(1-t)*h)/SIDE]])
        tris.append(np.array([(0, 1, 2), (0, 2, 3)])+base)
    p, normal, uv = map(np.concatenate, (p, normal, uv))
    return p, normal, uv, np.concatenate(tris), np.ones(len(p))


class Glb:
    def __init__(self):
        self.blob, self.views, self.accessors = bytearray(), [], []
        self.images, self.textures, self.materials, self.meshes, self.nodes = [], [], [], [], []

    def view(self, data):
        self.blob += bytes(-len(self.blob) % 4)
        self.views.append({"buffer": 0, "byteOffset": len(self.blob), "byteLength": len(data)})
        self.blob += data
        return len(self.views)-1

    def array(self, x, kind, component, bounds=False):
        entry = {"bufferView": self.view(x.tobytes()), "componentType": component, "count": len(x), "type": kind}
        if bounds:
            entry |= {"min": x.min(axis=0).tolist(), "max": x.max(axis=0).tolist()}
        self.accessors.append(entry)
        return len(self.accessors)-1

    def image(self, data):
        self.images.append({"bufferView": self.view(data), "mimeType": "image/png" if data[:4] == b"\x89PNG" else "image/jpeg"})
        self.textures.append({"source": len(self.images)-1, "sampler": 0})
        return {"index": len(self.textures)-1}

    def material(self, name, color, normal, tint=(1, 1, 1), rough=.9, cut=0, **extras):
        m = {"name": name, "doubleSided": True, "normalTexture": normal, "extras": extras,
             "pbrMetallicRoughness": {"baseColorTexture": color, "baseColorFactor": [*tint, 1], "roughnessFactor": rough, "metallicFactor": 0}}
        if cut:
            m |= {"alphaMode": "MASK", "alphaCutoff": cut}
        self.materials.append(m)
        return len(self.materials)-1

    def node(self, name, parts):
        primitives = []
        for material, p, n, uv, tris, shade in parts:
            shade = (np.clip(shade, 0, 1)[:, None]*[1, 1, 1, 0]+[0, 0, 0, 1])*255
            primitives.append({"material": material, "indices": self.array(tris.ravel().astype(np.uint32), "SCALAR", 5125), "attributes": {
                "POSITION": self.array(p.astype(np.float32), "VEC3", 5126, True), "NORMAL": self.array(unit(n).astype(np.float32), "VEC3", 5126),
                "TEXCOORD_0": self.array(uv.astype(np.float32), "VEC2", 5126)}})
            index = self.array(shade.round().astype(np.uint8), "VEC4", 5121)
            self.accessors[index]["normalized"] = True
            primitives[-1]["attributes"]["COLOR_0"] = index
        self.meshes.append({"name": name, "primitives": primitives})
        self.nodes.append({"name": name, "mesh": len(self.meshes)-1})
        print(f"  {name}: {[len(x[4]) for x in parts]} triangles")

    def save(self, path):
        doc = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": list(range(len(self.nodes)))}], "nodes": self.nodes,
               "meshes": self.meshes, "materials": self.materials, "accessors": self.accessors, "bufferViews": self.views,
               "images": self.images, "textures": self.textures, "samplers": [{}], "buffers": [{"byteLength": len(self.blob)}]}
        text = json.dumps(doc, separators=(",", ":")).encode()
        text += b" "*(-len(text) % 4)
        blob = bytes(self.blob)+bytes(-len(self.blob) % 4)
        path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 28+len(text)+len(blob), len(text), b"JSON")+text+struct.pack("<I4s", len(blob), b"BIN\0")+blob)
        print(f"{path}  {path.stat().st_size/1048576:.2f} MiB")


def jpeg(rgb, side, quality):
    if max(rgb.shape[:2]) > side:
        rgb = cv2.resize(rgb, (rgb.shape[1]*side//max(rgb.shape[:2]), rgb.shape[0]*side//max(rgb.shape[:2])), interpolation=cv2.INTER_AREA)
    return cv2.imencode(".jpg", rgb[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, quality])[1].tobytes()


def build(folder, out, name, spec):
    print(name)
    nodes, images = load(folder, spec["source"], spec["nodes"].values())
    scale = spec.get("scale", 1)
    color = np.zeros((SIDE, SIDE, 3), np.float32)
    bump = np.zeros((SIDE, SIDE, 3), np.float32)
    alpha = np.zeros((SIDE, SIDE), np.float32)

    def put(x, y, picture):
        c, b, a = picture
        h, w = a.shape
        color[y:y+h, x:x+w], bump[y:y+h, x:x+w], alpha[y:y+h, x:x+w] = c, b, a
    trees = {}
    for key, node in spec["nodes"].items():
        parts = [(m, p*scale, n, uv, t) for m, p, n, uv, t in nodes[node]]
        leaves = Leaves([x for x in parts if x[0] in spec["leaves"]], images)
        wood = [x for x in parts if x[0] not in spec["leaves"]]
        share = min(1., (len(leaves.c)/2e6)**.4) if len(spec["nodes"]) > 1 else 1.
        fits = {}
        for level, bent in (("near", True), ("mid", False)):
            count = int(spec[level]*share)
            fits[level] = frames(leaves, leaves.clusters(count, spec["squash"]), count)
        trees[key] = (leaves, wood, fits)
    # The most typical clusters of every variant share one atlas.
    pool = [(leaves, f) for leaves, _, fits in trees.values() for f in fits["near"]]
    features = np.array([f["feature"] for _, f in pool], np.float32)
    _, label, centers = cv2.kmeans(features, PROTOTYPES, None, (3, 40, 1e-4), 4, cv2.KMEANS_PP_CENTERS)
    for k in range(PROTOTYPES):
        members = np.flatnonzero(label.ravel() == k)
        far = ((features[members]-centers[k])**2).sum(axis=1)
        # Among the most typical third, take the one with the most leaves.
        some = members[np.argsort(far)[:max(1, len(members)//3)]]
        best = max(some, key=lambda i: len(pool[i][1]["ix"]))
        put(k % (SIDE//CELL)*CELL, k//(SIDE//CELL)*CELL, cell(*pool[best]))
    match = lambda f: int(((centers-f["feature"])**2).sum(axis=1).argmin())
    x, y, far = 0, PROTOTYPES//(SIDE//CELL)*CELL, {}
    for key, (leaves, wood, _) in trees.items():
        h = SIDE-y
        kinds = ("leaves", "wood") if spec.get("turns") else (None,)
        far[key] = []
        for only in kinds:
            views, rects = [], []
            for angle in (0, np.pi/2):
                wide = np.abs(leaves.c@np.array([np.cos(angle), 0, np.sin(angle)])).max()*2
                w = min(int(h*wide/leaves.high[1])+4, SIDE//(2*len(trees)*len(kinds)))
                view = portrait(leaves, wood, images, angle, w, h, only)
                put(x, y, view[0])
                views.append(view)
                rects.append((x, y, w, h))
                x += w
            far[key].append(crossed(views, rects))
    glb = Glb()
    solid = bleed(color, alpha)
    # Give thin tips back the coverage they lose to averaging.
    rgba = np.dstack([solid, np.minimum(alpha*1.35, 1)])
    flat = unit(np.where(alpha[..., None] > .02, bump, [0, 0, 1])+np.array([0, 0, .35]))
    foliage = glb.material("foliage", glb.image(packed(np.clip(rgba*255+.5, 0, 255).astype(np.uint8))),
                           glb.image(jpeg(((flat*.5+.5)*255).astype(np.uint8), 1024, 88)), spec["tint"], .62, .42, soft=.95, sway=1)
    bark = {}
    for key, (leaves, wood, fits) in trees.items():
        near, mid = [], []
        for m, p, n, uv, t in wood:
            if m not in bark:
                side = spec["bark"]
                bark[m] = glb.material(m, glb.image(jpeg(images[m][0], side, 86)), glb.image(jpeg(images[m][1], side, 84)), rough=.92, sway=1)
            trunk = "trunk" in m
            goal = spec["trunk"] if trunk else spec["branch"]//(4 if "dead" in m else 1)
            for parts, limit in ((near, goal), (mid, goal//3 if trunk else goal//6)):
                if parts is mid and "dead" in m:
                    continue
                a, b, c, d = simplify(p, n, uv, t, limit)
                shade = .35+.65*np.clip(leaves.open(a)*1.2, 0, 1)
                parts.append((bark[m], a, b, c, d, shade))
        for parts, level, bent in ((near, "near", True), (mid, "mid", False)):
            glb.node(f"{key}_{level}", parts)
            glb.node(f"{key}_{level}_leaves", [(foliage, *cards(leaves, fits[level], [match(f) for f in fits[level]], bent))])
        for part, card in zip(("far_leaves", "far"), far[key]):
            glb.node(f"{key}_{part}", [(foliage, *card)])
    glb.save(out/f"{name}.glb")


def main():
    folder, out = map(Path, sys.argv[1:3])
    for name in sys.argv[3:] or SPECIES:
        build(folder, out, name, SPECIES[name])


if __name__ == "__main__":
    main()
