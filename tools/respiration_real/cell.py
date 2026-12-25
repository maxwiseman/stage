"""A leaf cell with its top cut off, among its neighbours, and what is in it.

    cell.py OUT

The cell is about 11 by 7.5 units around the origin, and its fluid stands at y = 0.45. The parts are `walls` and `gel` for
all the cells, `whole` and `open` chloroplasts, `nucleus`, `sheets` (the endoplasmic reticulum around it), `stack` (a Golgi
body) and `vacuole`, a closed shape for glass.
"""
from flesh import *
import sys
from pathlib import Path

import numpy as np

rng = np.random.default_rng(21)
# The cells, in rows. The first is the one we are in.
ROWS = [(0, 0), (-11.0, .3), (11.1, -.2), (-5.4, -7.4), (5.7, -7.6), (-16.4, -7.2), (16.7, -7.5), (.2, -14.9), (-11.3, -14.8), (11.4, -15.0),
        (-5.8, 7.6), (5.3, 7.5), (-16.8, 7.4), (16.5, 7.7), (-22, .2), (22, 0), (-22.5, -14.7), (22.6, -14.9), (-5.5, -22.3), (5.6, -22.4), (-16.6, -22.2), (16.8, -22.5)]
HALF = .20
# What stands in the fluid of the first cell: x, z, reach.
STAND = [(.75, 2.35, .85), (-1.75, 2.45, .85), (-4.15, 1.15, .8), (4.35, .1, .85), (3.65, -2.15, .85), (1.3, -2.7, .85), (-1.35, -2.75, .85), (2.75, 1.55, .5), (-3.1, 2.4, .45)]
VACUOLE = np.array([.40, .98, -.50]), np.array([2.35, 1.0, 1.42])


def borders(x, z):
    """How far it is to the nearest wall's middle, with rounded corners, and to the next nearest."""
    c = np.array(ROWS)*[1, 1.0]
    x, z = np.broadcast_arrays(x, z)
    q = np.stack([x.ravel()+.35*np.sin(z.ravel()*.55+1), z.ravel()+.30*np.sin(x.ravel()*.5)], 1)
    d = np.stack([((q-p)**2).sum(1) for p in c], 1)
    own = d.argmin(1)
    near = np.full(len(q), 99.)
    soft = np.full(len(q), 99.)
    second = np.full(len(q), 99.)
    for i, p in enumerate(c):
        apart_by = np.hypot(*(c[own]-p).T)
        e = np.where(own == i, 99., (d[:, i]-d[np.arange(len(q)), own])/(2*np.maximum(apart_by, 1e-6)))
        second = np.minimum(second, np.maximum(near, e))
        near = np.minimum(near, e)
        soft = union(soft, e, 1.5)
    return (v.reshape(x.shape).astype(np.float32) for v in (soft, near, second, own))


def level(z):
    """Where the cut goes: higher at the back, so that the front wall hides nothing."""
    return 1.18-.055*np.clip(z, -8, 8)


def walls(glb):
    b = Block((-17.5, -1.1, -16.5), (17.5, 1.9, 9.6), .055)
    soft, near, second, _ = borders(b.x, b.z)
    lumps = b.noise(1.6, 3, 8)
    d = soft-HALF-.05*lumps
    # Air lies between the cells where three of them meet.
    air = np.hypot(np.maximum(near, 0), second)-.34
    d = np.maximum(d, -np.maximum(air, -.8-b.y))
    top = b.y-level(b.z)-.05*lumps
    d = common(d, top, .10)
    d = np.maximum(d, -.95-b.y)
    p, n, t = b.mesh(d)
    e = b.at(np.broadcast_to(soft, b.shape), p)
    flat = smooth(-b.at(np.broadcast_to(top, b.shape), p), .10, .03)
    # Layers of cellulose show on the cut.
    rings = .5+.5*np.cos(e/HALF*np.pi*3)
    side, cut, line = hexes("5f8a34", "dcdc9c", "7d9a48")
    c = side*(1-flat[:, None])+flat[:, None]*(cut*(1-.6*rings[:, None])+line*.6*rings[:, None])
    c = c*(.45+.55*smooth(p[:, 1], -.6, .9))[:, None]*(.93+.07*b.at(lumps, p))[:, None]
    p, n, c, t = reduce(p, n, np.clip(c, 0, 1), t, 230000)
    glb.node("walls", [(glb.material("wall", rough=.45, coat=.3), p, n, None, t, c)])


