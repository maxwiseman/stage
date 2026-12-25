"""Prepare the rubber duck at 1.2 m tall, its twin cast in gold, and a seat belt that fits it."""
from math import cos, pi, sin
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).parent))
import glb

HEIGHT = 1.2
BELT = .40  # Height of the belt above the seat


def belt(duck):
    """A strap around the front of the duck, pulled tight, with a buckle. It ends where the straps to the seat begin."""
    p = np.array([v.co for v in duck.data.vertices])
    p = p[np.abs(p[:, 2]-BELT-.10*(-p[:, 1])) < .045]
    # Blender's -y is the duck's front. Farthest point in every direction, so the strap bridges hollows.
    ends, steps, wide, thick = 1.75, 72, .037, .007
    outline = []
    for k in range(steps+1):
        a = (k/steps*2-1)*ends
        reach = max(p[:, 0]*sin(a)-p[:, 1]*cos(a))
        outline.append((a, reach))
    # The tangent lines of a convex shape meet at its points.
    path = []
    for (a, r), (b, q) in zip(outline, outline[1:]):
        x, y = np.linalg.solve([[sin(a), -cos(a)], [sin(b), -cos(b)]], [r, q])
        path.append((x, y))
    path = np.array(path)
    for _ in range(3):
        path[1:-1] = (path[:-2]+2*path[1:-1]+path[2:])/4
    verts, faces = [], []
    ring = [(0, -wide), (thick, -wide+.004), (thick, wide-.004), (0, wide)]
    for k, (x, y) in enumerate(path):
        d = path[min(k+1, len(path)-1)]-path[max(k-1, 0)]
        n = np.array([d[1], -d[0]])/np.linalg.norm(d)
        for out, up in ring:
            verts.append((x+n[0]*(out+.004), y+n[1]*(out+.004), BELT+.10*(-y)+up))
    for k in range(len(path)-1):
        for i in range(3):
            a, b = k*4+i, (k+1)*4+i
            faces.append((a, b, b+1, a+1))
    mesh = bpy.data.meshes.new("belt")
    mesh.from_pydata(verts, [], faces)
    o = bpy.data.objects.new("belt", mesh)
    bpy.context.collection.objects.link(o)
    web = bpy.data.materials.new("webbing")
    web.use_nodes = True
    shade = web.node_tree.nodes["Principled BSDF"]
    shade.inputs["Base Color"].default_value = (.018, .020, .026, 1)
    shade.inputs["Roughness"].default_value = .62
    o.data.materials.append(web)
    mid = path[len(path)//2]
    bpy.ops.mesh.primitive_cube_add(size=1, location=(mid[0], mid[1]-.016, BELT+.10*(-mid[1])), scale=(.105, .022, .082))
    buckle = bpy.context.active_object
    bpy.ops.object.transform_apply(location=True, scale=True)
    bevel = buckle.modifiers.new("bevel", "BEVEL")
    bevel.width, bevel.segments = .008, 3
    bpy.ops.object.modifier_apply(modifier="bevel")
    for f in buckle.data.polygons:
        f.use_smooth = True
    steel = bpy.data.materials.new("buckle")
    steel.use_nodes = True
    shade = steel.node_tree.nodes["Principled BSDF"]
    shade.inputs["Base Color"].default_value = (.82, .82, .80, 1)
    shade.inputs["Metallic"].default_value = 1
    shade.inputs["Roughness"].default_value = .22
    buckle.data.materials.append(steel)
    o = glb.join([o, buckle], "belt")
    print("belt ends", path[0], path[-1], *glb.bounds(o))
    return o


def main(source, out):
    glb.clean()
    duck = glb.join(glb.load(source/"rubber_duck_toy/rubber_duck_toy.gltf"), "duck")
    lo, hi = glb.bounds(duck)
    print("duck", lo, hi)
    glb.recentre(duck, ((lo[0]+hi[0])/2, (lo[1]+hi[1])/2, lo[2]))
    duck.data.transform(Matrix.Scale(HEIGHT/(hi[2]-lo[2]), 4))
    gold = duck.copy()
    gold.data = duck.data.copy()
    gold.name = gold.data.name = "gold"
    bpy.context.collection.objects.link(gold)
    m = bpy.data.materials.new("gold")
    m.use_nodes = True
    shade = m.node_tree.nodes["Principled BSDF"]
    shade.inputs["Base Color"].default_value = (1, .60, .16, 1)
    shade.inputs["Metallic"].default_value = 1
    shade.inputs["Roughness"].default_value = .16
    gold.data.materials.clear()
    gold.data.materials.append(m)
    print(*glb.bounds(duck))
    strap = belt(duck)
    glb.shrink(1024)
    # The scan is orange. Bath ducks are yellow, so lift green where red is
    # high and leave the red beak alone.
    for image in bpy.data.images:
        if "diff" in image.name:
            px = np.empty(len(image.pixels), np.float32)
            image.pixels.foreach_get(px)
            px = px.reshape(-1, 4)
            px[:, 1] = np.where(px[:, 0] > .6, np.interp(px[:, 1], [0, .24, .54, .72, 1], [0, .22, .775, .88, 1]), px[:, 1])
            px[:, 2] = np.maximum(px[:, 2], .03)
            image.pixels.foreach_set(px.ravel())
            image.update()
    dest = out/"duck.glb"
    glb.save([duck, gold, strap], dest, 90, "JPEG")

    def finish(doc):
        for m in doc["materials"]:
            if m["name"] not in ("gold", "webbing", "buckle"):
                # Vinyl: glossy, and a little light passes through it.
                m["extras"] = {"soft": .28}
    glb.patch(dest, finish)


main(*map(Path, sys.argv[sys.argv.index("--")+1:]))
