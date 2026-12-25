"""Grow wind-shaped conifers from a scanned twig and bake them to cards.

    blender -b --factory-startup -P tools/coast/conifers.py -- color
    blender -b --factory-startup -P tools/coast/conifers.py -- shape

The two passes are independent, so run them at the same time.
Writes tools/coast/conifers.png (color and coverage) and conifers-shape.png
(normal in RG, sky access in B). pack.py reads both, so Blender is only needed
to change the trees. The twig is Poly Haven's CC0 Pine Tree 01.
"""
import math
from pathlib import Path
import random
import sys

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from sources import verified  # noqa: E402

COLUMNS, ROWS, WIDE, TALL = 4, 2, 256, 512


def grow(seed):
    """Return card quads for foliage and tubes for wood, in units of height."""
    r = random.Random(seed)
    leaves, wood = [], []
    lean = r.uniform(-.03, .05)
    crown = [.10, .22, .06, .32, .15, .08, .26, .12][seed % 8]
    reach = [.20, .165, .235, .15, .19, .215, .175, .205][seed % 8]
    exposed = [.15, .5, .25, .55, .35, .1, .45, .3][seed % 8]

    def stem(t):
        return np.array([lean*t*t+.006*math.sin(7*t+seed), 0, t])
    for i in range(12):
        a, b = i/12, (i+1)/12
        wood.append((stem(a), stem(b), .013*(1-a)+.0015, .013*(1-b)+.0015))
    t = crown*.7
    while t < .985:
        inside = max(0, (t-crown)/(1-crown))
        size = reach*(1-inside)**.78*(.55+.45*min(1, inside*7+.25))+.012
        for k in range(r.randint(6, 9)):
            if r.random() < .10+.16*(t < crown):
                continue
            angle = r.uniform(0, math.tau)
            length = min(.222, size*r.uniform(.55, 1.18)*(1+exposed*math.cos(angle)))
            rise = .40*inside-.20+r.uniform(-.13, .13)
            out = np.array([math.cos(angle), math.sin(angle), rise])
            out /= np.linalg.norm(out)
            side = np.array([-math.sin(angle), math.cos(angle), 0])
            root = stem(t+r.uniform(-.012, .012))
            tip = root+out*length+np.array([0, 0, .10*length*inside])
            wood.append((root, root+out*length*.85, .0028*(1-inside)+.0007, .0006))
            if t < crown:
                continue
            count = max(3, int(length/.0105))
            for j in range(count):
                s = (j+.6)/count
                if s < .22 and length > .06:
                    continue
                base = root+(tip-root)*s-np.array([0, 0, .16*length*s*(1-s)])
                for sign in (-1, 1):
                    fan = r.uniform(.45, 1.15)*(1-.55*s)
                    along = out*math.cos(fan)+side*sign*math.sin(fan)+np.array([0, 0, r.uniform(-.28, .16)])
                    along /= np.linalg.norm(along)
                    across = np.cross(along, np.array([0, 0, 1.]))
                    across = across/np.linalg.norm(across)
                    across = across*math.cos(.5)+np.cross(across, along)*math.sin(r.uniform(-.9, .9))
                    span = r.uniform(.034, .056)*(1-.35*inside)
                    leaves.append((base, along*span, across*span*.27, r.random()))
        t += r.uniform(.016, .027)
    fit = .955
    return ([(a*fit, b*fit, c*fit, s) for a, b, c, s in leaves],
            [(a*fit, b*fit, ra*fit, rb*fit) for a, b, ra, rb in wood])


def mesh(name, quads, uvs, shade, material):
    data = bpy.data.meshes.new(name)
    n = len(quads)
    data.from_pydata(np.concatenate(quads).tolist(), [], [(4*i, 4*i+1, 4*i+2, 4*i+3) for i in range(n)])
    layer = data.uv_layers.new(name="uv")
    layer.data.foreach_set("uv", np.concatenate(uvs).ravel())
    tint = data.color_attributes.new("tint", "FLOAT_COLOR", "POINT")
    tint.data.foreach_set("color", np.repeat(np.array([(s, s, s, 1) for s in shade]), 4, axis=0).ravel())
    data.materials.append(material)
    thing = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(thing)
    return thing


