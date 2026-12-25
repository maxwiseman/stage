"""Sculpt what no scan has: trodden sand, footprints, tide litter and froth."""
import cv2
import numpy as np

# One tile of beach. It repeats along the shore, and dry sand repeats inland.
SIDE = 12.288
N = 2048
STEP = SIDE/N


def clouds(rng, n):
    k = np.fft.fftfreq(n)*n
    r = np.hypot(*np.meshgrid(k, k)).clip(.5)

    def cloud(slope, low=1.0, high=1e4):
        z = np.fft.ifft2(np.fft.fft2(rng.normal(size=(n, n)))*r**-slope*(r > low)*np.exp(-(r/high)**2)).real
        return (z/z.std()).astype("f")
    return cloud


def stamp(field, x, z, reach, shape):
    """Change a square of the field around a point, wrapping at the edges."""
    m = int(np.ceil(reach/STEP))
    cx, cz = int(np.floor(x/STEP)), int(np.floor(z/STEP))
    i, j = np.arange(cx-m, cx+m+1), np.arange(cz-m, cz+m+1)
    dx, dz = np.meshgrid((i+.5)*STEP-x, (j+.5)*STEP-z)
    at = np.ix_(j % N, i % N)
    field[at] = shape(field[at], dx.astype("f"), dz.astype("f"), at)


def settle(h, steps=70, repose=.66):
    """Let sand slide until nothing is steeper than dry sand can stand."""
    most = repose*STEP
    for _ in range(steps):
        for axis in (0, 1):
            d = np.roll(h, -1, axis)-h
            move = .25*np.sign(d)*np.maximum(0, abs(d)-most)
            h += move-np.roll(move, 1, axis)
    return h


def turned(dx, dz, angle):
    c, s = np.cos(angle), np.sin(angle)
    return c*dx+s*dz, c*dz-s*dx


def foot(x, y):
    """Distance to the outline of a bare sole, toes towards +y, in metres."""
    def oval(cx, cy, rx, ry):
        return (np.hypot((x-cx)/rx, (y-cy)/ry)-1)*min(rx, ry)

    def blend(a, b, k=.03):
        h = np.maximum(k-abs(a-b), 0)/k
        return np.minimum(a, b)-h*h*k*.25
    d = blend(oval(.003, -.086, .031, .037), oval(.017, -.018, .020, .072))
    d = blend(d, oval(.001, .054, .045, .036))
    for cx, cy, rx, ry in ((-.031, .111, .0135, .017), (-.007, .117, .0095, .0125), (.011, .110, .0085, .011),
                           (.027, .099, .008, .010), (.041, .085, .0075, .009)):
        d = np.minimum(d, oval(cx, cy, rx, ry))
    return d


