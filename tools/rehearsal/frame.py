"""Describe a committed frame in canvas units. Projected bounds do not imply visibility."""
import itertools
import math
import struct
from collections import defaultdict
from pathlib import Path

from gpu.models import compose, key
from runtime import measure, string


def catalog(library):
    """Only read the SGM2 directory and part transforms. Skip image and mesh data."""
    parts = defaultdict(list)
    pack = Path(str(library) + ".models").read_text()
    if pack:
        with open(pack, "rb") as f:
            if f.read(4) != b"SGM2":
                raise ValueError("Invalid model catalog")
            while header := f.read(16):
                kind, x, y, _ = struct.unpack("<4I", header)
                if kind == 1:
                    f.seek((x + 3) & ~3, 1)
                elif kind == 3:
                    m = struct.unpack("<48f", f.read(192))
                    parts[m[0], m[1]].append((m[4:16], m[40:44]))
                    parts[m[0], 0].append((compose(m[16:28], m[4:16]), m[40:44]))
                    f.seek(x + y, 1)
                elif kind != 2:
                    raise ValueError("Unknown model record")
    return parts


def cross(a, b):
    x, y, z = a
    i, j, k = b
    return (y*k - z*j, z*i - x*k, x*j - y*i)


def unit(v):
    length = math.hypot(*v)
    if not length > 1e-8:
        raise ValueError("Camera direction and up must define a view")
    return [x / length for x in v]


def box(points):
    xs, ys = zip(*points)
    return [min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)]


def corners(a, x, y, w, h):
    return box((a[4]+i*a[0]+j*a[2], a[5]+i*a[1]+j*a[3])
               for i, j in itertools.product((x, x+w), (y, y+h)))


def overlaps(a, b):
    return all(a[i] < b[i]+b[i+2] and b[i] < a[i]+a[i+2] for i in (0, 1))


def inside(a, b):
    return all(a[i] >= b[i] - .01 and a[i]+a[i+2] <= b[i]+b[i+2]+.01 for i in (0, 1))


def shape(op, a, text):
    """Conservative bounds of a 2D primitive before clipping and blur."""
    if op == 10:
        return dict(kind="rect", bounds=corners(a, -a[6]/2, -a[7]/2, a[6], a[7]), radius=a[8])
    if op == 11:
        r = a[6]
        return dict(kind="arc", bounds=corners(a, -r, -r, r*2, r*2))
    if op == 12:
        x, y, w, h = box((a[:2], a[2:4]))
        r = a[4] * .5
        return dict(kind="line", bounds=[x-r, y-r, w+2*r, h+2*r])
    if op == 13:
        return dict(kind="triangle", bounds=box((a[:2], a[2:4], a[4:6])))
    if op == 15:
        r = a[6] * .5
        return dict(kind="symbol", name=string(text, a, 12), bounds=corners(a, -r, -r, a[6], a[6]))
    return dict(kind="layer" if op == 17 else "shader", bounds=corners(a, -a[6]/2, -a[7]/2, a[6], a[7]))


class Camera:
    def __init__(self, a):
        self.viewport = list(a[:4])
        self.eye = list(a[6:9])
        self.forward = unit([a[i+9] - a[i+6] for i in range(3)])
        self.right = unit(cross(self.forward, a[12:15]))
        self.up = cross(self.right, self.forward)
        self.near, self.far = max(.001, a[38]), a[39]
        x, y, w, h = self.viewport
        if not (w > 0 and h > 0 and 0 < a[15] < math.pi and self.far > self.near):
            raise ValueError("Invalid camera viewport, lens or depth range")
        self.x, self.y = x + w * .5 * (1 - a[16]), y + h * .5
        self.focal = h * .5 / math.tan(a[15] * .5)

    def project(self, m, bounds):
        # Project conservative extents along each camera axis. Clip before dividing.
        p = [m[i+9] - self.eye[i] + sum(m[i+3*k]*bounds[k] for k in range(3)) for i in range(3)]
        def span(axis):
            mid = sum(a*b for a, b in zip(p, axis))
            half = sum(abs(sum(m[3*k+i]*axis[i] for i in range(3))) * bounds[3+k] for k in range(3))
            return mid - half, mid + half
        lo, hi = span(self.forward)
        z = (max(self.near, lo), min(self.far, hi))
        if z[0] > z[1]:
            return None
        xs, ys = span(self.right), span(self.up)
        return box((self.x + self.focal*x/d, self.y - self.focal*y/d)
                   for x, y, d in itertools.product(xs, ys, z))


def mesh_bounds(a):
    verts, indices = int(a[1]), int(a[2])
    if verts < 1 or len(a) != 3 + verts*6 + indices or indices % 3:
        raise ValueError(f"Invalid mesh {int(a[0])}")
    if any(not (i.is_integer() and 0 <= i < verts) for i in a[3+verts*6:]):
        raise ValueError(f"Mesh {int(a[0])} has an invalid index")
    axes = [a[3+i:3+verts*6:6] for i in range(3)]
    ranges = [(min(axis), max(axis)) for axis in axes]
    return [(lo+hi)*.5 for lo, hi in ranges] + [(hi-lo)*.5 for lo, hi in ranges]