def web(x, z, gap, seed):
    """A net of ridges, 1 on its threads."""
    r = np.random.default_rng(seed)
    low, high = np.array([x.min(), z.min()])-gap, np.array([x.max(), z.max()])+gap
    k = np.stack(np.meshgrid(*[np.arange(l, h, gap) for l, h in zip(low, high)]), -1).reshape(-1, 2)
    k += r.uniform(-.42, .42, k.shape)*gap
    best = np.full((2, x.size), 9e9)
    q = np.stack([x.ravel(), z.ravel()], 1)
    order = np.argsort(q[:, 0], kind="stable")
    for i in range(0, len(q), 20000):
        at = order[i:i+20000]
        reach = k[(k[:, 0] > q[at, 0].min()-2.5*gap) & (k[:, 0] < q[at, 0].max()+2.5*gap)]
        best[:, at] = np.sort(np.partition(((q[at, None]-reach)**2).sum(-1), 1, axis=1)[:, :2], axis=1).T
    e = np.sqrt(best[1])-np.sqrt(best[0])
    return np.exp(-(e/(.16*gap))**2).reshape(x.shape)


def sea(glb):
    """The fluid that the organelles lie in, with a fine net of membrane under its skin."""
    parts = []
    skin = glb.material("gel", rough=.30, coat=.6)
    for step, (x0, x1, z0, z1), first in ((.030, (-7.0, 7.0, -6.2, 6.4), True), (.075, (-17.4, 17.4, -16.4, 9.5), False)):
        xs, zs = np.arange(x0, x1, step), np.arange(z0, z1, step)
        x, z = np.meshgrid(xs, zs, indexing="ij")
        soft, near, second, own = borders(x, z)
        h = .40+.26*np.exp(-np.maximum(soft-HALF, 0)/.26)
        for k in range(5):
            a, f = rng.uniform(0, 6.28), rng.uniform(.6, 2.2)
            h = h+.022*np.sin(f*(x*np.cos(a)+z*np.sin(a))+a*3)
        tone = np.ones(x.shape)
        if first:
            for (cx, cz, r) in STAND:
                h = h+.10*np.exp(-((np.hypot(x-cx, z-cz)/r)**4))
            bowl = np.sqrt(((x-VACUOLE[0][0])/2.5)**2+((z-VACUOLE[0][2])/1.55)**2)
            h = h-.45*smooth(1.06-bowl, 0, .5)+.12*np.exp(-((bowl-1.08)/.10)**2)
            net = web(x+.08*np.sin(z*5), z+.08*np.sin(x*5), .30, 2)
            fine = web(x, z, .085, 5)
            h = h+.045*net+.010*fine
            tone = .88+.30*net+.06*fine
        else:
            net = web(x+.08*np.sin(z*5), z+.08*np.sin(x*5), .42, 2)
            h = h+.045*net
            tone = .88+.26*net
        gx, gz = np.gradient(h, step)
        n = unit(np.stack([-gx, np.ones_like(h), -gz], -1)).reshape(-1, 3)
        green, pale = hexes("64802f", "c3c67c")
        c = green+(pale-green)*np.clip(tone-.85, 0, .45)[..., None]*2.0
        c = c*(1-.45*np.exp(-np.maximum(soft-HALF, 0)/.30))[..., None]*(.86 if first else .72)
        # It runs on inside the walls, where its edge cannot be seen.
        use = ((own == 0) == first) | (soft < HALF*.7)
        k = np.arange(x.size).reshape(x.shape)
        q = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], -1)[use[:-1, :-1] & use[1:, 1:]]
        t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        p, n, c, t = reduce(np.stack([x, h, z], -1).reshape(-1, 3), n, np.clip(c, 0, 1).reshape(-1, 3), t, 210000 if first else 150000)
        parts.append((skin, p, n, None, t, c))
    glb.node("gel", parts)


