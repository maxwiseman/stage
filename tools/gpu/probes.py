"""Bake one or more 2:1 equirectangular HDR skies for Stage scenes."""
import argparse
from pathlib import Path
import struct
import zlib

import cv2
import numpy as np

ROUGHNESS = [0, .10, .22, .38, .56, .78, 1]
LUMA = np.array([.2126, .7152, .0722])


def rgb9e5(rgb):
    """Shared-exponent encoding. Four bytes a texel and no banding in the blue."""
    rgb = np.clip(rgb, 0, 65408).astype(np.float64)
    top = rgb.max(axis=2)
    exponent = np.maximum(-16, np.floor(np.log2(np.maximum(top, 1e-9))))+16
    scale = 2.0**(exponent-24)
    exponent += np.round(top/scale) >= 512
    scale = 2.0**(exponent-24)
    r, g, b = [np.minimum(511, np.round(rgb[..., i]/scale)).astype(np.uint32) for i in range(3)]
    return (r | g << 9 | b << 18 | exponent.astype(np.uint32) << 27).astype("<u4")


def directions(h, w):
    y, x = np.mgrid[:h, :w]
    theta, phi = (y+.5)/h*np.pi, (x+.5)/w*2*np.pi-np.pi
    d = np.stack((np.sin(theta)*np.sin(phi), np.cos(theta), -np.sin(theta)*np.cos(phi)), axis=-1)
    return d, np.sin(theta)*(np.pi/h)*(2*np.pi/w)


def measure(hdr, setup):
    """Return the sky without its sun, the sun's irradiance, and a light probe."""
    hdr = hdr[..., :3].astype(np.float64)*np.array(setup["balance"])*setup["exposure"]
    h, w, _ = hdr.shape
    cy, cx = np.unravel_index(np.argmax(hdr.mean(axis=2)), (h, w))
    assert abs((cx+.5)/w-setup["u"]) < .002
    y, x = np.mgrid[:h, :w]
    solid = np.sin((y+.5)/h*np.pi)*(np.pi/h)*(2*np.pi/w)
    distance = np.hypot((x-cx)*np.sin(np.pi*cy/h), y-cy)*2048/w
    ring = hdr[(distance > 14) & (distance <= 18)].mean(axis=0)
    core = distance <= 14
    sun = ((hdr-ring).clip(0)*solid[..., None])[core].sum(axis=0)*setup["sun"]
    if "warmth" in setup:  # The capture clips blue near the disk to almost nothing.
        tint = np.array(setup["warmth"])
        sun = tint*(sun@LUMA)/(tint@LUMA)
    hdr[core] = np.minimum(hdr[core], ring)
    # The camera's white balance left cloud bases mauve. Hold green at least
    # halfway between red and blue, as daylight and haze always are.
    hdr[..., 1] = np.maximum(hdr[..., 1], (hdr[..., 0]*.48+hdr[..., 2]*.52)*setup["neutral"])
    # The panorama also compressed the tops of sunlit cloud.
    bright = np.clip((hdr@LUMA-.42)/.65, 0, 1)[..., None]
    hdr *= 1+setup["cloud"]*bright*bright*(3-2*bright)

    # Align the diffuse probe with the sun and close its lower hemisphere.
    ph, pw = 64, 128
    small = cv2.resize(hdr, (pw*4, ph*4), interpolation=cv2.INTER_AREA)
    d, area = directions(ph, pw)
    angle = np.arctan2(d[..., 0], -d[..., 2])
    u = (setup["u"]+(angle-setup["azimuth"])/(2*np.pi)) % 1
    v = np.arccos(np.clip(d[..., 1], .004, 1))/np.pi
    probe = cv2.remap(np.concatenate((small, small[:, :1]), axis=1).astype("f"), (u*pw*4).astype("f"),
                      (v*ph*4-.5).astype("f"), cv2.INTER_LINEAR).astype(np.float64)
    above = d[..., 1] > 0
    down = (probe*(area*d[..., 1])[..., None])[above].sum(axis=0)+sun*np.sin(setup["altitude"])
    ground = setup.get("ground", [.25, .25, .25])
    ground = ground(d) if callable(ground) else np.asarray(ground)
    probe = np.where(above[..., None], probe, ground*down/np.pi)
    return hdr, sun, probe, down


def irradiance(probe):
    """Cosine-weighted light arriving at each normal, divided by pi."""
    source, area = directions(*probe.shape[:2])
    target, _ = directions(32, 64)
    cosine = np.clip(target.reshape(-1, 3)@source.reshape(-1, 3).T, 0, None)*area.ravel()/np.pi
    return (cosine@probe.reshape(-1, 3)).reshape(32, 64, 3)


