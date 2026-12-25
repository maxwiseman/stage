"""The machines of the inner membrane, from structures that were measured atom by atom.

    proteins.py SOURCES OUT

All are drawn to one scale: a unit is 4 nm. The membrane lies level around y = 0, with the matrix below it. The parts are
`one`, `three`, `four`, `stator`, `rotor` (which turns about its own y axis) and `cytochrome`, and `lipids` has gaps
where the others go. Prints where each stands and the cofactors that pass the electrons on.
"""
import gzip
from pathlib import Path
import sys

import numpy as np

from flesh import Glb, ball, blur, hexes, nets, reduce, sample, unit

rng = np.random.default_rng(5)
UNIT = 40.  # Angstrom
GRID = 1.25
OILY = {"LEU": 1, "ILE": 1, "VAL": 1, "PHE": 1, "MET": .8, "ALA": .5, "TRP": .5, "GLY": .3, "CYS": .4, "TYR": 0, "THR": -.2, "SER": -.4, "PRO": -.4,
        "HIS": -1, "GLN": -1.2, "ASN": -1.2, "GLU": -1.5, "ASP": -1.5, "LYS": -1.5, "ARG": -1.5}
# Where the four stand along the membrane, in units.
PLACES = {"one": -5.35, "three": -1.05, "four": 2.15, "synthase": 5.75}


class Structure:
    def __init__(self, path):
        lines = gzip.open(path, "rt").read().split("\n")
        first = next(i for i, l in enumerate(lines) if l.startswith("_atom_site."))
        columns = {}
        while lines[first].startswith("_atom_site."):
            columns[lines[first].split(".")[1].strip()] = len(columns)
            first += 1
        c = [columns[k] for k in ("group_PDB", "auth_asym_id", "label_comp_id", "label_atom_id", "Cartn_x", "Cartn_y", "Cartn_z", "type_symbol")]
        rows = []
        for l in lines[first:]:
            if l.startswith("#"):
                break
            t = l.split()
            if t[c[7]] != "H":
                rows.append([t[k] for k in c])
        rows = np.array(rows)
        self.solid = rows[:, 0] == "ATOM"
        self.chain, self.residue, self.atom = rows[:, 1], rows[:, 2], rows[:, 3]
        self.p = rows[:, 4:7].astype(np.float64)

    def of(self, chains):
        return self.solid & np.isin(self.chain, list(chains))

    def turn(self, rotation, origin):
        self.p = (self.p-origin)@rotation.T

    def cofactor(self, name, chain):
        return self.p[(self.residue == name) & (self.chain == chain)].mean(axis=0)


def upright(axis, along):
    """The rotation that takes `axis` to +y and `along` as near as it can to +x."""
    y = axis/np.linalg.norm(axis)
    x = along-y*(along@y)
    x /= np.linalg.norm(x)
    return np.stack([x, y, np.cross(x, y)])


def membrane(s):
    """Find the slab that holds the most oily amino acids: its normal and its middle."""
    ca = s.solid & (s.atom == "CA")
    p, oily = s.p[ca], np.array([OILY.get(r, 0) for r in s.residue[ca]])
    centre = p.mean(axis=0)
    k = np.arange(1500)+.5
    up = 1-k/1500
    turn = k*2.399963
    ways = np.stack([np.sqrt(1-up*up)*np.cos(turn), up, np.sqrt(1-up*up)*np.sin(turn)], 1)
    best = (-1e9,)
    for spread in (0, .06, .02):
        if spread:
            ways = unit(best[1]+rng.normal(0, spread, (300, 3)))
        for w in ways:
            h = (p-centre)@w
            total = np.bincount(np.clip(((h+200)/2).astype(int), 0, 199), oily, 200)
            slab = np.convolve(total, np.ones(14), "valid")
            j = slab.argmax()
            if slab[j] > best[0]:
                best = slab[j], w, (j+7)*2-200
    return best[1], centre+best[1]*best[2]