def chloroplast(glb, open_):
    b = Block((-1.12, -.50, -.80), (1.12, .52, .80), .0098 if open_ else .02)
    x, y, z = b.x, b.y, b.z
    size = np.array([1.0, .40, .68])
    bent = y+.10*x*x-.03
    r = np.sqrt((x/size[0])**2+(bent/size[1])**2+(z/size[2])**2)
    hull = (r-1)*.40/np.maximum(.55+.45*np.minimum(r, 1), .5)+.02*b.noise(.5, 31, 10)
    # Stacks of discs stand all through it.
    spots = np.array([(u, v) for u in np.arange(-.9, .95, .235) for v in np.arange(-.6, .65, .225)])
    spots = spots+[[.11*(int(round((v+.6)/.225)) % 2), 0] for _, v in spots]+rng.uniform(-.03, .03, spots.shape)
    spots = spots[(spots[:, 0]/.86)**2+(spots[:, 1]/.56)**2 < 1]
    wide = rng.uniform(.076, .102, len(spots))
    if not open_:
        d = hull+.0025*b.noise(.10, 9)
        p, n, t = b.mesh(d)
        dots = np.zeros(len(p))
        for (u, v), w in zip(spots, wide):
            dots = np.maximum(dots, smooth(np.hypot(p[:, 0]-u, p[:, 2]-v), w*1.15, w*.55))
        light, dark = hexes("6aa52c", "1c4d0e")
        c = light+(dark-light)*(dots*.85)[:, None]
        c = c*(.80+.25*smooth(p[:, 1], -.3, .3))[:, None]
        p, n, c, t = reduce(p, n, np.clip(c, 0, 1), t, 9000)
        glb.node("whole", [(glb.material("leaf green", rough=.32, coat=.7), p, n, None, t, c)])
        return
    # The lid is off, up to a rim that wanders.
    lid = bent-.10-.03*np.sin(5*np.arctan2(z, x)+1)-.02*np.sin(9*np.arctan2(z, x))
    shell = np.maximum(np.abs(hull+.030)-.030, -1)
    groove = np.abs(hull+.030)-.006
    shell = common(shell, lid, .02)
    shell = np.maximum(shell, -np.maximum(groove, -.03-lid))
    floor = np.maximum(hull+.02, bent+.14+.012*np.sin(7*x)*np.sin(8*z))
    d = np.minimum(shell, floor)
    kind = np.where(shell < floor, 0, 1).astype(np.float32)
    grana = np.full(b.shape, 9., np.float32)
    beat = .034
    for (u, v), w in zip(spots, wide):
        i = slice(*np.searchsorted(x.ravel(), [u-w-.04, u+w+.04]))
        j = slice(*np.searchsorted(z.ravel(), [v-w-.04, v+w+.04]))
        dx, dz = x[i]-u, z[:, :, j]-v
        a, bb = rng.uniform(-.12, .12, 2)
        h = y+a*dx+bb*dz+.10*u*u
        top = rng.uniform(.02, .16)
        side = np.hypot(dx, dz)-w-.008*np.sin(np.floor(h/beat)*2.4+u*9)
        disc = slab(side+.006, np.abs(h-(np.floor(h/beat)+.5)*beat)-.0095)-.004
        disc = np.maximum(disc, np.maximum(h-top, -.17-h))
        core = np.maximum(side+.03, np.maximum(h-top+.012, -.17-h))
        grana[i, :, j] = np.minimum(grana[i, :, j], np.minimum(disc, core))
    # Single sheets run from stack to stack.
    wave = .02*np.sin(6*x+2)+.02*np.sin(7*z)
    sheets = np.full(b.shape, 9., np.float32)
    holes = b.noise(.16, 17, 12)
    for k, h in enumerate((-.10, -.045, .01)):
        sheets = np.minimum(sheets, np.maximum(np.abs(y+.10*x*x-h-wave)-.006, .15+.5*(holes if k % 2 else -holes))*1.)
    grana = np.minimum(grana, sheets)
    grana = np.maximum(grana, hull+.075)
    # Two grains of starch.
    for at, s in (((-.30, .00, .20), (.17, .10, .12)), ((.42, -.01, -.16), (.15, .09, .11))):
        q = np.sqrt(((x-at[0])/s[0])**2+((y-at[1]+.02)/s[1])**2+((z-at[2])/s[2])**2)
        grain = (q-1)*min(s)
        grana = np.maximum(grana, -(grain-.02))
        kind = np.where(grain < np.minimum(d, grana), 3, kind)
        d = np.minimum(d, grain)
    kind = np.where(grana < d, 2, kind)
    d = np.minimum(d, grana)
    p, n, t = b.mesh(d)
    # The kind of the nearest cell, a little inside.
    cell = np.clip(np.round((p-n*b.step*.8-b.low)/b.step).astype(int), 0, np.array(b.shape)-1)
    kind = kind[tuple(cell.T)].astype(int)
    c = np.stack(hexes("6fa632", "8fae3e", "1f6412", "efe9d2"))[kind]
    edge = np.abs(b.at(np.broadcast_to(lid, b.shape), p)) < .02
    c = np.where((edge & (kind == 0))[:, None], hexes("cfe39a")[0], c)
    c = np.where((kind == 2)[:, None], c*(.75+.6*smooth(p[:, 1], -.12, .12))[:, None], c)
    c = c*np.where(kind == 3, 1, b.shade(d, p, .12, .55, 1.08))[:, None]
    print(len(t), "triangles before")
    p, n, c, t = reduce(p, n, np.clip(c, 0, 1), t, 170000, .5)
    glb.node("open", [(glb.material("green flesh", rough=.36, coat=.5), p, n, None, t, c)])


