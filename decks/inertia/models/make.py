"""Makes this deck's 3D models. Run it with Blender after changing anything here:

    blender --background --factory-startup --python decks/inertia/models/make.py

Every top-level object in a file is a part the deck can place by name. Sizes are metres, and coordinates
are written the way the deck uses them: x to the left, y up, z forwards.
"""
import math, os, random
import bpy, bmesh
from mathutils import Matrix, Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
TAU = math.tau
for o in list(bpy.data.objects):  # Blender starts with a cube, a lamp and a camera
    bpy.data.objects.remove(o)


def V(x, y, z):
    return Vector((x, -z, y))


def lin(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


MATS = {}


def mat(name, color, rough=0.5, metal=0.0, coat=0.0, glow=0.0, shade=False):
    """`shade` multiplies in the mesh's own painted colours."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*lin(color), 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.05
    if glow:
        b.inputs["Emission Color"].default_value = (*lin(color), 1)
        b.inputs["Emission Strength"].default_value = glow
    if shade:
        n = m.node_tree.nodes.new("ShaderNodeVertexColor")
        n.layer_name = "Color"
        m.node_tree.links.new(n.outputs["Color"], b.inputs["Base Color"])
    MATS[name] = m
    return m


def obj(bm, name="part", material=None, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if material:
        me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = smooth
    return o


def apply(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    old = o.data
    o.data = me
    bpy.data.meshes.remove(old)
    return o


def bevel(o, width, seg=3, angle=35):
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments, b.limit_method, b.angle_limit = width, seg, "ANGLE", math.radians(angle)
    b.harden_normals = True
    n = o.modifiers.new("n", "WEIGHTED_NORMAL")
    n.keep_sharp = True
    return apply(o)


def join(name, parts):
    if any(p.data.color_attributes for p in parts):  # parts left unpainted would otherwise come out black
        for p in parts:
            if not p.data.color_attributes:
                paint(p, lambda q, n: (1, 1, 1))
    bpy.context.view_layer.update()
    for o in list(bpy.context.selected_objects):
        o.select_set(False)
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    return o


def box(at, size, m, r=0.03, seg=3, turn=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(size[0], size[2], size[1]), verts=bm.verts)
    if turn:
        bmesh.ops.rotate(bm, matrix=turn, verts=bm.verts)
    bmesh.ops.translate(bm, vec=V(*at), verts=bm.verts)
    o = obj(bm, material=m)
    return bevel(o, min(r, min(size) * 0.49), seg) if r else o


def ball(at, radii, m, u=32, v=20, turn=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1)
    r = radii if hasattr(radii, "__len__") else (radii,) * 3
    bmesh.ops.scale(bm, vec=(r[0], r[2], r[1]), verts=bm.verts)
    if turn:
        bmesh.ops.rotate(bm, matrix=turn, verts=bm.verts)
    bmesh.ops.translate(bm, vec=V(*at), verts=bm.verts)
    return obj(bm, material=m)


def rod(a, b, r0, m, r1=None, n=20, r=0.0):
    a, b = V(*a), V(*b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r0, radius2=r0 if r1 is None else r1, depth=d.length)
    q = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix()
    bmesh.ops.rotate(bm, matrix=q, verts=bm.verts)
    bmesh.ops.translate(bm, vec=(a + b) / 2, verts=bm.verts)
    o = obj(bm, material=m)
    return bevel(o, r or min(r0, 0.02) * 0.5, 2)


def spin(profile, m, n=48, axis="x", at=(0, 0, 0)):
    """A ring of `profile` points (distance from the axis, place along it), closed on itself."""
    bm = bmesh.new()
    rings = []
    for k in range(n):
        a = TAU * k / n
        ring = []
        for r, t in profile:
            p = (t, r * math.cos(a), r * math.sin(a)) if axis == "x" else (r * math.sin(a), t, r * math.cos(a))
            ring.append(bm.verts.new(V(p[0] + at[0], p[1] + at[1], p[2] + at[2])))
        rings.append(ring)
    c = len(profile)
    for k in range(n):
        for i in range(c):
            bm.faces.new((rings[k][i], rings[k][(i + 1) % c], rings[(k + 1) % n][(i + 1) % c], rings[(k + 1) % n][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bevel(obj(bm, material=m), 0.012, 2, 40)


def slab(outline, x0, x1, m, r=0.05, seg=4, narrow=None):
    """Pulls a side view, points (z, y), across from x0 to x1. `narrow(y)` scales the width by height."""
    bm = bmesh.new()
    sides = []
    for x in (x0, x1):
        sides.append([bm.verts.new(V(x * (narrow(y) if narrow else 1), y, z)) for z, y in outline])
    n = len(outline)
    bm.faces.new(sides[0])
    bm.faces.new(list(reversed(sides[1])))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((sides[0][j], sides[0][i], sides[1][i], sides[1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj(bm, material=m)
    return bevel(o, r, seg) if r else o


def cut(o, tools, r=0.0):
    for t in tools:
        b = o.modifiers.new("cut", "BOOLEAN")
        b.object, b.operation, b.solver = t, "DIFFERENCE", "EXACT"
    apply(o)
    for t in tools:
        bpy.data.objects.remove(t)
    return bevel(o, r, 2, 40) if r else o


def melt(parts, m, voxel, smooth=12, keep=0.3, name="melt"):
    """Fuses shapes into one skin with soft creases, like moulded rubber."""
    o = join(name, parts)
    r = o.modifiers.new("r", "REMESH")
    r.mode, r.voxel_size = "VOXEL", voxel
    s = o.modifiers.new("s", "SMOOTH")
    s.iterations, s.factor = smooth, 0.6
    apply(o)
    if keep < 1:
        d = o.modifiers.new("d", "DECIMATE")
        d.ratio = keep
        apply(o)
    o.data.materials.clear()
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def paint(o, fn):
    """Paints each corner: `fn(place in deck coordinates, normal)` returns a linear colour."""
    me = o.data
    a = me.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
    for loop in me.loops:
        p, n = me.vertices[loop.vertex_index].co, me.vertices[loop.vertex_index].normal
        a.data[loop.index].color = (*fn(Vector((p.x, p.z, -p.y)), Vector((n.x, n.z, -n.y))), 1)
    return o


def blend(a, b, t):
    t = max(0.0, min(1.0, t))
    return [x + (y - x) * t for x, y in zip(a, b)]


def save(name):
    print("model", name, {o.name: len(o.data.polygons) for o in bpy.context.scene.objects})
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, name + ".glb"), export_format="GLB", export_yup=True, export_apply=True,
                              export_texcoords=False, export_vertex_color="MATERIAL", export_animations=False)
    for o in list(bpy.context.scene.objects):
        bpy.data.objects.remove(o)


# ------------------------------------------------------------------------------------------------ Duck

def duck(name, skin, bill, eye):
    lift = Matrix.Rotation(math.radians(34), 3, "X")
    parts = [
        ball((0, 0.34, -0.02), (0.43, 0.38, 0.55), skin),
        ball((0, 0.40, 0.18), (0.37, 0.36, 0.38), skin),
        ball((0, 0.62, 0.21), (0.22, 0.26, 0.21), skin),
        ball((0, 0.945, 0.22), (0.39, 0.355, 0.37), skin, 48, 32),
        ball((0, 1.273, 0.14), (0.09, 0.068, 0.155), skin, turn=lift),
        ball((0.08, 1.252, 0.18), (0.084, 0.062, 0.13), skin, turn=lift),
        ball((0, 0.50, -0.47), (0.21, 0.10, 0.27), skin, turn=lift),
        ball((0, 0.62, -0.62), (0.11, 0.07, 0.15), skin, turn=Matrix.Rotation(math.radians(56), 3, "X")),
    ]
    for k in (1, -1):
        parts.append(ball((k * 0.40, 0.39, 0.0), (0.10, 0.185, 0.24), skin))
        for i in range(3):
            tilt = Matrix.Rotation(math.radians(4 + i * 10), 3, "X")
            parts.append(ball((k * 0.404, 0.307 + i * 0.09, -0.193 - i * 0.026),
                              (0.077, 0.065, 0.195), skin, 24, 14, tilt))
    body = melt(parts, skin, 0.012, 9, 0.23)
    # A flat base, so it sits instead of balancing.
    for v in body.data.vertices:
        v.co.z = max(v.co.z, 0.0)
    if name == "rubber":
        # Warm the underside and airbrush the cheeks directly onto the mould.
        shade, sun, blush = lin(0xff9f09), lin(0xffdb32), lin(0xff743c)
        def vinyl(p, n):
            d = ((abs(p.x) - 0.33) / 0.09) ** 2 + ((p.y - 0.878) / 0.063) ** 2 + ((p.z - 0.405) / 0.103) ** 2
            return blend(blend(shade, sun, 0.29 + 0.47 * p.y + 0.21 * n.y), blush, 0.94 * math.exp(-d))
        paint(body, vinyl)
    tilt = Matrix.Rotation(math.radians(-10), 3, "X")
    beak = melt([
        ball((0, 0.882, 0.61), (0.185, 0.055, 0.155), bill, turn=tilt),
        ball((0, 0.90, 0.55), (0.143, 0.075, 0.12), bill),
        ball((0, 0.907, 0.69), (0.16, 0.045, 0.105), bill, turn=tilt),
    ], bill, 0.011, 6, 0.35)
    jaw = ball((0, 0.823, 0.602), (0.15, 0.048, 0.156), bill, turn=tilt)
    out = [body, beak, jaw]
    white = mat("eye white", 0xffffff, 0.12, coat=1)
    for k in (1, -1):
        # Keep the eyes readable in profile as well as from the front.
        turn = Matrix.Rotation(k * math.radians(47), 3, "Z")
        out.append(ball((k * 0.27, 1.012, 0.461), (0.077, 0.091, 0.052), eye, 32, 20, turn))
        out.append(ball((k * 0.298, 1.044, 0.498), (0.023, 0.024, 0.013), white, 16, 10, turn))
    return join(name, out)


rubber = mat("rubber", 0xffffff, 0.41, coat=0.12, shade=True)
duck("rubber", rubber, mat("bill", 0xff7a12, 0.4), mat("eye", 0x10141c, 0.08, coat=1))
gold = mat("gold", 0xffb21f, 0.17, 1.0)
duck("gold", gold, mat("gold bill", 0xff9d10, 0.22, 1.0), mat("gold eye", 0x4a2a05, 0.2, 1.0))
save("duck")

# ----------------------------------------------------------------------------------------------- Truck

red = mat("paint", 0xe8341f, 0.34, coat=1.0)
dark = mat("frame", 0x20262f, 0.7)
rubberblack = mat("tyre", 0x1b1d22, 0.85)
chrome = mat("chrome", 0xe6ebf0, 0.16, 1.0)
glass = mat("glass", 0x16324a, 0.05, coat=1.0)
wood = mat("wood", 0xffffff, 0.72, shade=True)
cream = mat("cream", 0xfff4dd, 0.4, coat=0.6)
lens = mat("lens", 0xfff3d2, 0.08, coat=1.0, glow=0.35)

parts = []
WY, WR = 0.45, 0.45
FRONT, REAR = 1.58, -1.45
# Hood and lower cab, one side view with the wheel arch cut out of it.
nose = [(0.02, 0.60), (2.30, 0.60), (2.40, 0.72), (2.41, 1.02), (2.36, 1.22), (2.20, 1.34), (1.75, 1.405), (1.28, 1.43), (0.02, 1.43)]
hull = slab(nose, -0.98, 0.98, red, 0.085, 5)
arch = [rod((-2, WY, FRONT), (2, WY, FRONT), WR + 0.13, dark, n=40)]
cut(hull, arch)
# The wheel cut shares vertices with the door. Keep the door planar so
# the inner arch normals cannot darken the whole side of the cab.
for face in hull.data.polygons:
    if abs(face.normal.x) > 0.9999:
        face.use_smooth = False
parts.append(hull)
# Cabin: a shell with window openings, and dark glass just inside.
lean = lambda y: 1 - 0.13 * max(0, (y - 1.38) / 0.86)
cabin = [(0.02, 1.36), (1.40, 1.36), (1.10, 2.10), (0.98, 2.22), (0.80, 2.27), (0.24, 2.27), (0.10, 2.22), (0.04, 2.10)]
shell = slab(cabin, -0.98, 0.98, red, 0.06, 4, lean)
side = slab([(0.18, 1.50), (0.98, 1.50), (0.80, 2.05), (0.20, 2.05)], -1.3, 1.3, dark, 0.05, 3)
front = box((0, 1.79, 1.2), (1.52, 0.50, 1.0), dark, 0.05)
back = box((0, 1.79, -0.1), (1.44, 0.46, 0.7), dark, 0.05)
parts.append(cut(shell, [side, front, back], 0.012))
parts.append(slab([(0.075, 1.40), (1.33, 1.40), (1.05, 2.10), (0.11, 2.10)], -0.93, 0.93, glass, 0.03, 2, lean))
parts.append(slab([(-0.03, 2.225), (1.16, 2.185), (1.13, 2.25), (0.90, 2.30), (0.16, 2.31), (0.0, 2.28)], -0.93, 0.93, red, 0.03, 4))
# Mudguards: arches with a rolled lip.
for k in (1, -1):
    ring = []
    for i in range(33):
        a = math.radians(-8) + (math.pi + math.radians(16)) * i / 32
        ring.append((math.cos(a), math.sin(a)))
    outer = [(FRONT + c * (WR + 0.24), WY + s * (WR + 0.23)) for c, s in ring]
    inner = [(FRONT + c * (WR + 0.12), WY + s * (WR + 0.12)) for c, s in reversed(ring)]
    parts.append(slab(outer + inner, k * 0.86, k * 1.27, red, 0.045, 4))
    # Running board, step and sill.
    parts.append(box((k * 1.04, 0.52, 0.42), (0.36, 0.07, 1.06), dark, 0.03))
    parts.append(box((k * 1.04, 0.565, 0.42), (0.30, 0.02, 0.98), chrome, 0.008, 2))
    # Door: a fine dark line around it, and a handle.
    for a, b in (((0.10, 0.70), (0.10, 1.42)), ((1.02, 0.70), (1.02, 1.42)), ((0.10, 0.70), (1.02, 0.70))):
        z0, z1, y0, y1 = min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1])
        parts.append(box((k * 0.975, (y0 + y1) / 2, (z0 + z1) / 2), (0.022, max(y1 - y0, 0.014), max(z1 - z0, 0.014)), dark, 0))
    for z in (0.19, 0.36):
        parts.append(rod((k * 0.975, 1.24, z), (k * 1.015, 1.24, z), 0.014, chrome, n=10))
    parts.append(rod((k * 1.015, 1.24, 0.17), (k * 1.015, 1.24, 0.38), 0.022, chrome, n=12))
    # Mirror.
    parts.append(rod((k * 0.93, 1.50, 1.12), (k * 1.20, 1.60, 1.16), 0.014, chrome, n=10))
    parts.append(ball((k * 1.23, 1.64, 1.16), (0.085, 0.115, 0.045), chrome, 24, 14))
    # Headlamps, standing proud on the mudguards.
    parts.append(ball((k * 0.80, 1.13, 2.20), (0.185, 0.185, 0.24), red, 32, 20))
    parts.append(rod((k * 0.80, 1.13, 2.33), (k * 0.80, 1.13, 2.425), 0.178, chrome, n=40, r=0.022))
    parts.append(ball((k * 0.80, 1.13, 2.41), (0.138, 0.138, 0.06), lens, 32, 16))
    # Tail lamps are drawn by the deck, which switches them on.
    parts.append(box((k * 0.90, 0.80, -2.40), (0.34, 0.20, 0.06), dark, 0.03))
# Grille and bumpers.
parts.append(box((0, 0.98, 2.385), (1.02, 0.46, 0.10), chrome, 0.06, 4))
parts.append(box((0, 0.98, 2.425), (0.92, 0.37, 0.05), dark, 0.04, 3))
for i in range(5):
    parts.append(box((0, 0.845 + i * 0.068, 2.447), (0.88, 0.026, 0.03), chrome, 0.011, 2))
parts.append(ball((0, 1.385, 2.17), (0.035, 0.03, 0.12), chrome, 16, 10))
parts.append(box((0, 0.60, 2.55), (2.30, 0.20, 0.11), chrome, 0.05, 4))
for k in (1, -1):
    parts.append(box((k * 0.42, 0.66, 2.57), (0.09, 0.32, 0.13), chrome, 0.04, 3))
    parts.append(box((k * 0.40, 0.66, 0.0), (0.12, 0.17, 4.7), dark, 0.02, 2))
parts.append(box((0, 0.62, -2.48), (2.10, 0.15, 0.09), chrome, 0.04, 4))
parts.append(box((0, 0.80, -2.41), (0.50, 0.17, 0.03), cream, 0.015, 2))
for z in (FRONT, REAR):
    parts.append(rod((-0.95, WY, z), (0.95, WY, z), 0.06, dark))
parts.append(rod((0.62, 0.42, -0.3), (0.62, 0.42, -2.5), 0.045, chrome))
# The bed: planks in a steel frame.
parts.append(box((0, 0.855, -1.18), (2.34, 0.09, 2.52), dark, 0.03))
PLANK = [lin(0xd99c5b), lin(0xc98a4a), lin(0xe0a868), lin(0xd19350), lin(0xdaa060), lin(0xc78848)]
for i in range(6):
    p = box(((i - 2.5) * 0.381, 0.935, -1.18), (0.366, 0.09, 2.50), wood, 0.016, 2)
    base = PLANK[i]
    paint(p, lambda q, n, b=base, s=i: blend(b, [c * 0.62 for c in b], 0.5 + 0.9 * noise.noise(Vector((q.x * 14 + s * 9, q.y * 5, q.z * 0.9)))))
    parts.append(p)
join("body", parts)

parts = []
for k in (1, -1):
    for y in (1.10, 1.30):
        parts.append(box((k * 1.13, y, -1.18), (0.07, 0.155, 2.46), red, 0.022))
    for z in (-2.28, -1.18, -0.08):
        parts.append(box((k * 1.085, 1.17, z), (0.05, 0.42, 0.10), dark, 0.014, 2))
for y in (1.10, 1.30):
    parts.append(box((0, y, -2.40), (2.33, 0.155, 0.07), red, 0.022))
    parts.append(box((0, y, 0.0), (2.18, 0.155, 0.05), red, 0.02))
join("sides", parts)

W = 0.19
tyre = [(WR - 0.02, -W * 0.72), (WR, -W * 0.5), (WR, W * 0.5), (WR - 0.02, W * 0.72), (WR - 0.075, W), (WR - 0.15, W), (WR - 0.17, W * 0.8),
        (WR - 0.17, -W * 0.8), (WR - 0.15, -W), (WR - 0.075, -W)]
parts = [spin(tyre, rubberblack, 56)]
for i in range(28):
    a = TAU * i / 28
    for k in (1, -1):
        t = Matrix.Rotation(a, 3, "X")
        c = Vector((k * 0.075, math.cos(a) * WR, math.sin(a) * WR))
        parts.append(box((c.x, c.y, c.z), (0.115, 0.022, 0.050), rubberblack, 0.006, 1, Matrix.Rotation(-a, 3, "X") @ Matrix.Rotation(k * 0.35, 3, "Z")))
for k in (1, -1):
    parts.append(spin([(WR - 0.150, k * (W + 0.004)), (WR - 0.095, k * (W + 0.004)), (WR - 0.100, k * (W + 0.012)), (WR - 0.145, k * (W + 0.012))], cream, 56))
    parts.append(spin([(0.10, k * 0.12), (0.22, k * 0.15), (0.285, k * 0.19), (0.300, k * 0.195), (0.300, k * 0.10), (0.10, k * 0.08)], red, 48))
    parts.append(ball((k * 0.13, 0, 0), (0.075, 0.115, 0.115), chrome, 32, 16))
    for i in range(6):
        a = TAU * i / 6
        parts.append(rod((k * 0.12, math.cos(a) * 0.165, math.sin(a) * 0.165), (k * 0.165, math.cos(a) * 0.165, math.sin(a) * 0.165), 0.017, chrome, n=6, r=0.004))
join("wheel", parts)
save("truck")

# ------------------------------------------------------------------------------------ Trees and garden

bark = mat("bark", 0xffffff, 0.9, shade=True)
leaf = mat("leaf", 0xffffff, 0.75, shade=True)


def trunk(h, r, seed, branches=()):
    bm = bmesh.new()
    n, rows = 12, 7
    rings = []
    for j in range(rows):
        t = j / (rows - 1)
        wide = r * (1 + 0.9 * (1 - t) ** 5) * (1 - 0.35 * t)
        rings.append([bm.verts.new(V(math.sin(TAU * i / n) * wide * (1 + 0.10 * math.sin(3 * TAU * i / n + seed)) + 0.05 * math.sin(t * 3 + seed), t * h,
                                     math.cos(TAU * i / n) * wide * (1 + 0.10 * math.sin(3 * TAU * i / n + seed)))) for i in range(n)])
    for j in range(rows - 1):
        for i in range(n):
            bm.faces.new((rings[j][i], rings[j][(i + 1) % n], rings[j + 1][(i + 1) % n], rings[j + 1][i]))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    out = [obj(bm, material=bark)] + [rod(a, b, r * 0.45, bark, r * 0.22, 8) for a, b in branches]
    o = join("trunk", out)
    return paint(o, lambda p, n: blend(lin(0x6b4329), lin(0x9a6a45), 0.35 + p.y / h * 0.4 + 0.5 * noise.noise(Vector((p.x * 9, p.y * 2, p.z * 9)))))


def pine(name, seed, low, high):
    random.seed(seed)
    tiers = []
    count = 5
    for t in range(count):
        f = t / (count - 1)
        y0, r, h = 0.85 + f * 2.35, 1.32 * (1 - f * 0.68), 1.30 * (1 - f * 0.28)
        bm = bmesh.new()
        n, rows, spin0 = 36, 7, random.random() * 9
        rings = []
        for j in range(rows):
            u = j / (rows - 1)
            ring = []
            for i in range(n):
                a = TAU * i / n
                bough = 0.5 + 0.5 * math.cos(9 * a + spin0)
                rad = r * (1 - u) ** 0.85 * (1 + 0.20 * (bough - 0.5) * (1 - u)) + 0.02
                drop = -0.16 * bough * (1 - u) ** 2 * r
                ring.append(bm.verts.new(V(math.sin(a) * rad, y0 + u * h + drop, math.cos(a) * rad)))
            rings.append(ring)
        # Tucked in underneath, so the skirt has thickness.
        under = [bm.verts.new(V(v.co.x * 0.55, y0 + 0.16, -v.co.y * 0.55)) for v in rings[0]]
        for j in range(rows - 1):
            for i in range(n):
                bm.faces.new((rings[j][i], rings[j][(i + 1) % n], rings[j + 1][(i + 1) % n], rings[j + 1][i]))
        for i in range(n):
            bm.faces.new((under[i], under[(i + 1) % n], rings[0][(i + 1) % n], rings[0][i]))
        bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        o = obj(bm, material=leaf)
        paint(o, lambda p, n, y0=y0, h=h, r=r: blend(low, high, 0.10 + 0.75 * min(1, math.hypot(p.x, p.z) / r) * (1 if n.y > -0.2 else 0) + 0.25 * (p.y - 0.9) / 3.4
                                                      + 0.35 * noise.noise(Vector((p.x * 3, p.y * 3, p.z * 3)))))
        tiers.append(o)
    return join(name, tiers + [trunk(1.3, 0.17, seed)])


def round_tree(name, seed, low, high):
    random.seed(seed)
    blobs = [((0, 2.35, 0), 1.05)]
    for i in range(9):
        a = TAU * i / 9 + random.random() * 0.4
        y = 1.95 + (i % 3) * 0.42 + random.random() * 0.15
        blobs.append(((math.sin(a) * 0.72, y, math.cos(a) * 0.72), 0.50 + random.random() * 0.20))
    blobs.append(((0.15, 3.15, -0.1), 0.55))
    o = melt([ball(p, r, leaf, 24, 14) for p, r in blobs], leaf, 0.07, 3, 1.0, "crown")
    # Lumps the size of leaf clusters.
    for v in o.data.vertices:
        p = v.co.copy()
        big, small = noise.noise(p * 2.4 + Vector((seed, 0, 0))), noise.noise(p * 6.5)
        v.co += v.normal * (0.14 * big + 0.085 * small)
    d = o.modifiers.new("d", "DECIMATE")
    d.ratio = 0.30
    apply(o)
    for p in o.data.polygons:
        p.use_smooth = True
    paint(o, lambda p, n: blend(low, high, 0.12 + 0.42 * (n.y * 0.5 + 0.5) + 0.30 * (p.y - 1.3) / 2.4 + 0.75 * noise.noise(Vector((p.x * 6.5, p.y * 6.5, p.z * 6.5)))))
    return join(name, [o, trunk(1.9, 0.19, seed, [((0, 1.0, 0), (0.55, 1.75, 0.2)), ((0, 1.15, 0), (-0.5, 1.85, -0.25))])])


pine("pine", 3, lin(0x145238), lin(0x46a86c))
pine("fir", 8, lin(0x17503f), lin(0x3f9a78))
round_tree("oak", 5, lin(0x1f6a2c), lin(0x74c653))
round_tree("lime", 21, lin(0x3a7d24), lin(0xa5d65a))
round_tree("cherry", 13, lin(0xb8486c), lin(0xffc3d4))

random.seed(4)
bush = melt([ball((random.uniform(-.5, .5), 0.28 + random.random() * 0.2, random.uniform(-.35, .35)), 0.30 + random.random() * 0.14, leaf, 20, 12) for _ in range(7)], leaf, 0.05, 3, 1.0)
for v in bush.data.vertices:
    v.co += v.normal * (0.09 * noise.noise(v.co * 5) + 0.05 * noise.noise(v.co * 11))
d = bush.modifiers.new("d", "DECIMATE")
d.ratio = 0.35
apply(bush)
paint(bush, lambda p, n: blend(lin(0x1f6a34), lin(0x6fc25a), 0.2 + 0.4 * n.y + 0.4 * p.y + 0.6 * noise.noise(Vector((p.x * 9, p.y * 9, p.z * 9)))))
bush.name = bush.data.name = "bush"

stone = mat("stone", 0xffffff, 0.85, shade=True)
rock = ball((0, 0.12, 0), (0.42, 0.28, 0.34), stone, 24, 16)
for v in rock.data.vertices:
    v.co += v.normal * (0.16 * noise.noise(v.co * 2.6) + 0.04 * noise.noise(v.co * 8))
paint(rock, lambda p, n: blend(lin(0x7d8794), lin(0xc9d0d6), 0.3 + 0.5 * n.y + 0.5 * noise.noise(Vector((p.x * 6, p.y * 6, p.z * 6)))))
rock.name = rock.data.name = "rock"

petal_middle = mat("flower middle", 0xffb400, 0.6)
stem = mat("stem", 0x4f9b3d, 0.7)
for name, color in (("daisy", 0xffffff), ("poppy", 0xff5340), ("bluebell", 0x7a86ff)):
    m = mat(name, color, 0.6)
    parts = []
    for fx, fz, h in ((0, 0, 0.26), (0.17, 0.09, 0.21), (-0.12, 0.15, 0.23)):
        parts.append(rod((fx, 0, fz), (fx, h, fz), 0.008, stem, n=5, r=0.002))
        for i in range(6):
            a = TAU * i / 6
            parts.append(ball((fx + math.sin(a) * 0.045, h, fz + math.cos(a) * 0.045), (0.032, 0.012, 0.032), m, 8, 5))
        parts.append(ball((fx, h + 0.01, fz), (0.024, 0.017, 0.024), petal_middle, 8, 5))
    join(name, parts)

random.seed(9)
white = mat("cloud", 0xffffff, 1.0)
cloud = melt([ball(p, r, white, 28, 18) for p, r in [((0, 0.05, 0), (2.9, 0.62, 1.05)), ((-1.35, 0.42, 0.1), 0.82), ((-0.45, 0.80, -0.1), 1.02), ((0.60, 1.02, 0.05), 1.18),
              ((1.55, 0.50, 0.1), 0.86), ((2.25, 0.18, 0), 0.55), ((-2.1, 0.15, 0), 0.55), ((0.2, 0.5, 0.65), 0.80), ((-0.9, 0.35, 0.6), 0.62), ((1.2, 0.35, 0.6), 0.62)]],
             white, 0.10, 6, 0.35)
cloud.name = cloud.data.name = "cloud"
save("garden")

# ---------------------------------------------------------------------------------------------- Houses

pane = mat("window", 0x8fcbee, 0.08, coat=1.0)
trim = mat("trim", 0xffffff, 0.55)
brick = mat("brick", 0xb5614a, 0.85)


def house(name, wall_color, roof_low, roof_high, door_color):
    wall = mat(name + " wall", wall_color, 0.85)
    door = mat(name + " door", door_color, 0.4, coat=0.6)
    tile = mat("tile", 0xffffff, 0.7, shade=True)
    out = [box((0, 1.45, 0), (4.1, 2.9, 3.5), wall, 0.03), box((0, 0.12, 0), (4.3, 0.24, 3.7), mat("base", 0xb9b4aa, 0.9), 0.04)]
    ridge, drop, span = 4.62, 1.72, 2.07
    slope, run = math.atan2(drop, span), math.hypot(drop, span)
    edge = ridge - 1.75 * drop / span - 0.08
    out.append(slab([(-1.75, 2.88), (1.75, 2.88), (1.75, edge), (0, ridge - 0.08), (-1.75, edge)], -2.05, 2.05, wall, 0.0))
    rows = 7
    for k in (1, -1):
        # Stage +z is Blender -y. A positive X rotation pitches the front tiles down.
        deck = Matrix.Rotation(k * slope, 3, "X")
        out.append(box((0, ridge - drop / 2 - 0.12, k * span / 2), (4.54, 0.12, run), trim, 0.02, 2, deck))
        # A shallower pitch lets the downhill lip overlap the next row.
        t = Matrix.Rotation(k * (slope - 0.075), 3, "X")
        for i in range(rows):
            f = (i + 0.5) / rows
            y, z = ridge - drop * f, k * span * f
            p = box((0, y, z), (4.75, 0.085, run / rows * 1.32), tile, 0.03, 2, t)
            paint(p, lambda q, n, s=i + k * 20: blend(roof_low, roof_high, 0.5 + 0.8 * noise.noise(Vector((math.floor(q.x * 2.4 + (s % 2) * 0.5) * 3.1, s * 1.7, 0.3)))))
            out.append(p)
    out.append(rod((-2.4, 4.68, 0), (2.4, 4.68, 0), 0.085, tile, n=14))
    paint(out[-1], lambda q, n: roof_low)
    out += [box((1.25, 4.35, -0.75), (0.55, 1.35, 0.55), brick, 0.03), box((1.25, 5.05, -0.75), (0.68, 0.14, 0.68), trim, 0.03)]

    def window(x, y, z, w, h, front=True):
        d = 1 if z > 0 else -1
        out.append(box((x, y, z), (w + 0.18, h + 0.18, 0.09), trim, 0.025))
        out.append(box((x, y, z + d * 0.035), (w, h, 0.05), pane, 0.012, 2))
        out.append(box((x, y, z + d * 0.05), (0.045, h, 0.05), trim, 0.01, 2))
        out.append(box((x, y, z + d * 0.05), (w, 0.045, 0.05), trim, 0.01, 2))
        out.append(box((x, y - h / 2 - 0.12, z + d * 0.07), (w + 0.30, 0.08, 0.20), trim, 0.02))

    for z in (1.76, -1.76):
        for x in (-1.32, 1.32):
            window(x, 1.65, z, 0.78, 0.85)
    out += [box((0, 0.98, 1.76), (1.04, 1.80, 0.10), trim, 0.03), box((0, 0.95, 1.80), (0.84, 1.66, 0.08), door, 0.03)]
    out += [box((0, y, 1.845), (0.56, h, 0.03), door, 0.012, 2) for y, h in ((0.58, 0.55), (1.32, 0.62))]
    out += [ball((0.32, 0.95, 1.87), 0.045, chrome, 16, 10), box((0, 0.10, 2.10), (1.3, 0.20, 0.75), mat("base", 0xb9b4aa, 0.9), 0.04)]
    out.append(slab([(1.72, 2.02), (2.45, 1.92), (2.45, 1.98), (1.72, 2.16)], -0.75, 0.75, door, 0.02, 2))
    return join(name, out)


house("blue", 0xfff3dc, lin(0x255fa8), lin(0x4d93dd), 0x2f6fc4)
house("red", 0xffd9c0, lin(0xa83826), lin(0xdf6a4c), 0xb93a28)
save("houses")
