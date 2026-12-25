"""Coastal photogrammetry and plant meshes for the environment package.

These are fixed, checksum-pinned glTF 2.0 inputs with uncompressed geometry.
Authoring transforms only arrange samples side by side. Extract each mesh in
its own coordinates, then place variations in metres in the Stage world.
"""
import json
import numpy as np
import cv2
import meshoptimizer

from sources import scan


def geometry(name, number=0, budget=None):
    src = json.loads(scan(name, "gltf").read_text())
    data = scan(name, "bin").read_bytes()

    def values(accessor):
        a = src["accessors"][accessor]
        v = src["bufferViews"][a["bufferView"]]
        assert v["buffer"] == 0 and not v.get("byteStride")
        cols = {"VEC3": 3, "VEC2": 2, "SCALAR": 1}[a["type"]]
        kind = {5123: "<u2", 5125: "<u4", 5126: "<f4"}[a["componentType"]]
        offset = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(data, kind, a["count"]*cols, offset).reshape(-1, cols)

    points, indices, base = [], [], 0
    for p in src["meshes"][number]["primitives"]:
        a = p["attributes"]
        xyz = values(a["POSITION"])
        uv = values(a["TEXCOORD_0"])
        normal = values(a["NORMAL"])
        points.append(np.column_stack((xyz, uv[:, 0], normal, uv[:, 1])))
        indices.append(values(p["indices"]).astype("<u4").ravel()+base)
        base += len(xyz)
    vertices, triangles = np.vstack(points), np.concatenate(indices)
    assert triangles.max() < len(vertices) and np.isfinite(vertices).all()
    if budget and len(triangles) > budget*3:
        # Keep coincident vertices split at scan seams during simplification.
        result = np.empty_like(triangles)
        n = meshoptimizer.simplify(
            result, triangles, vertices[:, :3].copy(), target_index_count=budget*3,
            target_error=.025, options=meshoptimizer.SIMPLIFY_PRUNE)
        used, remap = np.unique(result[:n], return_inverse=True)
        vertices, triangles = vertices[used], remap.astype("<u4").ravel()
    return vertices, triangles


def pixels(name, channel, size):
    image = cv2.imread(str(scan(name, channel)), cv2.IMREAD_COLOR)
    return cv2.resize(image, (size, size), interpolation=cv2.INTER_AREA)[..., ::-1]


