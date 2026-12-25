"""Build the GPU-ready coast package. Only needed when editing its assets."""
import argparse
import ctypes
from pathlib import Path
import shutil
import struct
import subprocess
import zlib

import cv2
import numpy as np

from beach import froth, trodden
from floatplane import airframe
from light import skies

from sources import ROOT, verified
from scans import headlands, strand
from terrain import hills
COAST = ROOT / "engine/assets/coast.stagepack"
SKY = "kloofendal_48d_partly_cloudy_puresky"
EVENING = "wasteland_clouds_puresky"


def source(name, channel, ext):
    """Pin content by SHA-256. The player never contacts an asset service."""
    sky = ext == "hdr"
    url = ("HDRIs/hdr/2k/" + name + "_2k.hdr" if sky else
           f"Textures/jpg/1k/{name}/{name}_{channel}_1k.jpg")
    f = verified(f"{name}.hdr" if sky else f"{name}_{channel}.jpg", url)
    data = cv2.imread(str(f), cv2.IMREAD_UNCHANGED)
    if channel == "disp" and data.ndim == 3:
        return data[:,:,0]
    return data[..., ::-1] if data.ndim == 3 else data


class Pack:
    def __init__(self):
        self.data = bytearray()

    def put(self, slot, kind, w, h, levels, payload):
        self.data += struct.pack("<6I", slot, kind, w, h, levels, len(payload))
        self.data += payload

    def texture(self, slot, pixels, half=False, mip=True):
        h, w, channels = pixels.shape
        assert channels == 4 and np.isfinite(pixels).all()
        data = bytearray()
        levels = 0
        while True:
            data += pixels.astype("<f2" if half else "u1").tobytes()
            levels += 1
            if not mip or min(pixels.shape[:2]) == 1:
                break
            # Downsample before upload. Sampling narrow highlights at distance
            # without a mip chain produces unstable sparkle as the camera moves.
            pixels = cv2.resize(pixels, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
        self.put(slot, 2 if half else 1, w, h, levels, data)

    def save(self, dest, level=6):
        dest.parent.mkdir(parents=True, exist_ok=True)
        payload = b"SPK1" + struct.pack("<I",len(self.data)) + zlib.compress(self.data, level)
        dest.write_bytes(payload)
        print(f"{dest}  {len(payload)/1048576:.2f} MiB packed, {len(self.data)/1048576:.2f} MiB on device")


def fronts(data):
    """Follow each breaker through the solver's cycle, so shaders can find it."""
    x = np.arange(1024)*.04-7.98
    slope = np.gradient(data[..., 0]-x*.065, .04, axis=1)
    slope[data[..., 0] < .002] = 0
    slope = np.vstack((slope, slope))
    tracks = []
    for start in range(512):
        for i in range(500, 860):
            if slope[start, i] < .3 or slope[start, i] < slope[start, i-40:i+41].max():
                continue
            if any(abs(row[p]-x[i]) < 2.5 for row in tracks for p in (start, start+512) if p in row):
                continue
            path = {start: x[i]}
            for phase in range(start+1, start+500):
                near = slope[phase, max(0, i-10):i+3]
                if near.max() < .1:
                    break
                i = max(0, i-10)+int(near.argmax())
                path[phase] = x[i]
            if len(path) > 150:
                tracks.append(path)
    # The same front can be found again later in its life. Keep the longest.
    tracks.sort(key=len, reverse=True)
    kept = []
    for path in tracks:
        if all(np.mean([min(abs(v-other.get(p+s, 99)) for s in (-512, 0, 512)) < 1
                        for p, v in path.items()]) < .5 for other in kept):
            kept.append(path)
    assert len(kept) == 3, f"expected three breakers, found {len(kept)}"
    out = np.zeros((3, 512, 4), np.float32)
    for row, path in enumerate(kept):
        first, last = min(path), max(path)
        for k in range(512):
            p = first+(k-first) % 512
            # Carry on past both ends, so interpolation never drags a front back.
            ahead = p-last
            place = path[p] if p <= last else path[last] if ahead < (512-last+first)/2 else path[first]+.1*(first+512-p)
            fade = min(1, (p-first)/12, (last-p)/12) if p <= last else 0
            out[row, k] = place, fade, 0, 1
        print(f"breaker {row}: {path[first]:.1f} m to {path[last]:.1f} m in {(last-first)/32:.1f} s")
    return out


def surface():
    """Use the actual Blood solver, then keep its periodic samples for seeking."""
    work = ROOT / ".stage/surf"
    work.mkdir(parents=True, exist_ok=True)
    for path in (ROOT / "engine/surf").glob("*.blood"):
        shutil.copyfile(path, work / path.name)
    subprocess.run(["blood", "build", "surf", "--emit", "cdylib", "-o", "surf.dylib"], cwd=work, check=True)
    run = ctypes.CDLL(str(work / "surf.dylib")).stage_surf
    data = np.empty((512, 1024, 4), np.float32)
    if run(ctypes.c_float(1), ctypes.c_void_p(data.ctypes.data), ctypes.c_size_t(data.size)) != 1:
        raise RuntimeError("Surf integration failed")
    h,v = data[...,0],data[...,1]
    assert np.isfinite(data).all() and h.min() >= 0
    assert np.max((np.abs(v)+np.sqrt(9.81*h))*(1/256/.04)) < 0.95
    assert np.mean(abs(data[-1]-data[0])) < 2*np.mean(abs(np.diff(data,axis=0)))
    return data


def ripples(n=512):
    # Periodic, directionally spread wind-wave slopes plus independent fields
    # for the broken edges of foam sheets and the gaps between bubbles.
    rng = np.random.default_rng(4411)
    k = np.fft.fftfreq(n)*n
    x,y = np.meshgrid(k,k)
    r = np.sqrt(x*x+y*y).clip(0.5)

    def unit(z):
        a = np.fft.ifft2(z).real
        return a/a.std()

    def noise():
        return np.fft.fft2(rng.normal(size=(n,n)))

    amp = (np.exp(-((10/r)**2)) * np.exp(-((r/172)**2))
           * (0.14+np.square((x+.26*y)/r)) / r**4)
    spec = noise()*np.sqrt(amp)
    slope = np.stack((unit(1j*x*spec),unit(1j*y*spec),unit(noise()*r**-1.17*(r>3)),
                      unit(noise()*r**-.85*(r>15))),axis=2)
    return np.clip(127.5+slope*38,0,255).astype("u1")


def rank(x):
    """Spread values evenly over 0..1, so a threshold is an area fraction."""
    order = np.empty(x.size, np.float32)
    order[np.argsort(x, axis=None)] = np.linspace(0, 1, x.size, dtype=np.float32)
    return order.reshape(x.shape)


def foam(n=1024):
    """Periodic foam lace: R breakup order, G finer breakup, B height, A clumps.

    Bubbles gather along the edges of cells that open as the foam thins. R and
    G hold the order in which foam disappears, so coverage c is exactly R < c.
    """
    rng = np.random.default_rng(2917)
    y, x = np.mgrid[:n, :n].astype("f")
    k = np.fft.fftfreq(n)*n
    r = np.hypot(*np.meshgrid(k, k)).clip(.5)

    def cloud(slope, low=1.0, high=400.0):
        z = np.fft.ifft2(np.fft.fft2(rng.normal(size=(n, n)))*r**-slope*(r > low)*np.exp(-(r/high)**2)).real
        return (z/z.std()).astype("f")

    def cells(count, warp, jitter=.5):
        """Distance to the nearest edge between irregular, unequal cells."""
        px = (x/n+warp*cloud(2.1, 2, 60)/count)*count
        py = (y/n+warp*cloud(2.1, 2, 60)/count)*count
        u, v = np.floor(px).astype(int), np.floor(py).astype(int)
        at = .5+rng.uniform(-jitter, jitter, (count, count, 2)).astype("f")
        size = rng.gamma(1.7, .11, (count, count)).astype("f")
        near, other = np.full((n, n), 9, "f"), np.full((n, n), 9, "f")
        for i in range(-2, 3):
            for j in range(-2, 3):
                a, b = u+i, v+j
                c = at[b % count, a % count]
                d = np.hypot(px-a-c[..., 0], py-b-c[..., 1])-size[b % count, a % count]
                other = np.minimum(other, np.maximum(near, d))
                near = np.minimum(near, d)
        return other-near

    large, medium, small, tiny = cells(7, .19), cells(17, .17), cells(43, .13), cells(110, .1)
    patches, detail = cloud(1.75, 1, 90), cloud(1.2, 8)
    # A large hole opens first and small holes eat into the threads around it.
    lace = 1.05*np.sqrt(large)+.60*np.sqrt(medium)+.33*np.sqrt(small)+.17*np.sqrt(tiny)
    lace += .20*patches+.075*detail
    fine = .8*np.sqrt(small)+.5*np.sqrt(tiny)+.22*np.sqrt(medium)+.16*cloud(1.4, 5)+.06*detail
    lumps = cloud(1.9, 3, 200)-.55*np.sqrt(small)-.45*np.sqrt(tiny)+.12*cloud(1.0, 20)
    return (np.dstack([rank(v) for v in (lace, fine, lumps, patches)])*255).round().astype("u1")


def build(sky, dest, level=6):
    pack = Pack()
    skies(pack, [("day", source(sky, "", "hdr")), ("dusk", source(EVENING, "", "hdr"))])
    # Base colour and ambient occlusion, then tangent slopes, roughness
    # and displacement. One texture pair per physically distinct surface.
    for slot, sand in [(13,"sand_03"), (24,"damp_beach_sand_02"), (26,"coast_sand_03")]:
        arm = source(sand,"arm","jpg")
        normal = source(sand,"nor_gl","jpg")
        pack.texture(slot,np.dstack((source(sand,"diff","jpg"),arm[:,:,0])))
        pack.texture(slot+1,np.dstack((normal[:,:,:2],arm[:,:,1],source(sand,"disp","jpg"))))
    pack.texture(15,ripples())
    waves = surface()
    pack.texture(16,waves,half=True,mip=False)
    pack.texture(67,fronts(waves),half=True,mip=False)
    pack.texture(17,trodden(),half=True)
    pack.texture(70,froth())
    pack.texture(32,foam())
    airframe(pack)
    headlands(pack)
    hills(pack)
    strand(pack)
    for slot, name in [(43, "aerial_rocks_02"), (44, "aerial_grass_rock")]:
        cover = np.dstack((source(name,"diff","jpg"),source(name,"disp","jpg")))
        pack.texture(slot, cover)
    trees, shape = [cv2.imread(str(Path(__file__).with_name(f)), cv2.IMREAD_UNCHANGED)[..., [2, 1, 0, 3]]
                    for f in ("conifers.png", "conifers-shape.png")]
    # Fill the gaps between needles with nearby color before making mipmaps.
    solid = trees[..., 3:]/255
    for image in (trees, shape):
        spread = image[..., :3]*solid
        total = solid.copy()
        for blur in (2, 6, 20, 60):
            soft = cv2.GaussianBlur(solid[..., 0], (0, 0), blur)[..., None]
            spread += cv2.GaussianBlur(image[..., :3]*solid, (0, 0), blur)*.004/blur
            total += soft*.004/blur
        image[..., :3] = np.clip(spread/np.maximum(total, 1e-9), 0, 255)
    shape[..., 3] = trees[..., 3]
    pack.texture(63, trees)
    pack.texture(64, shape)
    pack.save(dest, level)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sky", default=SKY)
    parser.add_argument("--out", default=COAST, type=Path)
    parser.add_argument("--draft", action="store_true", help="pack faster into a larger file, for trying things out")
    args = parser.parse_args()
    build(args.sky, args.out, 1 if args.draft else 6)