class Inspector:
    def __init__(self, deck, library):
        self.deck = deck
        self.parts = catalog(library)
        self.meshes = {}
        self.models = {}
        self.files = set()

    def meshes_in(self, player):
        for op, a in player.ops:
            if op == 33 and a[0] not in self.meshes:
                self.meshes[a[0]] = mesh_bounds(a)

    def frame(self, player, limit=100, *, validate_only=False):
        if not all(map(math.isfinite, player.words)):
            raise ValueError("Drawing or simulation commands contain NaN or infinity")
        player.check_plans()
        canvas = [0, 0, player.input.w, player.input.h]
        labels, images, views, objects, warnings = [], [], [], [], []
        shapes, shape_count = [], 0
        clips, layers = [], []
        camera = None
        for op, a in player.ops:
            if op == 40:
                layers.append(canvas)
                canvas = [0, 0, a[1], a[2]]
            elif op == 41:
                if not layers:
                    raise ValueError("Unmatched layer end")
                canvas = layers.pop()
            elif op == 20:
                clips.append(list(a))
            elif op == 21:
                if not clips:
                    raise ValueError("Unmatched clip end")
                clips.pop()
            elif op in (10, 11, 12, 13, 15, 17, 18) and not validate_only:
                shape_count += 1
                if len(shapes) < limit:
                    item = shape(op, a, player.text)
                    item.update(layer=len(layers), on_screen=overlaps(item["bounds"], canvas))
                    shapes.append(item)
            elif op == 14 and a[15] > 0 and not validate_only:
                label = string(player.text, a, 16)
                w, h = measure(label, a[6], a[9], a[10], a[11])
                bounds = corners(a, -w*a[8]/2, -(0, h*.5, a[6]*.8)[int(a[20])], w, h)
                labels.append(dict(text=label, bounds=bounds, layer=len(layers)))
                if not clips and not inside(bounds, canvas):
                    warnings.append(f"Estimated text outside canvas: {label[:64]!r}")
            elif op in (16, 19):
                path = string(player.text, a, 11 if op == 16 else 12)
                if path not in self.files:
                    if not (self.deck/path).is_file():
                        raise ValueError(f"Missing image {path!r}")
                    self.files.add(path)
                if not validate_only:
                    images.append(dict(path=path, mask=op == 19, layer=len(layers),
                                       bounds=corners(a, -a[6]/2, -a[7]/2, a[6], a[7])))
            elif op == 30:
                if camera:
                    raise ValueError("Nested camera")
                if a[56] >= 0 and not (self.deck/"gpu/assets.stagepack").is_file():
                    raise ValueError(f"Missing gpu/assets.stagepack for probe {int(a[56])}")
                camera = Camera(a)
                views.append(dict(viewport=camera.viewport, eye=camera.eye, target=list(a[9:12])))
            elif op == 36:
                if not camera:
                    raise ValueError("Unmatched scene end")
                camera = None
            elif op in (31, 34, 35, 37):
                if not camera:
                    raise ValueError("Object outside a scene")
                if op == 31:
                    name = f"mesh/{int(a[0])}"
                    if a[0] not in self.meshes:
                        raise ValueError(f"Unknown {name}")
                    if len(a) >= 28 and a[26] > 0 and (a[24], a[25]) not in self.parts:
                        raise ValueError(f"Missing model skin on {name}")
                    if validate_only:
                        continue
                    bounds = camera.project(a[1:13], self.meshes[a[0]])
                elif op == 34:
                    label = string(player.text, a, 23)
                    if validate_only:
                        continue
                    name = "text/" + label
                    w = measure(label, 1, 0, 1, 0)[0]
                    bounds = camera.project(a, [(1-a[22])*w*.5, .3, 0, w*.5, .55, abs(a[20])])
                elif op == 35:
                    if validate_only:
                        continue
                    name = f"panel/{int(a[12])}"
                    bounds = camera.project(a, [0, 0, 0, .5, .5, 0])
                else:
                    path, part = string(player.text, a, 19), string(player.text, a, 21)
                    name = path + ("#" + part if part else "")
                    if (path, part) not in self.models:
                        entries = self.parts.get((key(path), key(part) if part else 0))
                        if not entries:
                            raise ValueError(f"Missing model or part {name!r}")
                        self.models[path, part] = entries
                    if validate_only:
                        continue
                    points = []
                    for local, sphere in self.models[path, part]:
                        b = camera.project(compose(a, local), (*sphere[:3], *([sphere[3]]*3)))
                        if b:
                            points.extend([(b[0], b[1]), (b[0]+b[2], b[1]+b[3])])
                    bounds = box(points) if points else None
                on_screen = bool(bounds and overlaps(bounds, camera.viewport) and overlaps(bounds, canvas))
                objects.append(dict(name=name, view=len(views)-1, bounds=bounds, on_screen=on_screen))
        if camera or clips or layers:
            raise ValueError("Unclosed scene, clip or layer")
        if validate_only:
            return
        for name, ctl in player.controls.items():
            bounds = ctl["bounds"]
            if min(bounds[2:]) <= 0 or not overlaps(bounds, canvas):
                raise ValueError(f"Control {name!r} is outside the canvas")
            if not inside(bounds, canvas):
                warnings.append(f"Control {name!r} extends outside the canvas")
            for label in labels:
                if not label["layer"] and overlaps(bounds, label["bounds"]):
                    warnings.append(f"Control {name!r} may overlap {label['text'][:50]!r}")
        for a, b in itertools.combinations(player.controls, 2):
            if overlaps(player.controls[a]["bounds"], player.controls[b]["bounds"]):
                warnings.append(f"Controls {a!r} and {b!r} overlap")
        objects.sort(key=lambda obj: (not obj["on_screen"], obj["name"].startswith("mesh/")))
        return dict(canvas=canvas, slide=player.slide, controls=player.controls, cameras=views,
                    text=labels, images=images, object_count=len(objects), objects=objects[:limit],
                    shape_count=shape_count, shapes=shapes, shapes_truncated=shape_count > limit,
                    truncated=len(objects) > limit, warnings=warnings)
