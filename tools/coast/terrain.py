"""Static ridge geometry, horizon occlusion and tree placement in metres."""
import numpy as np
import cv2
import meshoptimizer

from light import SKIES


def smooth(a, b, x):
    f = np.clip((x-a)/(b-a), 0, 1)
    return f*f*(3-2*f)


def mountain(rng, section, n=256):
    x0, z0, w, h = [(-250, -260, 260, 520), (24, -590, 266, 269),
                     (30, 238, 269, 251)][section]
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
    x, z = x0+w*u, z0+h*v

    def random_field(scale):
        r = rng.standard_normal((int(h/scale)+2, int(w/scale)+2))
        return cv2.resize(r, (n, n), interpolation=cv2.INTER_CUBIC)

    def dome(px, pz, sx, sz):
        return np.exp(-((x-px)/sx)**2-((z-pz)/sz)**2)

    # Distinct relief on each side of the flight corridor. Break up the
    # contours at five scales, retaining larger buttresses at the water.
    low = random_field(39)
    layer = random_field(16)
    relief = low*5 + layer*2.5 + random_field(7)*1.23 + random_field(3)*.65 + random_field(1.2)*.37
    if section == 0:
        cape = -38+22*smooth(22, 94, abs(z))+1.45*layer+1.5*low
        peak = (53*dome(-88, -117, 63, 99)+36*dome(-44, 132, 62, 63)
                + 18*dome(-102, 22, 62, 115)+25*dome(-23, -196, 31, 62))
        height = (7+.69*peak+.73*relief)*smooth(cape+8, cape-21, x)-3.8
    elif section == 1:
        peak = (39*dome(101, -396, 66, 85) + 22*dome(170, -410, 60, 48)
                + 18*dome(217, -351, 35, 33) + 16*dome(60, -362, 23, 91))
        height = .86*peak+.69*relief-8.3
    else:
        peak = (42*dome(148, 364, 69, 69)+24*dome(226, 391, 57, 54)
                + 29*dome(72, 382, 33, 76)+11*dome(98, 316, 47, 51))
        height = .75*peak+.75*relief-8.6
    boundary = np.minimum(np.minimum(u, 1-u), np.minimum(v, 1-v))
    height = np.maximum(-6, smooth(0, .122, boundary)*(height+6)-6)

    # The largest visible horizon in each direction estimates ambient sky
    # access at a point. Sample once at build time. Keep direct light dynamic.
    access = np.zeros_like(height)
    for dx, dz in [(1,0), (1,1), (0,1), (-1,1), (-1,0), (-1,-1), (0,-1), (1,-1)]:
        slope = np.zeros_like(height)
        for distance in [1, 2, 4, 9, 20, 39]:
            test = np.roll(height, (-dz*distance, -dx*distance), axis=(0, 1))
            slope = np.maximum(slope,(test-height)/(distance*np.hypot(w*dx, h*dz)/n))
        access += 1/(1+slope**2)/8
    gz, gx = np.gradient(height,h/(n-1),w/(n-1))
    norm = 1/np.sqrt(1+gx**2+gz**2)
    trees = smooth(.40, .74, norm)*smooth(4, 11, height)*smooth(-1.2, .35, low+.45*layer+.75)

    # Both suns stand still, so work out once what each one reaches. Crowns
    # block it too. In a stand the sun only finds the tops, so for trees store
    # the height above ground where direct light begins.
    canopy = height+8.5*smooth(.35, .8, trees)

    def lit(setup, above):
        east, south = np.sin(setup["azimuth"]), -np.cos(setup["azimuth"])
        rise = np.tan(setup["altitude"])
        clear = np.ones_like(height)
        for distance in 1.5*1.17**np.arange(28):
            px = ((x+east*distance-x0)/w*(n-1)).astype("f")
            pz = ((z+south*distance-z0)/h*(n-1)).astype("f")
            over = cv2.remap(canopy.astype("f"), px, pz, cv2.INTER_LINEAR, borderValue=-9)
            gap = (height+above+rise*distance-over)/(.8+.03*distance)
            clear = np.minimum(clear, np.clip(.5+gap, 0, 1))
        return clear
    reached = [lit(setup, .4) for setup in SKIES.values()]
    crowns = [2*sum(1-lit(setup, above) for above in range(1, 18, 2)) for setup in SKIES.values()]
    vertices = np.stack((x, height, z, access, -gx*norm, norm, -gz*norm, trees), axis=-1)
    vertices = vertices.astype("<f4").reshape(-1,8)
    cells = np.arange(n*n, dtype="<u4").reshape(n,n)[:-1,:-1]
    keep = np.maximum.reduce([height[1:,1:],height[1:,:-1],height[:-1,1:],height[:-1,:-1]])>-1.1
    ids = cells[keep]
    indices = np.stack((ids,ids+n,ids+1,ids+1,ids+n,ids+n+1),axis=-1).ravel()
    result = np.empty_like(indices)
    count = meshoptimizer.simplify(result, indices, vertices[:, :3].copy(),
                                   target_index_count=22000*3,target_error=.0023)
    used, remap = np.unique(result[:count], return_inverse=True)
    sunlit = np.stack(reached, axis=-1).reshape(-1, 2)[used]

    # One candidate per cell keeps crowns from merging. Stands are tall in
    # hollows and thin out into stunted trees on the exposed edges.
    cell = 3.1
    gx, gz = np.meshgrid(np.arange(x0, x0+w, cell), np.arange(z0, z0+h, cell))
    px, pz = [(a+rng.uniform(0, cell, a.shape)).ravel() for a in (gx, gz)]

    def look(field):
        at = ((px-x0)/w*(n-1)).astype("f"), ((pz-z0)/h*(n-1)).astype("f")
        return cv2.remap(field.astype("f"), *at, cv2.INTER_LINEAR).ravel()
    chance, ground = look(trees), look(height)
    keep = (rng.random(px.shape) < chance*1.15) & (ground > 4)
    size = (5.0+8.5*chance*look(access)+1.8*look(layer))*rng.uniform(.68, 1.22, px.shape)
    forest = np.column_stack((px, ground-.5, pz, size.clip(3.2, 17), look(crowns[0]), look(crowns[1]),
                              look(access), rng.random(px.shape)))[keep]
    return vertices[used], remap.astype("<u4").ravel(), sunlit, forest


def hills(pack):
    rng = np.random.default_rng(407)
    points, faces, light, woods, base = [], [], [], [], 0
    for section in range(3):
        p, i, sunlit, plants = mountain(rng, section)
        light.append(sunlit)
        points.append(p)
        faces.append(i+base)
        woods.append(plants)
        base += len(p)
    pack.put(41,3,0,0,0,np.vstack(points).astype("<f4").tobytes())
    pack.put(42,4,0,0,0,np.concatenate(faces).astype("<u4").tobytes())
    trees = np.vstack(woods)
    rng.shuffle(trees)
    print(len(trees), "trees")
    assert len(trees) >= 6144
    pack.put(45,3,0,0,0,trees[:6144].astype("<f4").tobytes())
    pack.put(52,3,0,0,0,np.vstack(light).astype("<f4").tobytes())