def shape(s, groups, target):
    """A smooth skin around the atoms. `groups` gives each set of chains its colour."""
    use = s.of([c for chains, _ in groups for c in chains])
    low = s.p[use].min(axis=0)-9
    size = np.ceil((s.p[use].max(axis=0)+9-low)/GRID).astype(int)
    total = np.zeros(size, np.float32)
    tint = np.zeros((*size, 3), np.float32)
    reach = 4
    k = np.stack(np.meshgrid(*[np.arange(-reach, reach+1)]*3, indexing="ij"), -1).reshape(-1, 3)
    for chains, color in groups:
        for chain in chains:
            p = (s.p[s.of([chain])]-low)/GRID
            cell = np.round(p).astype(int)
            d = np.zeros(np.prod(size), np.float32)
            for i in range(0, len(p), 20000):
                q = cell[i:i+20000, None]+k
                w = np.exp(-((q-p[i:i+20000, None])**2).sum(-1)*GRID**2/(2*1.75**2))
                d += np.bincount(np.ravel_multi_index(q.reshape(-1, 3).T, size), w.ravel(), len(d)).astype(np.float32)
            d = d.reshape(size)
            total += d
            tint += d[..., None]*np.array(color, np.float32)
    p, n, t = nets(total, .62, GRID, low)
    c = np.stack([sample(tint[..., j], p, GRID, low) for j in range(3)], 1)/sample(total, p, GRID, low)[:, None]
    # Strong colours, because light that comes through flesh washes them out.
    grey = c.mean(axis=1, keepdims=True)
    c = np.clip(grey+(c-grey)*1.25, 0, 1)*.84
    # Clefts are dark, and what stands out is pale.
    deep = blur(np.minimum(total, 1.2), 3.6)
    shade = np.clip(1.42-1.05*sample(deep, p, GRID, low), .28, 1.15)
    p, n, c, t = reduce(p, n, np.clip(c*shade[:, None], 0, 1), t, target)
    return p/UNIT, n, None, t, c


def spread(chains, colors):
    """A different shade for each chain."""
    return [(c, colors[i % len(colors)]) for i, c in enumerate(chains)]