def nucleus(glb):
    b = Block((-1.25, -1.25, -1.25), (1.25, 1.25, 1.25), .0165)
    x, y, z = b.x, b.y, b.z
    r = np.sqrt(x*x+y*y+z*z)
    hull = r-1.08+.03*b.noise(.9, 41, 10)
    # Pores all over.
    k = np.arange(620)+.5
    up, turn = 1-2*k/620, k*2.399963
    way = np.stack([np.sqrt(1-up*up)*np.cos(turn), up, np.sqrt(1-up*up)*np.sin(turn)], 1)*1.07
    pit = np.full(b.shape, 9., np.float32)
    for q in way:
        s = [slice(*np.searchsorted(v.ravel(), [c-.08, c+.08])) for v, c in zip((x, y, z), q)]
        pit[tuple(s)] = np.minimum(pit[tuple(s)], np.sqrt((x[s[0]]-q[0])**2+(y[:, s[1]]-q[1])**2+(z[:, :, s[2]]-q[2])**2)-.026)
    # Two membranes with a gap between them.
    skin = np.maximum(np.abs(hull+.035)-.035, .009-np.abs(hull+.035))
    skin = common(skin, -pit, .025)
    # A wedge is open towards the front and above.
    away = np.minimum(y-.02+.03*np.sin(5*x), z+.30+.05*np.sin(4*x+1))
    skin = common(skin, away, .02)
    thread = np.abs(b.noise(.20, 43, 18))-.16-.25*smooth(np.broadcast_to(r, b.shape), .5, .95)
    thread = np.maximum(np.maximum(thread*.09, hull+.10), away+.10)
    ball_ = np.sqrt((x+.10)**2+(y-.02)**2+(z-.10)**2)-.36+.025*b.noise(.12, 44)
    thread = np.maximum(thread, -(ball_-.05))
    d = np.minimum(np.minimum(skin, thread), ball_)
    kind = np.where(ball_ <= d, 2, np.where(thread <= d, 1, 0))
    p, n, t = b.mesh(d)
    cell = np.clip(np.round((p-n*b.step*.8-b.low)/b.step).astype(int), 0, np.array(b.shape)-1)
    kind = kind[tuple(cell.T)]
    c = np.stack(hexes("7d72c4", "a45fb0", "d0527e"))[kind]
    cut = np.abs(b.at(np.broadcast_to(away, b.shape), p)) < .03
    c = np.where((cut & (kind == 0))[:, None], hexes("d9d2f2")[0], c)
    c = c*b.shade(d, p, .22, .45, 1.1)[:, None]
    p, n, c, t = reduce(p, n, np.clip(c, 0, 1), t, 80000, .6)
    glb.node("nucleus", [(glb.material("nucleus", rough=.36, coat=.5), p, n, None, t, c)])