class Scatter:
    """Share vertices between placements in a batch of different species.

    The high bits of each index select the placement. The low bits select the
    vertex within one atlas. This keeps one indexed draw for a mixed group.
    """
    def __init__(self):
        self.vertices = []
        self.transforms = []
        self.indices = []
        self.shadow = []
        self.mirror = []
        self.count = 0

    def shape(self, name, cell, budget, number=0):
        vertices, indices = geometry(name, number, budget)
        uv = vertices[:, [3, 7]]
        vertices[:, [3, 7]] = (uv.clip(.003, .997) + (cell % 2, cell // 2))*.5
        idx = indices + self.count
        self.count += len(vertices)
        self.vertices.append(vertices)
        return idx

    def place(self, idx, x, y, z, yaw, sx, sy, sz, terrain=False, shadow=False, mirror=False):
        assert self.count < 65536 and len(self.transforms) < 65535
        packed = idx | np.uint32(len(self.transforms) << 16)
        self.transforms.append((x, y, z, yaw, sx, sy, sz, float(terrain)))
        self.indices.append(packed)
        if shadow:
            self.shadow.append(packed)
        if mirror:
            self.mirror.append(packed)

    def store(self, pack, first):
        pack.put(first, 3, 0, 0, 0, np.vstack(self.vertices).astype("<f4").tobytes())
        pack.put(first+1, 3, 0, 0, 0, np.array(self.transforms, "<f4").tobytes())
        for slot, batch in enumerate([self.indices, self.shadow, self.mirror], first+2):
            if batch:
                pack.put(slot, 4, 0, 0, 0, np.concatenate(batch).astype("<u4").tobytes())


def atlas(pack, first, names, leaves=False):
    # Leaves are thin: at half size their veins and colour blur together.
    size = 1024 if leaves else 512
    color = np.zeros((2*size, 2*size, 4), np.uint8)
    surface = color.copy()
    for i, name in enumerate(names):
        albedo, normal, arm = [pixels(name, kind, size) for kind in ["diff", "nor_gl", "arm"]]
        if leaves:
            opacity = "opacity" if name == "periwinkle_plant" else "alpha"
            mask = pixels(name, opacity, size)[..., 0]
        else:
            mask = arm[..., 0]
        y, x = i//2 * size, i%2 * size
        color[y:y+size, x:x+size] = np.dstack((albedo, mask))
        surface[y:y+size, x:x+size] = np.dstack((normal[..., :2], arm[..., 1], arm[..., 0]))
    pack.texture(first, color)
    pack.texture(first+1, surface)


def headlands(pack):
    names = ["coastal_cliff_04", "coastal_cliff_02", "coast_rocks_05", "sand_rocks_small_01"]
    atlas(pack, 39, names)
    rock = Scatter()
    bluff, wall, reef, stones = [rock.shape(name, i, budget) for i, (name, budget) in
                                 enumerate(zip(names, [24000, 12700, 5500, 3700]))]
    # Keep a clear flight corridor the length of the shore. The tall walls
    # run along the back of the cove and the outlying reefs sit seaward.
    for idx, x, z, yaw, sx, sy, sz, y in [
        (bluff, -23, -83, 1.25, 1.08, 1.69, 1.42, -2.8),
        (wall, -9.7, -52, 1.13, .82, 1.12, .91, -2.5),
        (bluff, -26, 99, 1.98, 1.52, 1.6, 1.37, -2.5),
        (wall, -16, 54, 1.97, .91, 1.1, .88, -2.9),
        (bluff, 91, -359, .32, 1.57, 2.16, 1.6, -2.2),
        (wall, 164, -359, -.59, 1.74, 1.13, 2.18, -3.6),
        (wall, 149, 319, -2.14, 1.78, 1.74, 2.92, -4.1),
        (bluff, 211, 364, -2.72, 1.25, 1.38, 1.5, -3.1),
    ]:
        rock.place(idx, x, y, z, yaw, sx, sy, sz, mirror=True)
    for x, z, y, yaw, sx, sy, sz in [
        (-2.7, -38, -.94, .41, 3.2, 3.5, 4.1),
        (2.6, -43, -.78, 3.7, 2.1, 2.7, 3.7),
        (1.6, -31.5, -.51, 4.23, 1.92, 1.53, 1.07),
        (-4, 29, -.26, 2.93, 2.88, 2.8, 2.2),
        (-.8, 36, -.37, 1.13, 2.31, 1.49, 2.3),
        (53, -311, -2.43, 3.19, 6.71, 10.5, 11.0),
        (71, -316, -2.7, 5.67, 5.7, 6.9, 9.4),
        (211, -293, -2.6, .39, 6.33, 4.92, 6.7),
        (64, 136, -1.7, .55, 3.72, 3.69, 4.43)
    ]:
        rock.place(reef, x, y, z, yaw, sx, sy, sz, shadow=abs(z)<44, mirror=True)
    for x, z, s, angle in [(-4.73, -14.9, .83, 4.6), (-3.4, -17.5, .52, 3.0),
                           (-3.2, -16.13, .3, .2), (-6.23, 1.57, .56, 5.5),
                           (-4.8, 12.6, .53, 4.44), (-3.2, 12.9, .27, 2.78)]:
        rock.place(reef, x, -.094*s, z, angle, s, s*.8, s,
                   terrain=True, shadow=True, mirror=True)
    rng = np.random.default_rng(2079)
    for x, z in [(-5.8, -3), (-5.5, -6.9), (-5.7, 2.1), (-4.4, .14), (-5.21, 5.2),
                 (-3.1, 7.4), (-4.19, -14.3), (-5.5, -12.0), (-2.16, -17.03), (-6.1, .31),
                 (-2.91, -2.56), (-4.73, 9.23), (-4.09, 2.85), (-4.88, -9.84)]:
        s = rng.uniform(.084, .38)
        rock.place(stones, x, -.021*s, z, rng.random()*np.pi*2, s, .89*s, s,
                   terrain=True, shadow=True, mirror=True)
    rock.store(pack, 34)


def strand(pack):
    names = ["grass_medium_01", "wild_rooibos_bush", "shrub_04", "periwinkle_plant"]
    atlas(pack, 53, names, leaves=True)
    herbs = Scatter()
    grasses = [herbs.shape(names[0], 0, 223, number) for number in (3, 4, 5, 7)]
    bushes = [herbs.shape(names[1], 1, 2250, number) for number in (1, 2, 3)]
    whole = [herbs.shape(names[1], 1, None, number) for number in (1, 2, 3)]
    ground = herbs.shape(names[2], 2, 3020)
    flowers = herbs.shape(names[3], 3, 1290, 0)
    rng = np.random.default_rng(25147)

    def place(mesh, x, z, scale, aspect=1.0):
        angle = rng.random()*np.pi*2
        herbs.place(mesh, x, -.024*scale, z, angle, scale, scale*aspect, scale,
                    terrain=True, shadow=abs(z)<13.5)

    def shore(z):
        return .62*np.sin(z*.14)+1.25*np.sin(z*.059)+.13*np.sin(z*.46)

    # Plants spread from patches, leaving narrow channels of bare sand.
    for x,z in [(-7.61,3.21),(-7.74,1.2),(-8.1,-5.3),(-9.2,-9.0),(-6.86,-.87),
                (-8.65,-3.3),(-6.66,2.15),(-8.39,5.16),(-7.87,-2.0)]:
        # These stand beside the camera, so keep every needle.
        s = rng.uniform(.83, 1.64)
        place(whole[rng.integers(3)], x, z, s)
        if z<3.4:
            place(ground, x+.23, z-.12, s*1.17)
            for j in range(2):
                place(flowers, x+.23+rng.uniform(-.1,.24), z+.18*j, 1.1, 1.35)
    for i in range(56):
        z = rng.uniform(-18,10)
        x = shore(z)-rng.uniform(6.3,11.8)
        for j in range(rng.integers(3,9)):
            s = rng.uniform(.63,2.63)
            place(grasses[rng.integers(4)], x+rng.normal(0,.28), z+rng.normal(0,.36), s, .88)
        if i%2 == 0:
            place(bushes[rng.integers(3)], x, z, rng.uniform(1.3, 2.59), .86)
    for i in range(54):
        z = rng.uniform(10.3,45.0)*(-1 if i%2 else 1)
        x = shore(z)-rng.uniform(7.3,17.0)
        place(bushes[2], x, z, rng.uniform(1.76, 4.6), .92)
    herbs.store(pack, 48)
