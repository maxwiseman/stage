"""Take the scanned plant apart, so that each leaf can sway and droop on its own.

    plant.py SOURCES OUT

Every leaf has two parts: `stalk_3` with its origin where it leaves the ground, and `blade_3` with its origin where it
meets the stalk. Prints the table that the deck needs: which
leaf it grows from or -1, the foot of the stalk, the joint, and the tip of the blade. One unit is one metre and the plant stands on y = 0.
"""
from pathlib import Path
import sys

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"gpu"))
from scan import load
from write_glb import Glb, jpeg, unit

GROUND = .318


def pieces(p, tris):
    """Which connected piece each triangle belongs to."""
    _, weld = np.unique(np.round(p*1e5).astype(np.int64), axis=0, return_inverse=True)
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


def finer(p, n, uv, tris):
    """Split every triangle into four on a surface that bulges with its normals."""
    edges = np.sort(np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]), axis=1)
    edges, back = np.unique(edges, axis=0, return_inverse=True)
    a, b = edges.T
    mid = (p[a]+p[b])/2
    bulge = sum(np.einsum("ij,ij->i", p[k]-mid, n[k])[:, None]*n[k] for k in (a, b))/2
    m = back.ravel().reshape(3, -1)+len(p)
    x, y, z = tris.T
    tris = np.concatenate([np.stack(t, 1) for t in ((x, m[0], m[2]), (m[0], y, m[1]), (m[2], m[1], z), (m[0], m[1], m[2]))])
    return np.concatenate([p, mid+bulge*.75]), unit(np.concatenate([n, n[a]+n[b]])), np.concatenate([uv, (uv[a]+uv[b])/2]), tris


def clean(color):
    """The scan is black around the leaves and smeared along their edges. Carry the colour of the leaf outwards."""
    mask = (color.max(axis=2) > 34).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((41, 41), np.uint8))
    mask = cv2.erode(mask, np.ones((15, 15), np.uint8))
    _, near = cv2.distanceTransformWithLabels(1-mask, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ink = np.zeros((near.max()+1, 3), np.uint8)
    ink[near[mask > 0]] = color[mask > 0]
    spread = cv2.GaussianBlur(ink[near], (0, 0), 3)
    return np.where(mask[..., None] > 0, color, spread)


def main(source, out):
    _, pictures, p, n, uv, tris = next(x for x in load(source, "potted_plant_02") if x[0].endswith("leaves"))
    p = p-[0, GROUND, 0]
    glb = Glb(compact=True)
    color = clean(pictures["color"])
    leaf = glb.material("leaf", glb.image(jpeg(color, 2048, 88)), glb.image(jpeg(pictures["normal"], 1024, 86)), finish=glb.image(jpeg(pictures["finish"], 1024, 82)), rough=1, soft=.85)
    stem = glb.material("stalk", glb.image(jpeg(color, 512, 86)), rough=.55)
    label = pieces(p, tris)
    stalks, blades = [], []
    for k in np.unique(label):
        used, ix = np.unique(tris[label == k], return_inverse=True)
        part = p[used], unit(n[used]), uv[used], ix.reshape(-1, 3)
        # Stalks are cut from thin strips of the picture.
        (stalks if min(np.ptp(part[2], axis=0)) < .08 else blades).append(part)
    print(len(stalks), "stalks,", len(blades), "blades")
    centre = np.median([s[0][s[0][:, 1].argmin()] for s in stalks], axis=0)
    rows, free = [], list(range(len(blades)))
    ends = []
    for s in stalks:
        base = s[0][np.linalg.norm((s[0]-centre)*[1, 1.5, 1], axis=1).argsort()[:6]].mean(axis=0)
        tip = s[0][np.linalg.norm(s[0]-base, axis=1).argsort()[-6:]].mean(axis=0)
        ends.append((base, tip))
    pairs = sorted((np.linalg.norm(b[0]-t, axis=1).min(), i, j) for i, (_, t) in enumerate(ends) for j, b in enumerate(blades))
    match, taken = {}, set()
    for d, i, j in pairs:
        if i not in match and j not in taken:
            match[i] = (j, d)
            taken.add(j)
    # Young leaves grow out of the side of an older stalk, which comes before them in the table.
    grown = {}
    for i in match:
        base = ends[i][0]
        gaps = {k: np.linalg.norm(stalks[k][0]-base, axis=1).min() for k in match if ends[k][0][1] < base[1]-.03}
        grown[i] = min(gaps, key=gaps.get) if base[1] > .035 else None
    order = sorted(match, key=lambda i: (grown[i] is not None, -blades[match[i][0]][0][:, 1].max()))
    for name, i in enumerate(order):
        j, d = match[i]
        base, tip = ends[i]
        joint = blades[j][0][np.linalg.norm(blades[j][0]-tip, axis=1).argmin()]
        q, m, w, t = blades[j]
        tip = q[np.linalg.norm(q-joint, axis=1).argmax()]
        q, m, w, t = finer(q, m, w, t)
        a, b, c, e = finer(*stalks[i])
        high = np.clip(.45+a[:, 1]/.18, .45, 1)
        glb.node(f"stalk_{name}", [(stem, a-base, b, c, e, high)])
        glb.node(f"blade_{name}", [(leaf, q-joint, m, w, t, np.ones(len(q)))])
        parent = -1 if grown[i] is None else order.index(grown[i])
        if parent >= name:
            raise SystemExit("A leaf comes before the one it grows from")
        rows.append((parent, *base, *joint, *tip))
        if d > .01:
            print(f"  leaf {name} is {d*1000:.0f} mm off its stalk")
    glb.save(out/"plant.glb")
    for r in rows:
        print(f"        ({r[0]}, "+", ".join(f"{v:.3f}" for v in r[1:])+")")


main(*map(Path, sys.argv[1:3]))
