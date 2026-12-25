"""The mitochondrion, cut open: two membranes, the folds of the inner one, and what is in the matrix.

    mito.py OUT

It lies along x, about 10 units long. The front is cut away down to z = 0 except at the right end. The parts are `body`,
`studs` (ATP synthase on the matrix side of the inner membrane), `matrix`, and `small`, all of it with few triangles.
"""
from flesh import *
import sys
from pathlib import Path

import numpy as np

SKIN, GAP, LUMEN = .075, .13, .045
rng = np.random.default_rng(11)


def middle(x):
    return .22*np.sin(x*.42+.3)


def main(out):
    b = Block((-5.35, -2.65, -2.5), (5.35, 2.75, 2.5), .023)
    x, y, z = b.x, b.y, b.z
    up = y-middle(x)
    # How far outside the outer membrane.
    hull = np.sqrt((x-np.clip(x, -2.85, 2.85))**2+up**2+(z*1.02)**2)-2.12+.10*b.noise(2.3, 1)
    # The space between the membranes, and the folds that open into it through narrow necks.
    space = np.abs(hull+SKIN+GAP/2)-GAP/2
    inner = hull+SKIN+GAP
    at = -4.05
    folds = []
    while at < 4.3:
        folds.append(at)
        at += rng.uniform(.52, .68)+(.75 if len(folds) == 7 else 0)
    for i, f in enumerate(folds):
        side = 1 if i % 2 else -1
        bend = [rng.uniform(0, 6.28) for _ in range(3)]
        c = f+.13*np.sin(1.25*y+bend[0])+.10*np.sin(1.9*z+.7*y+bend[1])+.05*np.sin(3.7*y-1.3*z+bend[2])
        off = np.abs(x-c)
        # Most folds stop short of the far side.
        reach = rng.uniform(.75, 1.45)
        edge = np.maximum(inner+.24, -side*up-reach-.18*np.sin(2.1*z+bend[0]))
        sac = slab(off-LUMEN, edge)
        # Now and then there is a window in one.
        sac = common(sac, .24-np.hypot(up-side*.25, z+rng.uniform(.8, 1.4)), .05)
        for turn in [0, rng.uniform(.5, 1.2), rng.uniform(-1.2, -.5)]:
            way = np.cos(turn)*side, np.sin(turn)-(.05 if turn == 0 else 0)
            along = up*way[0]+z*way[1]
            across = np.hypot(off, up*way[1]-z*way[0])-.052
            sac = union(sac, np.maximum(across, np.maximum(1-along, along-2.4)), .06)
        space = union(space, common(sac, inner-.06, .02), .05)
        print(f"  fold {i} at {f:.2f}, from the {'top' if side > 0 else 'bottom'}")
    # How deep behind the cut. Some folds reach out in front of the rest.
    ends = np.array(folds)
    out_by = np.array([.0, .55, .15, .75, .0, .45, .80, -.35, .50, .05, .60, .15, .0])[:len(folds)]
    near = out_by[np.abs(x.ravel()[:, None]-ends).argmin(axis=1)].reshape(x.shape).astype(np.float32)
    cut = 3.4*smooth(x, 2.35, 4.3)+.03*np.sin(x*2.1)*np.sin(y*1.7)+near*smooth(-inner, .10, .30)*smooth(-x, -3.4, -2.2)-z
    solid = np.maximum(space-SKIN, -common(space, cut-.45, .02))
    solid = np.maximum(solid, hull)
    whole = common(solid, -cut, .035)
    p, n, t = b.mesh(whole+.008*b.noise(.085, 4)*(cut > .06))
    print(len(t), "triangles before")
    d, k, s = b.at(np.broadcast_to(hull, b.shape), p), b.at(np.broadcast_to(cut, b.shape), p), b.at(space, p)
    outside, open_ = smooth(d, -.09, -.04)[:, None], smooth(-k, -.035, -.012)[:, None]
    lumen = smooth(-s, -.035, .0)[:, None]
    red, amber, coral, pale, cream = hexes("9c1f14", "e0602a", "c8502c", "f8bd8c", "f3c79a")
    blotch = np.clip(.5+.5*b.at(b.noise(.5, 7), p), 0, 1)[:, None]
    deep = np.clip(k/1.5, 0, 1)[:, None]
    fold = amber*(1-deep)+red*deep
    fold = fold*(1-.35*smooth(k, .02, .35)[:, None])
    fold = fold*(.88+.2*blotch)
    c = fold*(1-outside)+outside*(coral*(1-.35*blotch)+hexes("e59a5c")[0]*.35*blotch)
    c = c*(1-lumen*(1-outside))+hexes("6e1a18")[0]*lumen*(1-outside)
    c = c*(1-open_)+open_*(pale*(1-smooth(d, -.10, -.06)[:, None])+cream*smooth(d, -.10, -.06)[:, None])
    c = c*(b.shade(whole, p, .5, .50, 1.08)[:, None]*(1-open_)+open_)
    glb = Glb(compact=True)
    skin = glb.material("membrane", rough=.42, coat=.35)
    gold = glb.material("stud", rough=.40, coat=.3)
    soft = glb.material("matrix", rough=.5)
    glb.node("body", [(skin, *(lambda q: (q[0], q[1], None, q[3], q[2]))(reduce(p, n, np.clip(c, 0, 1), t, 300000)))])
    # The turbines stand on the matrix side, away from the cut.
    good = (s > SKIN*.8) & (d < -SKIN-GAP-.03) & (k > .05) & (k < 2.4)
    q, w = p[good], n[good]
    pick = apart(q, .165, rng)
    studs = Heap()
    head, head_t = ball(1)
    for q, w in zip(q[pick], w[pick]):
        # Each stands up from the membrane on a stalk.
        side = unit(np.cross(w, [.3, .5, .8]))
        frame = np.stack([side, w, np.cross(side, w)], 1)
        ring = np.array([(1, 0), (0, 1), (-1, 0), (0, -1)])
        stalk = np.array([(a*.011, h, c*.011) for h in (0, .05) for a, c in ring])
        faces = np.array([f for j in range(4) for f in ((j, j+4, (j+1) % 4), ((j+1) % 4, j+4, (j+1) % 4+4))])
        studs.add(q+stalk@frame.T, stalk*[1, 0, 1]@frame.T*80, faces, hexes("c9702c")[0])
        shade = .8+.25*rng.random()
        studs.add(q+(head*[.046, .039, .046]+[0, .074, 0])@frame.T, head@frame.T, head_t, hexes("ffb52e")[0]*shade)
    print(len(pick), "studs")
    glb.node("studs", [studs.part(gold)])
    # In the matrix: granules, ribosomes and a loop of DNA.
    loose = Heap()
    size = np.array([10, 4.4, 1.9])
    q = rng.uniform(-.5, .5, (60000, 3))*size-[0, 0, 1.0]
    free = (b.at(space, q) > .20) & (b.at(np.broadcast_to(hull, b.shape), q) < -.45) & (b.at(np.broadcast_to(cut, b.shape), q) > .08)
    q = q[free]
    q = q[apart(q, .15, rng, 900)]
    loose.balls(q[:760], rng.uniform(.018, .032, 760), hexes("d8748a")[0]*rng.uniform(.8, 1.1, (760, 1)))
    loose.balls(q[760:], rng.uniform(.05, .085, len(q)-760), hexes("f2dfc0")[0]*rng.uniform(.85, 1, (len(q)-760, 1)), 2)
    gap = (folds[7]+folds[8])/2
    a = np.linspace(0, 2*np.pi, 900, endpoint=False)
    line = np.stack([gap+.02+.26*np.sin(3*a+.4)*np.cos(a)+.06*np.sin(11*a), middle(gap)-.15+1.05*np.cos(a)+.16*np.sin(5*a)+.05*np.cos(13*a), -.50+.26*np.sin(2*a+1)+.07*np.sin(9*a)], 1)
    way = unit(np.roll(line, -1, 0)-np.roll(line, 1, 0))
    u = unit(np.cross(way, [0, 0, 1.]))
    v = np.cross(way, u)
    turn = a*46
    for phase, tone in ((0, "8fd0ff"), (2.4, "5b9fe8")):
        strand = line+.036*(np.cos(turn+phase)[:, None]*u+np.sin(turn+phase)[:, None]*v)
        loose.add(*tube(strand, .017, 5, True), hexes(tone)[0])
    glb.node("matrix", [loose.part(soft)])
    q, w, e, r = reduce(p, n, np.clip(c, 0, 1), t, 26000, 4)
    print("clear space around", round(gap, 2))
    glb.node("small", [(skin, q, w, None, r, e)])
    glb.save(out/"mito.glb")


main(Path(sys.argv[1]))
