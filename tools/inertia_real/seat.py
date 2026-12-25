"""Sew a pleated leather seat for the duck: a cushion, a back and piping. It faces -y here, which is +z in a deck.

    blender -b -P tools/inertia_real/seat.py -- SOURCES OUT
"""
from math import cos, pi, sin, tan
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).parent))
import glb

WIDE = 1.26
PLEATS = 7
TILE = .55  # Metres of leather to one square of the photograph


def leather(source, name, tint=(1, 1, 1)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    shade = nodes["Principled BSDF"]
    out = {}
    for file in ("color", "arm", "normal"):
        node = nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(str(source/"brown_leather"/f"{file}.jpg"), check_existing=True)
        if file != "color":
            node.image.colorspace_settings.name = "Non-Color"
        out[file] = node.outputs["Color"]
    links.new(out["color"], shade.inputs["Base Color"])
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(out["arm"], split.inputs["Color"])
    links.new(split.outputs["Green"], shade.inputs["Roughness"])
    links.new(split.outputs["Blue"], shade.inputs["Metallic"])
    bump = nodes.new("ShaderNodeNormalMap")
    links.new(out["normal"], bump.inputs["Color"])
    links.new(bump.outputs["Normal"], shade.inputs["Normal"])
    return m


def object_from(name, verts, faces, uvs, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    layer = mesh.uv_layers.new()
    for loop in mesh.loops:
        layer.data[loop.index].uv = uvs[loop.vertex_index]
    mesh.materials.append(material)
    for p in mesh.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    return o


def cushion(name, deep, thick, material, soft=.075, puff=.045):
    """A padded slab `WIDE` by `deep`, its pleated face up, standing on the origin."""
    nx, ny = PLEATS*10, 26
    half = np.array([WIDE, deep, thick])/2
    verts, faces, uvs = [], [], []

    def across(axis, n):
        """Places from -1 to 1 along an axis, closer together where the edge is rounded."""
        h = half[np.argmax(np.abs(axis))]
        round_off = [soft*tan(k/5*pi/4) for k in range(1, 6)]
        flat = np.linspace(-(h-soft), h-soft, n+1)
        return np.concatenate([[-(h-soft)-d for d in reversed(round_off)], flat, [h-soft+d for d in round_off]])/h

    def face(origin, u, v, nu, nv, padded):
        first = len(verts)
        us, vs = across(u, nu), across(v, nv)
        nu, nv = len(us)-1, len(vs)-1
        for j in range(nv+1):
            for i in range(nu+1):
                a, b = us[i], vs[j]
                q = (np.array(origin)+np.array(u)*a+np.array(v)*b)*half
                inner = np.clip(q, -half+soft, half-soft)
                d = q-inner
                length = np.linalg.norm(d)
                p = inner+d/length*soft if length > 1e-9 else q
                if padded:
                    edge = (1-a**6)*(1-b**6)
                    seam = abs(cos((a*.5+.5)*PLEATS*pi))
                    p = p+np.array([0, 0, puff*edge*(1-seam**5)+puff*.8*(1-a*a)*(1-b*b)-.012*edge])
                verts.append(p)
                uvs.append((q @ np.array(u)/TILE, q @ np.array(v)/TILE))
        for j in range(nv):
            for i in range(nu):
                k = first+j*(nu+1)+i
                faces.append((k, k+1, k+nu+2, k+nu+1))
    face((0, 0, 1), (1, 0, 0), (0, 1, 0), nx, ny, True)
    face((0, 0, -1), (1, 0, 0), (0, -1, 0), 6, 6, False)
    face((0, -1, 0), (1, 0, 0), (0, 0, 1), nx//2, 10, False)
    face((0, 1, 0), (-1, 0, 0), (0, 0, 1), nx//2, 10, False)
    face((1, 0, 0), (0, 1, 0), (0, 0, 1), ny, 10, False)
    face((-1, 0, 0), (0, -1, 0), (0, 0, 1), ny, 10, False)
    slab = object_from(name, verts, faces, uvs, material)
    # A welt runs around the seam between the padded face and the sides.
    around, r = 8, .010
    x, y, z = half[0]-soft, half[1]-soft, half[2]-soft*.27
    path = []
    for (cx, cy), turn in zip(((x, y), (-x, y), (-x, -y), (x, -y)), range(4)):
        for k in range(9):
            a = (turn+k/8)*pi/2
            path.append(np.array([cx+cos(a)*soft*.73, cy+sin(a)*soft*.73, z]))
    steps = len(path)
    verts, faces, uvs = [], [], []
    for k in range(steps):
        d = path[(k+1) % steps]-path[k-1]
        d /= np.linalg.norm(d)
        side = np.array([d[1], -d[0], 0])
        for i in range(around):
            a = i/around*2*pi
            verts.append(path[k]+side*cos(a)*r+np.array([0, 0, 1])*sin(a)*r)
            uvs.append((k/steps*8, i/around*.05))
    for k in range(steps):
        for i in range(around):
            a, b = k*around, (k+1) % steps*around
            j = (i+1) % around
            faces.append((a+i, a+j, b+j, b+i))
    welt = object_from(name+" welt", verts, faces, uvs, material)
    o = glb.join([slab, welt], name)
    o.data.transform(Matrix.Translation((0, 0, thick/2)))
    return o


def main(source, out):
    glb.clean()
    hide = leather(source, "seat")
    base = cushion("base", 1.14, .24, hide)
    back = cushion("back", 1.42, .22, hide)
    # The back stands behind the cushion and leans away from the duck.
    back.data.transform(Matrix.Translation((0, .76, .10)) @ Matrix.Rotation(-.13, 4, "X") @ Matrix.Rotation(pi/2, 4, "X") @ Matrix.Translation((0, .71, 0)))
    seat = glb.join([base, back], "seat")
    seat.data.validate()
    print(*glb.bounds(seat))
    glb.shrink(1024, {i.name: 512 for i in bpy.data.images if "color" not in i.name})
    dest = out/"seat.glb"
    glb.save([seat], dest, 84, "JPEG")

    def finish(doc):
        for m in doc["materials"]:
            m["extras"] = {"soft": .05}
    glb.patch(dest, finish)


main(*map(Path, sys.argv[sys.argv.index("--")+1:]))
