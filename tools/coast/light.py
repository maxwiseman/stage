"""Measure each captured sky, so every material sits in the same light.

The HDR files keep the sun unclipped. Separate it from the sky: the renderer
draws a sharp disk and shadows with the sun, and lights everything else from
the remaining hemisphere plus light returned by the beach and the sea.
"""
import cv2
import numpy as np

# World azimuth and altitude match engine/coast.blood. `u` is the sun's column
# in the source. Balance and exposure are camera settings, applied to all light
# alike. Thin cloud was in front of both suns, so restore some of their power.
SKIES = {
    "day": dict(azimuth=-2.48, altitude=.8376, u=.5947, exposure=.98, sun=3.2, balance=(.955, 1.03, 1.0), neutral=1.02, cloud=1.1),
    "dusk": dict(azimuth=1.22, altitude=.135, u=.59985, exposure=.37, sun=15.0, balance=(1.10, 1, .87), warmth=(1.0, .65, .36), neutral=.9, cloud=0),
}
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

    # Turn the sky to face its place in the world, then close the lower half
    # with sunlit sand inland and dark water offshore.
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
    inland = np.clip(.5-d[..., 0]*1.1, 0, 1)[..., None]
    ground = np.array([.31, .27, .20])*inland+np.array([.075, .095, .095])*(1-inland)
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
    """One texture with both skies, and a lookup with both probes and suns."""
    lookup = np.zeros((66, 64, 4))
    both = []
    for i, (name, hdr) in enumerate(sources):
        setup = SKIES[name]
        clear, sun, probe, down = measure(hdr, setup)
        both.append(glossy(clear, probe, setup))
        lookup[32*i:32*i+32, :, :3] = irradiance(probe)
        lookup[64:, i, :3] = sun
        lookup[64:, i+2, :3] = down
        print(f"{name}: sun {np.round(sun, 3)}, on the ground {np.round(down, 3)}, "
              f"sun share {(sun*np.sin(setup['altitude'])@LUMA)/(down@LUMA):.2f}")
    levels = [np.concatenate(pair) for pair in zip(*both)]
    payload = b"".join(rgb9e5(level).tobytes() for level in levels)
    pack.put(12, 5, levels[0].shape[1], levels[0].shape[0], len(levels), payload)
    pack.texture(56, lookup, half=True, mip=False)