def trodden():
    """R: dry sand people have walked on. G: the damp strip, with prints.
    B: open sky over the dry sand. A: shade of whatever lies on top."""
    rng = np.random.default_rng(90210)
    cloud = clouds(rng, N)
    dry = np.zeros((N, N), "f")
    rough = cloud(1.5, 20)
    # Old steps: worn hollows whose rims have slumped.
    for spacing, share in ((.36, 1.0), (.21, .55)):
        count = int(SIDE/spacing)
        for a in range(count):
            for b in range(count):
                r = rng.random(6)
                size = spacing*(.31+.17*r[0])
                depth = (.012+.034*r[1]*r[1])*share*1.05
                angle, long = r[2]*np.pi, .58+.3*r[3]

                def hollow(old, dx, dz, at):
                    u, v = turned(dx, dz, angle)
                    d = np.hypot(u, v*long)/size*(1+.05*rough[at])
                    return old+depth*(-np.exp(-1.6*d**3)+.42*np.exp(-((d-1.24)/.27)**2))
                stamp(dry, (a+r[4])*SIDE/count, (b+r[5])*SIDE/count, size*2.6, hollow)
    dry += .011*cloud(2.1, 2, 60)+.0024*cloud(1.4, 40, 500)
    settle(dry)
    dry += .0009*cloud(.9, 120)
    dry -= dry.mean()
    # Hollows see less sky. Compare each point with its surroundings.
    sky = np.ones_like(dry)
    for blur in (.025, .06, .14):
        near = cv2.GaussianBlur(np.pad(dry, 160, mode="wrap"), (0, 0), blur/STEP)[160:-160, 160:-160]
        sky *= 1-.80*np.clip((near-dry)/blur, 0, .9)

    damp = .0011*cloud(1.7, 4, 200)+.0004*cloud(1.0, 60)
    shade = np.ones((N, N), "f")
    # Someone walked along the water, and came back when it was higher up.
    stride = SIDE/20
    for way, line, press in ((1, -5.5, 1.0), (-1, -4.6, .45)):
        for i in range(20):
            z = (i+.5)*stride+.05*(rng.random()-.5)
            turn = 2*np.pi*z/SIDE
            side = 1 if i % 2 else -1
            x = line+.30*np.sin(turn+.6*way)+.13*np.sin(2*turn+1.1)
            lean = .30*np.cos(turn+.6*way)*2*np.pi/SIDE+.26*np.cos(2*turn+1.1)*2*np.pi/SIDE
            angle = -np.arctan(lean)+.12*side+.12*(rng.random()-.5)+(0 if way > 0 else np.pi)
            deep = (.016+.007*rng.random())*press

            def sole(old, dx, dz, at):
                u, v = turned(dx, dz, angle)
                d = foot(u*side+.0016*rough[at], v)
                inside = np.clip((.007-d)/.018, 0, 1)
                inside = inside*inside*(3-2*inside)
                # Heel and ball press deepest, and the toes push sand back.
                bed = old*.4-deep*(1+.3*np.clip((-v-.02)/.1, 0, 1)+.15*np.clip((v-.03)/.05, 0, 1))
                rim = .0058*press*np.exp(-((d-.013)/.010)**2)*(.7+.35*rough[at])
                return old+(bed-old)*inside+rim
            stamp(damp, x+side*.085, z, .24, sole)

    # Pebbles, shell and weed gather along the last high water.
    def litter(count, low, high):
        for _ in range(count):
            r = rng.random(8)
            stranded = r[0] < .62
            x = -5.25+.42*rng.normal() if stranded else -SIDE*.72*r[1]
            size = low*(high/low)**(r[2]**2.2)
            angle, long = r[3]*np.pi, 1+1.0*r[4]
            tone = (.40 if r[5] < .36 else 1.30 if r[5] < .80 else 1.75)*(.85+.3*r[6])

            def pebble(old, dx, dz, at):
                u, v = turned(dx, dz, angle)
                d = np.hypot(u, v*long)/size*(1+.07*rough[at])
                on = d < 1
                shade[at] = np.where(on, tone, shade[at])
                top = old+size*.55*np.sqrt(np.clip(1-d*d, 0, 1))
                return np.where(on, top, old-size*.12*np.clip(1.6-d, 0, .6))
            stamp(damp, x, r[7]*SIDE, size*2.2, pebble)
    litter(5200, .0045, .010)
    litter(620, .009, .030)
    for _ in range(230):
        r = rng.random(6)
        x, long, angle = -5.3+.34*rng.normal(), .015+.075*r[0]**2, (r[1]-.5)*2.4+np.pi/2
        curve, width = (r[2]-.5)*.7, .0022+.0026*r[3]

        def weed(old, dx, dz, at):
            u, v = turned(dx, dz, angle)
            v = v+curve*u*u/long+.0022*rough[at]
            d = np.hypot(np.maximum(abs(u)-long, 0), v)/width
            shade[at] = np.where(d < 1, .16+.16*r[4], shade[at])
            return np.where(d < 1, old+.004*np.sqrt(np.clip(1-d*d, 0, 1)), old)
        stamp(damp, x, r[5]*SIDE, long+.02, weed)
    print(f"sand: dry {dry.min()*100:.1f} to {dry.max()*100:.1f} cm, damp {damp.min()*100:.1f} to {damp.max()*100:.1f} cm")
    # Steps of a fiftieth of a millimetre are plenty, and pack far smaller.
    return np.dstack([np.round(dry/2e-5)*2e-5, np.round(damp/2e-5)*2e-5,
                      np.round(sky*128)/128, np.round(shade*64)/64]).astype("f")


def froth(n=1024):
    """Periodic froth. R: threads between bubble cells, 0 on a thread.
    G: rounded heaps, large and small. B: clouds. A: fine clouds."""
    rng = np.random.default_rng(5150)
    cloud = clouds(rng, n)
    y, x = np.mgrid[:n, :n].astype("f")/n

    def nearest(count, warp, unequal, reach):
        px, py = (x*count+warp*cloud(1.9, 4, 60)), (y*count+warp*cloud(1.9, 4, 60))
        u, v = np.floor(px).astype(int), np.floor(py).astype(int)
        at = .12+.76*rng.random((count, count, 2)).astype("f")
        size = 1-unequal/2+unequal*rng.random((count, count)).astype("f")
        best = np.full((3, n, n), 9, "f")
        for i in range(-reach, reach+1):
            for j in range(-reach, reach+1):
                a, b = (u+i) % count, (v+j) % count
                d = np.hypot(px-u-i-at[b, a, 0], py-v-j-at[b, a, 1])/size[b, a]
                best = np.sort(np.concatenate((best, d[None])), axis=0)[:3]
        return best
    one, two, three = nearest(12, .10, .6, 2)
    # Threads thicken where three cells meet, as soap films do.
    a, b = two-one, three-one
    threads = np.clip(2.18*a*b/(a+.9*b+1e-3), 0, 1)
    heaps = sum(w*np.clip(1-nearest(c, .05, .5, 1)[0]**2, 0, 1) for c, w in ((16, .6), (32, .3), (64, .15)))
    broad, fine = cloud(1.7, 5, 200), cloud(1.2, 40)
    out = np.dstack([threads, heaps/1.05, .5+.19*broad, .5+.17*fine])
    return (np.clip(out, 0, 1)*255).round().astype("u1")


if __name__ == "__main__":
    # Look at the sand under a low sun: python3 beach.py OUT.png
    import sys
    t = trodden()
    for k in (0, 1):
        gx, gz = np.gradient(t[..., k], STEP, axis=(1, 0))
        t[..., k+2 if k else 0] = np.clip((.25+.95*gx)/np.sqrt(1+gx*gx+gz*gz), 0, 1)
    f = cv2.resize(froth()[..., :3], (N, N))
    cv2.imwrite(sys.argv[1], np.hstack([np.dstack([t[..., 0]*255]*3), np.dstack([t[..., 3]*255]*3), f]))
