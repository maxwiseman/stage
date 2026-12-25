"""Shared Blender helpers for the models of the Inertia (real) deck."""
import json
from pathlib import Path
import struct

import bpy
import numpy as np
from mathutils import Matrix


def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load(path):
    """Import a glTF and return its meshes with world transforms applied."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == "MESH"]
    for o in meshes:
        world = o.matrix_world.copy()
        o.data = o.data.copy()
        o.parent = None
        o.data.transform(world)
        if world.determinant() < 0:
            o.data.flip_normals()
        o.matrix_world = Matrix.Identity(4)
    for o in new:
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    return meshes


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    o.data.name = name
    return o


def bounds(o):
    p = np.array([v.co for v in o.data.vertices])
    return p.min(axis=0), p.max(axis=0)


def recentre(o, at):
    """Move the pivot to `at` and stand the object on the origin."""
    o.data.transform(Matrix.Translation([-v for v in at]))


def shrink(limit, special={}):
    for image in bpy.data.images:
        if not image.size[0]:
            continue
        top = special.get(image.name, limit)
        side = max(image.size)
        if side > top:
            image.scale(image.size[0]*top//side, image.size[1]*top//side)


def save(objects, path, quality=88, image="AUTO"):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, export_yup=True,
                              export_image_format=image, export_jpeg_quality=quality, export_animations=False,
                              export_extras=True, export_tangents=False, export_texcoords=True, export_normals=True)


def patch(path, edit):
    """Change the JSON chunk of a GLB in place."""
    data = Path(path).read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20+size])
    edit(doc)
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" "*(-len(text) % 4)
    rest = data[20+size:]
    Path(path).write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 20+len(text)+len(rest), len(text), b"JSON")+text+rest)
    tris = sum(doc["accessors"][p["indices"]]["count"]//3 for m in doc["meshes"] for p in m["primitives"])
    print(f"{path}  {Path(path).stat().st_size/1048576:.2f} MiB, {tris} triangles, {len(doc.get('images', []))} images")