def material(kind, twig):
    m = bpy.data.materials.new(kind+str(twig))
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    new = t.nodes.new
    out, glow = new("ShaderNodeOutputMaterial"), new("ShaderNodeEmission")
    geometry = new("ShaderNodeNewGeometry")
    if kind == "color":
        tint = new("ShaderNodeVertexColor")
        tint.layer_name = "tint"
        mix = new("ShaderNodeMix")
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs[0].default_value = 1
        if twig:
            image = new("ShaderNodeTexImage")
            image.image = bpy.data.images.load(str(TWIG["diff"]))
            t.links.new(image.outputs[0], mix.inputs[6])
        else:
            mix.inputs[6].default_value = (.105, .082, .064, 1)
        t.links.new(tint.outputs[0], mix.inputs[7])
        t.links.new(mix.outputs[2], glow.inputs[0])
    elif kind == "shape":
        # Needles are finer than any texel, so light them by where they sit in
        # the crown, with a little of the card's own direction.
        combine, separate = new("ShaderNodeCombineColor"), new("ShaderNodeSeparateXYZ")
        ao = new("ShaderNodeAmbientOcclusion")
        ao.samples = 24
        ao.inputs["Distance"].default_value = .16
        half = new("ShaderNodeVectorMath")
        half.operation = "MULTIPLY_ADD"
        round_ = new("ShaderNodeVertexColor")
        round_.layer_name = "round"
        t.links.new(round_.outputs[0], separate.inputs[0])
        t.links.new(separate.outputs[0], combine.inputs[0])
        t.links.new(separate.outputs[2], combine.inputs[1])
        t.links.new(ao.outputs[1], combine.inputs[2])
        t.links.new(combine.outputs[0], glow.inputs[0])
    if twig:
        alpha, hole, mix = new("ShaderNodeTexImage"), new("ShaderNodeBsdfTransparent"), new("ShaderNodeMixShader")
        alpha.image = bpy.data.images.load(str(TWIG["alpha"]))
        alpha.image.colorspace_settings.name = "Non-Color"
        t.links.new(alpha.outputs[0], mix.inputs[0])
        t.links.new(hole.outputs[0], mix.inputs[1])
        t.links.new(glow.outputs[0], mix.inputs[2])
        t.links.new(mix.outputs[0], out.inputs[0])
    else:
        t.links.new(glow.outputs[0], out.inputs[0])
    return m


def main():
    global TWIG
    TWIG = {}
    for kind in ("diff", "alpha"):
        file = f"pine_tree_01_twig_{kind}_1k.jpg"
        TWIG[kind] = verified("pine_tree_01/textures/"+file, "Models/jpg/1k/pine_tree_01/"+file)
    scene = bpy.context.scene
    for thing in list(bpy.data.objects):
        bpy.data.objects.remove(thing)
    spacing = .5
    made = []
    for i in range(COLUMNS*ROWS):
        leaves, wood = grow(i)
        origin = np.array([(i % COLUMNS+.5)*spacing, 0, (ROWS-1-i//COLUMNS)*1.0])
        quads, uvs, shade, rounds = [], [], [], []
        for base, along, across, s in leaves:
            quads.append(np.array([base-across, base+across, base+along+across, base+along-across])+origin)
            uvs.append(np.array([(.042, .565), (.235, .565), (.235, .957), (.042, .957)]))
            shade.append(.80+.42*s)
            centre = base+along*.5
            n = np.array([centre[0], centre[1], .11+.35*centre[2]*np.hypot(centre[0], centre[1])])
            n = n/np.linalg.norm(n)*.86+.35*np.cross(across, along)/np.linalg.norm(np.cross(across, along))*np.sign(-np.cross(across, along)[1])
            rounds.append(n/np.linalg.norm(n)*.5+.5)
        made.append((mesh(f"leaf{i}", quads, uvs, shade, None), rounds, True))
        quads, uvs, rounds = [], [], []
        for a, b, ra, rb in wood:
            for k in range(5):
                c, d = [np.array([math.cos(math.tau*(k+q)/5), math.sin(math.tau*(k+q)/5), 0]) for q in (0, 1)]
                quads.append(np.array([a+c*ra, a+d*ra, b+d*rb, b+c*rb])+origin)
                uvs.append(np.zeros((4, 2)))
                rounds.append((c+d)/np.linalg.norm(c+d)*.5+.5)
        made.append((mesh(f"wood{i}", quads, uvs, [1]*len(quads), None), rounds, False))
    for thing, rounds, _ in made:
        layer = thing.data.color_attributes.new("round", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set("color", np.repeat(np.array([(*n, 1) for n in rounds]), 4, axis=0).ravel())
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    bpy.context.collection.objects.link(camera)
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = max(COLUMNS*spacing, ROWS)
    camera.location = (COLUMNS*spacing/2, -20, ROWS/2)
    camera.rotation_euler = (math.pi/2, 0, 0)
    scene.camera = camera
    r = scene.render
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y = COLUMNS*WIDE, ROWS*TALL
    r.film_transparent = True
    r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.cycles.transparent_max_bounces = 64
    scene.view_settings.view_transform = "Standard"
    wanted = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else ["color", "shape"]
    for kind, path in (("color", "conifers.png"), ("shape", "conifers-shape.png")):
        if kind not in wanted:
            continue
        if kind == "shape":
            scene.view_settings.view_transform = "Raw"
        pair = {True: material(kind, True), False: material(kind, False)}
        for thing, _, twig in made:
            thing.data.materials.clear()
            thing.data.materials.append(pair[twig])
        r.filepath = str(HERE/path)
        bpy.ops.render.render(write_still=True)


main()