def lipids(solid):
    """Two sheets of fat molecules, heads out and tails in. `solid` holds the points that proteins fill."""
    step = .8/4
    taken = {}
    near = solid[np.abs(solid[:, 1]) < .62]
    for q in np.unique(np.floor(near/.16).astype(int), axis=0):
        taken[tuple(q)] = True
    # A machine has no lipids in its clefts either.
    cells = np.floor(near/.16).astype(int)
    for i in np.unique(cells[:, 0]):
        z = cells[cells[:, 0] == i, 2]
        for h in range(-5, 5):
            for j in range(z.min(), z.max()+1):
                taken[i, h, j] = True
    # Nothing stands in front of a protein.
    front = np.full(200, -99.)
    np.maximum.at(front, ((near[:, 0]+14)/.16).astype(int), near[:, 2])
    head, head_t = ball(2)
    small, small_t = ball(1)
    ps, ns, ts, cs, base = [], [], [], [], 0

    def add(p, n, t, c):
        nonlocal base
        ps.append(p)
        ns.append(n)
        ts.append(t+base)
        cs.append(np.broadcast_to(c, (len(p), 3))*np.ones((len(p), 1)))
        base += len(p)
    count = 0
    for side in (1, -1):
        for i in range(int(27/step)):
            for j in range(int(4.6/(step*.87))):
                x = -13.5+(i+.5*(j % 2)+rng.uniform(-.22, .22))*step
                z = 1.05-j*step*.87+rng.uniform(-.2, .2)*step
                # Only the front of the lower sheet can be seen.
                if side < 0 and z < -.5 or z > front[int((x+14)/.16)]-.25 > -9:
                    continue
                y = side*(.50+rng.normal(0, .018)+.035*np.sin(x*1.9+z)+.03*np.sin(z*2.7-x*.8))
                if any((int(np.floor((x+a)/.16)), int(np.floor(h/.16)), int(np.floor((z+b)/.16))) in taken
                       for a in (-.05, .05) for b in (-.05, .05) for h in (y, side*.30, side*.12)):
                    continue
                count += 1
                lean = rng.normal(0, .12, 2)
                at = np.array([x, y, z])
                tone = rng.uniform(.82, 1.08)
                far = z < .5
                body, faces = (small, small_t) if far else (head, head_t)
                squash = np.array([1, .86, 1])*rng.uniform(.088, .098)
                add(at+body*squash, unit(body/squash), faces, np.array([.80, .33, .22])*tone)
                # The choline on top is a little paler.
                bump = at+np.array([lean[0]*.35, side*.075, lean[1]*.35])
                add(bump+small*.058, small, small_t, np.array([.92, .55, .38])*tone)
                if z < -.5 or z < -.2 and side < 0:
                    continue
                for foot in (-1, 1):
                    turn = rng.uniform(0, np.pi)
                    start = at+np.array([np.cos(turn), 0, np.sin(turn)])*foot*.036-[0, side*.05, 0]
                    line = start+np.array([0, -side, 0])*np.linspace(0, .43, 6)[:, None]
                    line[:, [0, 2]] += np.cumsum(rng.normal(0, .016, (6, 2)), axis=0)+np.linspace(0, 1, 6)[:, None]*lean*.25
                    ring = np.linspace(0, 2*np.pi, 4, endpoint=False)
                    n = np.stack([np.cos(ring), 0*ring, np.sin(ring)], 1)
                    p = line[:, None]+n*(.027-.006*np.linspace(0, 1, 6))[:, None, None]
                    k = np.arange(24).reshape(6, 4)
                    a, b = k[:-1], k[1:]
                    a2, b2 = np.roll(a, -1, 1), np.roll(b, -1, 1)
                    t = np.concatenate([np.stack([a, b, b2], -1).reshape(-1, 3), np.stack([a, b2, a2], -1).reshape(-1, 3)])
                    fade = np.linspace(1, .55, 6)[:, None, None]
                    add(p.reshape(-1, 3), np.tile(n, (6, 1)), t if side < 0 else t[:, ::-1], (np.broadcast_to(np.array([.93, .74, .48])*tone*fade, (6, 4, 3))).reshape(-1, 3))
    print(count, "lipids")
    p, n, t, c = map(np.concatenate, (ps, ns, ts, cs))
    return p, n, None, t, c


