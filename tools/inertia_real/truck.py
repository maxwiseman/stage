"""Prepare the vintage flatbed: named parts, one straight wheel, lacquer.

    blender -b -P tools/inertia_real/truck.py -- SOURCES OUT
"""
from pathlib import Path
import sys

import bmesh
import bpy

sys.path.insert(0, str(Path(__file__).parent))
import glb

GROUND = -.0862  # Where the tyres of the source stand
HUB = .4422


def loose_above(o, low):
    """Split off the pieces of `o` that hover over the bed: the bolts of the rails are modelled with the body."""
    mesh = bmesh.new()
    mesh.from_mesh(o.data)
    mesh.verts.ensure_lookup_table()
    seen, taken = set(), []
    for start in mesh.verts:
        if start in seen:
            continue
        piece, todo = [], [start]
        seen.add(start)
        while todo:
            v = todo.pop()
            piece.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w not in seen:
                    seen.add(w)
                    todo.append(w)
        # Blender's y points out of the back of the truck.
        if min(v.co.z for v in piece) > low and .40 < min(v.co.y for v in piece) and max(v.co.y for v in piece) < 3.1:
            taken += piece
    if not taken:
        mesh.free()
        return None
    bits = o.copy()
    bits.data = o.data.copy()
    bpy.context.collection.objects.link(bits)
    other = mesh.copy()
    mesh.verts.index_update()
    other.verts.index_update()
    other.verts.ensure_lookup_table()
    keep = {v.index for v in taken}
    bmesh.ops.delete(mesh, geom=taken, context="VERTS")
    bmesh.ops.delete(other, geom=[v for v in other.verts if v.index not in keep], context="VERTS")
    mesh.to_mesh(o.data)
    other.to_mesh(bits.data)
    mesh.free()
    other.free()
    print("rail pieces from", o.name, len(keep), "vertices")
    return bits


def main(source, out):
    glb.clean()
    parts = glb.load(source/"truck/truck.glb")
    # Keep one rear wheel. The front pair is baked with some steering lock.
    wheel = [o for o in parts if o.name.startswith("Cylinder.001")]
    rest = [o for o in parts if not o.name.startswith("Cylinder")]
    for o in parts:
        if o not in wheel and o not in rest:
            bpy.data.objects.remove(o)
    sides = [o for o in rest if "_wood_" in o.name]
    body = [o for o in rest if o not in sides]
    sides += [bits for bits in (loose_above(o, GROUND+1.083+.03) for o in list(body)) if bits]
    wheel = glb.join(wheel, "wheel")
    lo, hi = glb.bounds(wheel)
    print("wheel", lo, hi)
    glb.recentre(wheel, ((.855), (lo[1]+hi[1])/2, (lo[2]+hi[2])/2))
    body, sides = glb.join(body, "body"), glb.join(sides, "sides")
    for o in (body, sides):
        glb.recentre(o, (0, 0, GROUND))
        print(o.name, *glb.bounds(o))
    small = {f"Image_{i}": 512 for i in (0, 1, 7, 8, 9, 10, 14, 19)}
    glb.shrink(1024, small)
    dest = out/"truck.glb"
    glb.save([body, sides, wheel], dest, 86, "JPEG")

    def finish(doc):
        for m in doc["materials"]:
            pbr = m["pbrMetallicRoughness"]
            name = m["name"]
            coat = {"van_paint_2": 1, "paint2": .8, "white": .6, "bakelite": .8}.get(name)
            if coat:
                m.setdefault("extensions", {})["KHR_materials_clearcoat"] = {"clearcoatFactor": coat}
            if name == "van_paint_2":
                pbr.update(baseColorFactor=[.235, .008, .007, 1], metallicFactor=0, roughnessFactor=.42)
            if name == "Glass":
                pbr.update(baseColorFactor=[.012, .018, .016, .42], roughnessFactor=.04)
            if name == "headlight_glass":
                pbr.update(baseColorFactor=[.85, .88, .9, .22], roughnessFactor=.05)
            if name == "tail_light":
                pbr.update(baseColorFactor=[.5, .004, .003, .8], roughnessFactor=.15)
            if name == "mirror":
                pbr.update(metallicFactor=1, roughnessFactor=.03)
            m.get("extensions", {}).pop("KHR_materials_transmission", None)
    glb.patch(dest, finish)


main(*map(Path, sys.argv[sys.argv.index("--")+1:]))