def sheets(glb):
    """Sheets of membrane that wrap around the nucleus on two sides, studded with ribosomes."""
    b = Block((-2.2, -.65, -2.2), (2.2, .75, 2.2), .02)
    x, y, z = b.x, b.y, b.z
    r = np.hypot(x, z)
    turn = np.arctan2(z, x)
    wave = r+.05*np.sin(5*turn+3*y)+.035*np.sin(11*turn+2)+.05*b.noise(.6, 51, 8)
    d = np.full(b.shape, 9., np.float32)
    heap = Heap()
    for i, q in enumerate((1.32, 1.47, 1.62, 1.78, 1.95)):
        # Each reaches around by a different amount, on the side away from the wall.
        a = np.abs(np.angle(np.exp(1j*(turn-.55)))) - (1.25-.10*i+.10*np.sin(6*y+i))
        top = y-.42+.09*i-.06*np.sin(7*turn+i)
        one = slab(np.abs(wave-q)-.018, np.maximum(a*q, top))-.016
        d = np.minimum(d, np.maximum(one, -(np.hypot(np.sin(turn*7+i*2)*.5, y-.05)-.09)))
    p, n, t = b.mesh(d)
    base, edge = hexes("dd8a62", "f6c3a0")
    c = base+(edge-base)*smooth(p[:, 1], .0, .45)[:, None]
    c = c*b.shade(d, p, .2, .5, 1.08)[:, None]
    dots = apart(p[np.abs(n[:, 1]) < .7], .062, rng)
    q = p[np.abs(n[:, 1]) < .7][dots]
    q = q[q[:, 1] > -.2]
    dot, dot_t = ball(0)
    for a in q:
        heap.add(a+dot*.017, dot, dot_t, hexes("a34a3c")[0])
    print(len(q), "ribosomes")
    p, n, c, t = reduce(p, n, np.clip(c, 0, 1), t, 60000)
    glb.node("sheets", [(glb.material("sheet", rough=.40, coat=.4), p, n, None, t, c), heap.part(glb.material("dot", rough=.6))])


def stack(glb):
    """A pile of curved bags, with small bubbles leaving their rims."""
    b = Block((-.8, -.45, -.62), (.8, .55, .62), .0125)
    x, y, z = b.x, b.y, b.z
    d = np.full(b.shape, 9., np.float32)
    for i in range(6):
        wide = .56-.05*abs(i-2.2)
        q = np.sqrt((x/1.15)**2+(z/.80)**2)
        h = y+.26-i*.095-.38*q*q-.02*np.sin(5*x+i)*np.sin(4*z+i*2)
        # The rim of each bag is swollen.
        d = np.minimum(d, slab(q-wide, np.abs(h)-.010-.022*smooth(q, wide-.16, wide))-.014)
    p, n, t = b.mesh(d+.004*b.noise(.06, 6))
    low, high = hexes("e0a03c", "f3cf7c")
    c = low+(high-low)*smooth(p[:, 1], -.2, .4)[:, None]
    c = c*b.shade(d, p, .12, .5, 1.1)[:, None]
    p, n, c, t = reduce(p, n, np.clip(c, 0, 1), t, 40000)
    heap = Heap()
    a = rng.uniform(0, 6.28, 46)
    q = np.stack([np.cos(a)*rng.uniform(.62, .95, 46), rng.uniform(-.12, .42, 46), np.sin(a)*rng.uniform(.46, .75, 46)], 1)
    q = q[apart(q, .12, rng)]
    heap.balls(q, rng.uniform(.030, .055, len(q)), hexes("f0bf62")[0], 2)
    glb.node("stack", [(glb.material("bag", rough=.36, coat=.5), p, n, None, t, c), heap.part(glb.material("bubble", rough=.3, coat=.6))])


def vacuole(glb):
    r = VACUOLE[1]
    b = Block(-r-.15, r+.15, .045)
    q = np.sqrt((b.x/r[0])**2+(b.y/r[1])**2+(b.z/r[2])**2)
    p, n, t = b.mesh((q-1)*1.0+.030*b.noise(1.1, 61, 8))
    p, n, c, t = reduce(p, n, np.ones((len(p), 3)), t, 16000)
    glb.node("vacuole", [(glb.material("sap", rough=.04), p, n, None, t, c)])


def main(out):
    glb = Glb(compact=True)
    walls(glb)
    sea(glb)
    chloroplast(glb, False)
    chloroplast(glb, True)
    nucleus(glb)
    sheets(glb)
    stack(glb)
    vacuole(glb)
    glb.save(out/"cell.glb")


main(Path(sys.argv[1]))
