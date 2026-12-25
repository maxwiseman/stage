"""Turn a volume of numbers into a smooth mesh, with nothing but numpy."""
import ctypes

import numpy as np

from write_glb import unit


def nets(volume, level=0., step=1., origin=(0, 0, 0)):
    """The surface where `volume` crosses `level`, as points, normals towards lower values, and triangles.

    One point for every cell the surface passes through, in the middle of where it cuts the cell's edges.
    """
    v = np.asarray(volume, np.float32)-np.float32(level)
    inside = v > 0
    cells = tuple(n-1 for n in v.shape)
    count = np.zeros(cells, np.uint8)
    for c in range(8):
        count += inside[tuple(slice(c >> k & 1, n+(c >> k & 1)) for k, n in enumerate(cells))]
    at = np.argwhere((count > 0) & (count < 8)).astype(np.int32)
    index = np.full(cells, -1, np.int32)
    index[tuple(at.T)] = np.arange(len(at), dtype=np.int32)
    corner = np.stack([v[tuple((at+[c & 1, c >> 1 & 1, c >> 2]).T)] for c in range(8)], 1)
    total, cuts = np.zeros((len(at), 3), np.float32), np.zeros(len(at), np.float32)
    for axis in range(3):
        for c in range(8):
            if c >> axis & 1:
                continue
            a, b = corner[:, c], corner[:, c | 1 << axis]
            hit = (a > 0) != (b > 0)
            p = np.broadcast_to(np.float32([c & 1, c >> 1 & 1, c >> 2]), (hit.sum(), 3)).copy()
            p[:, axis] = a[hit]/(a[hit]-b[hit])
            total[hit] += p
            cuts[hit] += 1
    points = at+total/cuts[:, None]
    # The slope of the volume inside the cell gives a smooth normal.
    f = total/cuts[:, None]
    normal = np.empty_like(points)
    for axis in range(3):
        u, w = (f[:, k] for k in range(3) if k != axis)
        s = np.zeros(len(at), np.float32)
        for c in range(4):
            low = (c & 1) << (0 if axis else 1) | (c >> 1) << (2 if axis < 2 else 1)
            s += (corner[:, low | 1 << axis]-corner[:, low])*np.where(c & 1, u, 1-u)*np.where(c >> 1, w, 1-w)
        normal[:, axis] = -s
    tris = []
    for axis in range(3):
        a, b = (axis+1) % 3, (axis+2) % 3
        cut = np.argwhere(inside[tuple(slice(None, -1) if k == axis else slice(1, -1) for k in range(3))] !=
                          inside[tuple(slice(1, None) if k == axis else slice(1, -1) for k in range(3))])
        cut += [0 if k == axis else 1 for k in range(3)]
        out = inside[tuple(cut.T)]
        quad = []
        for da, db in ((0, 0), (-1, 0), (-1, -1), (0, -1)):
            q = cut.copy()
            q[:, a] += da
            q[:, b] += db
            quad.append(index[tuple(q.T)])
        quad = np.stack(quad, 1)
        quad[~out] = quad[~out][:, ::-1]
        tris += [quad[:, [0, 1, 2]], quad[:, [0, 2, 3]]]
    return points*step+np.asarray(origin, np.float32), unit(normal), np.concatenate(tris)


def reduce(p, n, color, tris, target, error=1.):
    """Collapse to about `target` triangles. Keeps a choice of the points, so normals and colours stay as they were."""
    import meshoptimizer
    F, U, N = ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_uint), ctypes.c_size_t
    call = meshoptimizer.simplifier.lib.meshopt_simplifyWithAttributes
    # The binding leaves out the types of this call, so sizes would pass as 32 bits.
    call.argtypes = [U, U, N, F, N, N, F, N, F, N, ctypes.POINTER(ctypes.c_ubyte), N, ctypes.c_float, ctypes.c_uint, F]
    call.restype = N
    p, ix = np.ascontiguousarray(p, np.float32), np.ascontiguousarray(tris.ravel(), np.uint32)
    if len(tris) > target:
        out = np.zeros_like(ix)
        extra = np.ascontiguousarray(np.hstack([n, color]), np.float32)
        got = meshoptimizer.simplify_with_attributes(out, ix, p, extra, np.float32([.04]*3+[.02]*3), len(ix), len(p), 12, 24, 6, None, target*3, error)
        ix = out[:got]
    used, ix = np.unique(ix, return_inverse=True)
    return p[used], n[used], color[used], ix.reshape(-1, 3).astype(np.int64)


def sample(volume, points, step, origin):
    """Trilinear."""
    q = np.clip((points-np.asarray(origin))/step, 0, np.array(volume.shape)-1.001)
    i = q.astype(np.int64)
    f = q-i
    total = np.zeros(len(points), np.float32)
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2])
        total += volume[tuple((i+o).T)]*np.prod(np.where(o, f, 1-f), axis=1)
    return total


def blur(volume, sigma):
    """Gaussian, in cells."""
    r = max(1, int(3*sigma+.5))
    k = np.exp(-.5*(np.arange(-r, r+1)/sigma)**2)
    k = (k/k.sum()).astype(np.float32)
    v = np.asarray(volume, np.float32)
    for axis in range(3):
        v = np.moveaxis(v, axis, 0)
        pad = np.pad(v, ((r, r),)+((0, 0),)*(v.ndim-1), mode="edge")
        out = np.zeros_like(v)
        for j, w in enumerate(k):
            out += w*pad[j:j+len(v)]
        v = np.moveaxis(out, 0, axis)
    return v