def glossy(hdr, probe, setup):
    """The sky seen by progressively rougher surfaces, one level each."""
    h, w, _ = hdr.shape
    levels = [hdr[:h//2]]
    source, area = directions(*probe.shape[:2])
    for level, rough in enumerate(ROUGHNESS[1:], 1):
        lh, lw = h >> level, w >> level
        plain = cv2.resize(hdr, (lw, lh), interpolation=cv2.INTER_AREA)
        if rough < .3:
            blur = rough*rough*lw/(2*np.pi)*.9
            wide = np.concatenate((plain[:, -32:], plain, plain[:, :32]), axis=1)
            levels.append(cv2.GaussianBlur(wide, (0, 0), max(.3, blur))[:lh//2, 32:-32])
            continue
        rows, columns = min(32, lh//2), min(128, lw)
        y, x = np.mgrid[:rows, :columns]
        theta = (y+.5)/rows*np.pi/2
        angle = setup["azimuth"]+((x+.5)/columns-setup["u"])*2*np.pi
        d = np.stack((np.sin(theta)*np.sin(angle), np.cos(theta), -np.sin(theta)*np.cos(angle)), axis=-1)
        # With the view along the normal, a reflected ray at angle t has its
        # half vector at t/2. This is the usual split-sum approximation.
        nh2 = .5+.5*np.clip(d.reshape(-1, 3)@source.reshape(-1, 3).T, -1, 1)
        a2 = rough**4
        weight = a2/(nh2*(a2-1)+1)**2*np.clip(2*nh2-1, 0, None)*area.ravel()
        value = (weight@probe.reshape(-1, 3)/weight.sum(axis=1)[:, None]).reshape(rows, columns, 3)
        levels.append(cv2.resize(value, (lw, lh//2), interpolation=cv2.INTER_CUBIC).clip(0))
    return levels


def skies(pack, sources):
    """Stack the hemispheres, diffuse maps and two rows of light data."""
    count = len(sources)
    if not 1 <= count <= 16:
        raise ValueError("Expected between one and sixteen skies")
    footer = 32*count
    lookup = np.zeros((footer+2, 64, 4))
    maps = []
    for i, (name, hdr, setup) in enumerate(sources):
        if hdr.shape not in ((1024,2048,3), (2048,4096,3)) or hdr.shape != sources[0][1].shape:
            raise ValueError(f"{name} must be an RGB panorama of 2048 x 1024 or 4096 x 2048, like the others in its pack")
        clear, sun, probe, down = measure(hdr, setup)
        maps.append(glossy(clear, probe, setup))
        lookup[32*i:32*i+32, :, :3] = irradiance(probe)
        lookup[footer:, i, :3] = sun
        lookup[footer:, i+count, :3] = down
        print(f"{name}: sun {np.round(sun, 3)}, on the ground {np.round(down, 3)}, "
              f"sun share {(sun*np.sin(setup['altitude'])@LUMA)/(down@LUMA):.2f}")
    levels = [np.concatenate(pair) for pair in zip(*maps)]
    payload = b"".join(rgb9e5(level).tobytes() for level in levels)
    pack.put(12, 5, levels[0].shape[1], levels[0].shape[0], len(levels), payload)
    pack.texture(56, lookup, half=True, mip=False)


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



def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sky", type=Path, nargs="+")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    pack = Pack()
    sources = []
    for i, path in enumerate(args.sky):
        pixels = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
        if pixels is None or pixels.dtype != np.float32:
            parser.error(f"Expected a floating point HDR panorama at {path}")
        y, x = np.unravel_index(np.argmax(pixels.mean(axis=2)), pixels.shape[:2])
        u = (x+.5)/pixels.shape[1]
        altitude = np.pi*(.5-(y+.5)/pixels.shape[0])
        azimuth = (u-.5)*2*np.pi
        if altitude <= 0:
            parser.error(f"Brightest point must be above the horizon in {path}")
        sun = (np.sin(azimuth)*np.cos(altitude),np.sin(altitude),-np.cos(azimuth)*np.cos(altitude))
        print(f"probe {i}, sun_u {u:.6f}, sun {np.round(sun,5)}")
        setup = dict(azimuth=azimuth, altitude=altitude, u=u, exposure=1, sun=1,
                     balance=(1,1,1), neutral=0, cloud=0)
        sources.append((path.name,pixels[...,::-1],setup))
    skies(pack, sources)
    pack.save(args.out)


if __name__ == "__main__":
    main()
