"""Ground, ice, snow and boards as skins: one square per material, 2 m on a side. Run ice.py first."""
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import glb

FILES = {"ground.glb": {"gravel": ("grass_path_3", 2048), "earth": ("forrest_ground_01", 2048), "stones": ("rocky_trail", 1024)},
         "rink.glb": {"ice": ("ice", 2048), "snow": ("snow_02", 1024), "planks": ("weathered_planks", 1024)}}


def level(image):
    """Make a normal map face straight up on average. One of these scans was saved with a colour curve, which
    leans every stone the same way and turns a road in full sun black."""
    p = np.empty(image.size[0]*image.size[1]*4, "f")
    image.pixels.foreach_get(p)
    p = p.reshape(-1, 4)
    v = p[:, :3]
    if v[:, :2].mean() > .62:
        v = np.where(v <= .04045, v/12.92, ((v+.055)/1.055)**2.4)
    v = v*2-1
    slope = v[:, :2]/np.maximum(v[:, 2:], .1)
    slope -= slope.mean(axis=0)
    v = np.concatenate([slope, np.ones((len(slope), 1), "f")], axis=1)
    p[:, :3] = v/np.linalg.norm(v, axis=1, keepdims=True)*.5+.5
    image.pixels.foreach_set(p.ravel())


def square(name, folder, limit):
    bpy.ops.mesh.primitive_plane_add(size=2)
    o = bpy.context.active_object
    o.name = o.data.name = name
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    shade = nodes["Principled BSDF"]

    def picture(file, data):
        node = nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(str(folder/f"{file}.jpg"))
        node.image.name = f"{name}_{file}"
        if data:
            node.image.colorspace_settings.name = "Non-Color"
        side = limit//2 if data else limit
        if max(node.image.size) > side:
            node.image.scale(side, side)
        if file == "normal":
            level(node.image)
        return node
    links.new(picture("color", False).outputs["Color"], shade.inputs["Base Color"])
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(picture("arm", True).outputs["Color"], split.inputs["Color"])
    links.new(split.outputs["Green"], shade.inputs["Roughness"])
    links.new(split.outputs["Blue"], shade.inputs["Metallic"])
    bump = nodes.new("ShaderNodeNormalMap")
    links.new(picture("normal", True).outputs["Color"], bump.inputs["Color"])
    links.new(bump.outputs["Normal"], shade.inputs["Normal"])
    o.data.materials.append(m)
    return o


def finish(doc):
    # The occlusion sits in the red channel of the same image.
    for m in doc["materials"]:
        m["occlusionTexture"] = {"index": m["pbrMetallicRoughness"]["metallicRoughnessTexture"]["index"]}


def main(source, out):
    for file, skins in FILES.items():
        glb.clean()
        glb.save([square(name, source/folder, limit) for name, (folder, limit) in skins.items()], out/file, 80, "JPEG")
        glb.patch(out/file, finish)


main(*map(Path, sys.argv[sys.argv.index("--")+1:]))