def main(source, out):
    folder = source/"proteins"
    glb = Glb(compact=True)
    skin = glb.material("protein", rough=.52)
    solid = []

    def place(name, x, *part):
        glb.node(name, [(skin, *part)])
        solid.append(part[0]+[x, 0, 0])

    def tell(name, x, points):
        print(f"{name} at x {x}:", ", ".join(f"{k} ({q[0]/UNIT+x:.2f}, {q[1]/UNIT:.2f}, {q[2]/UNIT:.2f})" for k, q in points.items()))
    # Complex I. Its long arm lies in the membrane, and the other reaches down into the matrix.
    s = Structure(folder/"7ar7.cif.gz")
    axis, middle = membrane(s)
    head = s.p[s.of("F")].mean(axis=0)
    if (head-middle)@axis > 0:
        axis = -axis
    s.turn(upright(axis, s.p[s.of("L")].mean(axis=0)-head), middle)
    angle = np.radians(24)
    s.turn(np.array([[np.cos(angle), 0, np.sin(angle)], [0, 1, 0], [-np.sin(angle), 0, np.cos(angle)]]), np.array([(s.p[:, 0].min()+s.p[:, 0].max())/2, 0, 0]))
    s.p -= [(s.p[:, 0].min()+s.p[:, 0].max())/2, 0, (s.p[:, 2].min()+s.p[:, 2].max())/2]
    core, hues = "ABCDEFGHIJKLMN", hexes("7a5cb8", "8f6cc9", "6a4da6", "9a7fd0", "6f63bd")
    others = [c for c in np.unique(s.chain[s.solid]) if c not in core]
    place("one", PLACES["one"], *shape(s, spread(core, hues)+spread(others, hexes("8c86c2", "7d74b4", "9d95cc")), 120000))
    tell("one", PLACES["one"], {"FMN": s.cofactor("FMN", "F"), "E": s.cofactor("FES", "E"), "G": s.cofactor("SF4", "G"), "I": s.cofactor("SF4", "I"), "B": s.cofactor("SF4", "B")})
    # Complex III, a pair.
    s = Structure(folder/"7jrg.cif.gz")
    axis, middle = membrane(s)
    if (s.p[s.of("ABMN")].mean(axis=0)-middle)@axis > 0:
        axis = -axis
    s.turn(upright(axis, s.p[s.of("ABCDEFGHJK")].mean(axis=0)-s.p[s.of("MNOPQRSTVW")].mean(axis=0)), middle)
    s.p -= [s.p[s.solid][:, 0].mean(), 0, s.p[s.solid][:, 2].mean()]
    hues = hexes("a0508c", "b56a9c", "8c4480", "c07fae", "a85f95")
    place("three", PLACES["three"], *shape(s, spread("ABCDEFGHJK", hues)+spread("MNOPQRSTVW", hues[2:]+hues[:2]), 80000))
    tell("three", PLACES["three"], {"b": s.cofactor("HEM", "C"), "c1": s.cofactor("HEC", "D"), "b'": s.cofactor("HEM", "O"), "c1'": s.cofactor("HEC", "P")})
    # Complex IV.
    s = Structure(folder/"7jro.cif.gz")
    axis, middle = membrane(s)
    if (s.cofactor("CUA", "b")-middle)@axis < 0:
        axis = -axis
    s.turn(upright(axis, s.p[s.of("c")].mean(axis=0)-s.p[s.of("b")].mean(axis=0)), middle)
    s.p -= [s.p[s.solid][:, 0].mean(), 0, s.p[s.solid][:, 2].mean()]
    place("four", PLACES["four"], *shape(s, spread("abcdefghij", hexes("3f79b8", "5b93cc", "346aa6", "78a8d6", "4b86b4")), 50000))
    tell("four", PLACES["four"], {"CuA": s.cofactor("CUA", "b"), "a": s.cofactor("HEA", "a"), "CuB": s.cofactor("CU", "a")})
    # ATP synthase. The ring turns about the line through its middle.
    s = Structure(folder/"6zpo.cif.gz")
    ring = "KLMNOPQR"
    centres = np.array([s.p[s.of(c)].mean(axis=0) for c in ring])
    middle = centres.mean(axis=0)
    axis = np.linalg.svd(centres-middle)[2][2]
    if (s.p[s.of("ABCDEF")].mean(axis=0)-middle)@axis > 0:
        axis = -axis
    s.turn(upright(axis, s.p[s.of("a")].mean(axis=0)-middle), middle)
    # Its heads end level with the membrane it stands in.
    ca = s.of(ring) & (s.atom == "CA")
    oily = np.array([OILY.get(r, 0) for r in s.residue[ca]])
    h = s.p[ca][:, 1]
    slab = np.array([oily[np.abs(h-c) < 14].sum() for c in range(-30, 31)])
    s.p[:, 1] -= slab.argmax()-30
    gold = spread("ABC", hexes("e58a34", "ea9a4a", "dc7c28"))+spread("DEF", hexes("c0462a", "cc563a", "b43c20"))
    side = spread("Sbdhaefgjk8", hexes("dcb478", "cfa260", "e2c28e", "c89654"))
    place("stator", PLACES["synthase"], *shape(s, gold+side, 120000))
    place("rotor", PLACES["synthase"], *shape(s, spread(ring, hexes("c8321f", "da5236"))+spread("GHI", hexes("a83426", "e08060", "c96a50")), 60000))
    tell("synthase", PLACES["synthase"], {"a": s.p[s.of("a")].mean(axis=0), "ADP": s.cofactor("ADP", "D"), "low": s.p[s.of("ABCDEF")].min(axis=0), "high": s.p[s.of("ABCDEF")].max(axis=0)})
    # The same again with few triangles, for a membrane far behind.
    parts = [shape(s, gold+side+spread(ring, hexes("c8321f"))+spread("GHI", hexes("c8321f")), 2600)]
    def rise(x):
        return .8*np.sin(x*.33)+.35*np.sin(x*.71+1)

    def grid(a, b, make):
        a, b = np.meshgrid(a, b)
        points = np.stack(make(a.ravel(), b.ravel()), 1)
        k = np.arange(a.size).reshape(a.shape)
        q, r, u, v = (w.ravel() for w in (k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]))
        return points, np.concatenate([np.stack([q, r, u], 1), np.stack([q, u, v], 1)])

    along = np.linspace(-22, 22, 260)
    top, faces = grid(along, np.linspace(3, -3, 41), lambda x, z: [x, rise(x)+.55+rng.normal(0, .025, x.size), z])
    edge, sides = grid(along, np.linspace(-.55, .55, 7), lambda x, y: [x, rise(x)+y, np.full(x.size, 3.)])
    stripes = np.where((np.abs(edge[:, 1]-rise(edge[:, 0])) > .42)[:, None], [.80, .34, .24], [.70, .54, .34])
    sheet = [(skin, top, np.tile([0, 1., 0], (len(top), 1)), None, faces, np.tile([.80, .40, .28], (len(top), 1))),
             (skin, edge, np.tile([0, 0, 1.], (len(edge), 1)), None, sides, stripes)]
    for x in (-20, -15.4, -10.5, -6.2, -2.4, 1.6, 5.4, 9.8, 14.6, 19):
        p, *rest = parts[0]
        turn = rng.uniform(0, 6.28)
        m = np.array([[np.cos(turn), 0, np.sin(turn)], [0, 1, 0], [-np.sin(turn), 0, np.cos(turn)]])
        sheet.append((skin, p@m.T+[x, rise(x), rng.uniform(.6, 2.2)], rest[0]@m.T, *rest[1:]))
    glb.node("far", sheet)
    s = Structure(folder/"1ccr.cif.gz")
    s.p -= s.p[s.solid].mean(axis=0)
    glb.node("cytochrome", [(skin, *shape(s, [("A", hexes("d04a3a")[0])], 5000))])
    fat = glb.material("lipid", rough=.38, coat=.5)
    glb.node("lipids", [(fat, *lipids(np.concatenate(solid)))])
    glb.save(out/"membrane.glb")
    cycle(folder, out)


