"""The Earth, its glow and the stars.

    blender -b -P tools/inertia_real/space.py -- SOURCES OUT

The Earth is a ball of radius 1 with the north pole up. Its glow is a ring that faces +z, brightest towards +x, to turn
towards the camera and the sun. The stars surround the origin at a distance of 1.
"""
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import glb


def mesh(name, verts, faces, colors, material):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    layer = data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    layer.data.foreach_set("color", np.asarray(colors, "f").ravel())
    data.color_attributes.active_color = layer
    data.materials.append(material)
    o = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(o)
    return o


def paint(name):
    """Vertex colours only. Alpha blending and glow are set in the file afterwards."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    color = m.node_tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    shade = m.node_tree.nodes["Principled BSDF"]
    m.node_tree.links.new(color.outputs["Color"], shade.inputs["Base Color"])
    m.node_tree.links.new(color.outputs["Alpha"], shade.inputs["Alpha"])
    return m


def picture(nodes, image, data):
    node = nodes.new("ShaderNodeTexImage")
    node.image = image
    if data:
        image.colorspace_settings.name = "Non-Color"
    return node


def earth(source):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=1)
    bpy.ops.object.shade_smooth()
    o = bpy.context.active_object
    o.name = o.data.name = "earth"
    m = bpy.data.materials.new("earth")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    shade = nodes["Principled BSDF"]
    image = bpy.data.images.load(str(source/"earth/earth.jpg"))
    image.name = "earth"
    image.scale(4096, 2048)
    links.new(picture(nodes, image, False).outputs["Color"], shade.inputs["Base Color"])
    # Open water is dark and blue, and it alone mirrors the sun.
    p = np.empty(4096*2048*4, "f")
    image.pixels.foreach_get(p)
    p = p.reshape(2048, 4096, 4)[::4, ::4, :3]
    water = np.clip((.30-p[..., 1])/.14, 0, 1)*np.clip((p[..., 2]-p[..., 0])/.06, 0, 1)
    arm = np.ones((512, 1024, 4), "f")
    arm[..., 1] = .92-.52*water
    arm[..., 2] = 0
    rough = bpy.data.images.new("arm", 1024, 512)
    picture_node = picture(nodes, rough, True)
    rough.pixels.foreach_set(arm.ravel())
    rough.pack()
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(picture_node.outputs["Color"], split.inputs["Color"])
    links.new(split.outputs["Green"], shade.inputs["Roughness"])
    links.new(split.outputs["Blue"], shade.inputs["Metallic"])
    o.data.materials.append(m)
    return o


def halo():
    verts, colors, faces = [], [], []
    around, rings = 96, 14
    for i in range(rings+1):
        r = .94+.17*(i/rings)
        # Thickest at the edge of the ball, thinning outwards over a few percent.
        air = np.exp(-max(r-1, 0)/.014)*(1 if r >= 1 else np.exp((r-1)/.030))
        for j in range(around):
            a = 2*np.pi*j/around
            lit = np.clip(.62+.62*np.cos(a), 0, 1)
            # Blender's -y is glTF's +z.
            verts.append((r*np.cos(a), 0, r*np.sin(a)))
            colors.append((.16, .42, 1, float(air*lit*.9) if i < rings else 0))
    for i in range(rings):
        for j in range(around):
            k = (j+1) % around
            faces.append((i*around+j, i*around+k, (i+1)*around+k, (i+1)*around+j))
    return mesh("halo", verts, faces, colors, paint("halo"))


def stars():
    rng = np.random.default_rng(7)
    verts, colors, faces = [], [], []
    band = np.array((.32, .55, .77))
    band /= np.linalg.norm(band)
    n = 0
    while n < 5200:
        d = rng.normal(size=3)
        d /= np.linalg.norm(d)
        # Most faint stars lie along the Milky Way.
        faint = n > 900
        if faint and rng.random() > .10+.95*np.exp(-(d@band)**2/.030):
            continue
        bright = .10+.9*rng.random()**9 if not faint else .03+.13*rng.random()**2
        size = (.00042+.0011*bright**.7)*(1 if not faint else .8)
        warm = rng.random()
        tone = np.array((1, .82+.1*warm, .62+.3*warm)) if warm < .4 else np.array((.75+.25*(1-warm), .87, 1))
        u = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0))
        u /= np.linalg.norm(u)
        v = np.cross(d, u)
        base = len(verts)
        verts += [tuple(d+size*(u*np.cos(a)+v*np.sin(a))) for a in np.arange(5)*2*np.pi/5]
        colors += [(*(tone*bright), 1)]*5
        faces.append(tuple(range(base, base+5)))
        n += 1
    return mesh("stars", verts, faces, colors, paint("stars"))


def main(source, out):
    glb.clean()
    dest = out/"space.glb"
    glb.save([earth(source), halo(), stars()], dest, 84, "JPEG")

    def finish(doc):
        for m in doc["materials"]:
            if m["name"] == "halo":
                m["alphaMode"] = "BLEND"
                m["emissiveFactor"] = [1, 1, 1]
            elif m["name"] == "stars":
                m["alphaMode"] = "OPAQUE"
                m["emissiveFactor"] = [1, 1, 1]
    glb.patch(dest, finish)


main(*map(Path, sys.argv[sys.argv.index("--")+1:]))