def cycle(folder, out):
    """The enzymes of the Krebs cycle as `e0` to `e7`, and `gate`, all to one scale. They face +z with their broad side."""
    glb = Glb(compact=True)
    skin = glb.material("protein", rough=.50)
    hues = ["3f9f90 5cb8a8", "d39a3a e0b05c", "5d84cc 7ba0dc", "c85a4c d87869", "c9a184 dbb79c", "7a62bc 957fd0 6650a6 a896da", "56a05c 74b878", "d07c38 de9858", "b84a6a cc6c86"]
    for i, name in enumerate(["1cts", "7acn", "6kdf", "2jgd", "1cqi", "1zoy", "1fuo", "1mld", "1ni4"]):
        s = Structure(folder/f"{name}.cif.gz")
        p = s.p[s.solid]
        axes = np.linalg.svd(p-p.mean(axis=0), full_matrices=False)[2]
        axes[2] = np.cross(axes[0], axes[1])
        s.turn(axes, p.mean(axis=0))
        p, n, uv, t, c = shape(s, spread(list(np.unique(s.chain[s.solid])), hexes(*hues[i].split())), 15000)
        glb.node(f"e{i}" if i < 8 else "gate", [(skin, p*UNIT/72, n, uv, t, c)])
    glb.save(out/"cycle.glb")


main(*map(Path, sys.argv[1:3]))
