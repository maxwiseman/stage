"""Makes this deck's 3D models. Run it with Blender after changing anything here:

    blender --background --factory-startup --python decks/circular/models/make.py

Every top-level object in a file is a part the deck can place by name. Sizes are metres, and coordinates
are written the way the deck uses them: x to the right, y up, z towards the camera. Things that travel point along +z.
"""
import math, os
import bpy, bmesh
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
TAU = math.tau
for o in list(bpy.data.objects):  # Blender starts with a cube, a lamp and a camera
    bpy.data.objects.remove(o)


def V(x, y, z):
    return Vector((x, -z, y))


def lin(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def mat(name, color, rough=0.5, metal=0.0, coat=0.0, glow=0.0):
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
    return m


def obj(bm, mats, name="part"):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    for m in mats if isinstance(mats, (list, tuple)) else [mats]:
        me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    return o


def apply(o):
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    old, o.data = o.data, me
    bpy.data.meshes.remove(old)
    return o


def bevel(o, width, seg=3, angle=35):
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments, b.limit_method, b.angle_limit = width, seg, "ANGLE", math.radians(angle)
    b.harden_normals = True
    o.modifiers.new("n", "WEIGHTED_NORMAL").keep_sharp = True
    return apply(o)


def join(name, parts):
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
    return bevel(obj(bm, m), min(r, min(size) * 0.49), seg)


def ball(at, radii, m, u=40, v=24):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1)
    bmesh.ops.scale(bm, vec=(radii[0], radii[2], radii[1]), verts=bm.verts)
    bmesh.ops.translate(bm, vec=V(*at), verts=bm.verts)
    return obj(bm, m)


def rod(a, b, r0, m, r1=None, n=28, r=0.0):
    a, b = V(*a), V(*b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r0, radius2=r0 if r1 is None else r1, depth=d.length)
    bmesh.ops.rotate(bm, matrix=Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(a + b) / 2, verts=bm.verts)
    return bevel(obj(bm, m), r or min(r0, 0.02) * 0.5, 2)


def spin(profile, m, n=56, axis="x"):
    """A ring of `profile` points (distance from the axis, place along it), closed on itself."""
    bm = bmesh.new()
    rings = []
    for k in range(n):
        a = TAU * k / n
        rings.append([bm.verts.new(V(*((t, r * math.cos(a), r * math.sin(a)) if axis == "x" else (r * math.sin(a), r * math.cos(a), t)))) for r, t in profile])
    c = len(profile)
    for k in range(n):
        for i in range(c):
            bm.faces.new((rings[k][i], rings[k][(i + 1) % c], rings[(k + 1) % n][(i + 1) % c], rings[(k + 1) % n][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bevel(obj(bm, m), 0.01, 2, 40)


def slab(outline, x0, x1, m, r=0.04, seg=4):
    """Pulls a side view, points (z, y), across from x0 to x1."""
    bm = bmesh.new()
    sides = [[bm.verts.new(V(x, y, z)) for z, y in outline] for x in (x0, x1)]
    n = len(outline)
    bm.faces.new(sides[0])
    bm.faces.new(list(reversed(sides[1])))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((sides[0][j], sides[0][i], sides[1][i], sides[1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bevel(obj(bm, m), r, seg)


def smooth(points, n):
    """`n` rows along a curve through `points`, each (place, value, value, ...), without corners."""
    out = []
    for k in range(n):
        z = points[0][0] + (points[-1][0] - points[0][0]) * k / (n - 1)
        i = max(j for j in range(len(points) - 1) if points[j][0] <= z + 1e-9)
        p0, p1, p2, p3 = points[max(i - 1, 0)], points[i], points[i + 1], points[min(i + 2, len(points) - 1)]
        t = (z - p1[0]) / (p2[0] - p1[0])
        row = [z]
        for c in range(1, len(p1)):
            m1 = (p2[c] - p0[c]) / (p2[0] - p0[0]) * (p2[0] - p1[0])
            m2 = (p3[c] - p1[c]) / (p3[0] - p1[0]) * (p2[0] - p1[0])
            row.append((2 * t**3 - 3 * t * t + 1) * p1[c] + (t**3 - 2 * t * t + t) * m1 + (3 * t * t - 2 * t**3) * p2[c] + (t**3 - t * t) * m2)
        out.append(row)
    return out


def loft(rows, mats, pick, around=64, square=2.6):
    """A skin over cross-sections (z, half width, bottom, top). `pick(z, angle, y)` chooses a material."""
    bm = bmesh.new()
    rings = []
    for z, w, lo, hi in rows:
        ring = []
        for k in range(around):
            a = TAU * k / around
            c, s = math.cos(a), math.sin(a)
            x = math.copysign(abs(c) ** (2 / square), c) * max(w, 0.004)
            y = math.copysign(abs(s) ** (2 / square), s) * max(hi - lo, 0.008) * 0.5 + (hi + lo) * 0.5
            ring.append(bm.verts.new(V(x, y, z)))
        rings.append(ring)
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    for j in range(len(rows) - 1):
        for k in range(around):
            f = bm.faces.new((rings[j][k], rings[j][(k + 1) % around], rings[j + 1][(k + 1) % around], rings[j + 1][k]))
            y = sum(v.co.z for v in f.verts) / 4
            f.material_index = pick((rows[j][0] + rows[j + 1][0]) / 2, TAU * (k + 0.5) / around, y)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj(bm, mats)


def save(name):
    print("model", name, {o.name: len(o.data.polygons) for o in bpy.context.scene.objects})
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, name + ".glb"), export_format="GLB", export_yup=True, export_apply=True,
                              export_texcoords=False, export_animations=False)
    for o in list(bpy.context.scene.objects):
        bpy.data.objects.remove(o)


def prism(outline, z0, z1, m, r=0.04, seg=4):
    """Pulls a front view, points (x, y), back from z0 to z1."""
    bm = bmesh.new()
    sides = [[bm.verts.new(V(x, y, z)) for x, y in outline] for z in (z0, z1)]
    n = len(outline)
    bm.faces.new(sides[0])
    bm.faces.new(list(reversed(sides[1])))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((sides[0][j], sides[0][i], sides[1][i], sides[1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bevel(obj(bm, m), r, seg)


def lathe(profile, mats, pick=lambda k, i: 0, n=64, puff=0.0, gores=16, bev=0.0, caps=False):
    """Turns an outline (radius, height), listed from bottom to top, about the y axis. `puff` swells each gore,
    and `caps` closes the ends."""
    bm = bmesh.new()
    rings = []
    for r, y in profile:
        if r < 1e-4:
            rings.append([bm.verts.new(V(0, y, 0))])
            continue
        ring = []
        for k in range(n):
            a = TAU * k / n
            q = r * (1 + puff * abs(math.sin(a * gores / 2)) - puff)
            ring.append(bm.verts.new(V(math.sin(a) * q, y, math.cos(a) * q)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for k in range(n):
            j = (k + 1) % n
            if len(a) == 1 and len(b) == 1:
                continue
            f = bm.faces.new((a[0], b[j], b[k]) if len(a) == 1 else (a[k], a[j], b[0]) if len(b) == 1 else (a[k], a[j], b[j], b[k]))
            f.material_index = pick(k, i)
    for ring in (rings[0], rings[-1]):
        if caps and len(ring) > 1:
            bm.faces.new(ring)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj(bm, mats)
    return bevel(o, bev, 3, 30) if bev else o


def move(o, at):
    o.data.transform(Matrix.Translation(V(*at)))
    return o


def turn_y(o, a):
    o.data.transform(Matrix.Rotation(a, 4, "Z"))
    return o


CORAL, TEAL, YELLOW = 0xFF385C, 0x00A699, 0xFFB400
coral = mat("coral", CORAL, 0.3, coat=1.0)
teal = mat("teal", TEAL, 0.3, coat=1.0)
yellow = mat("yellow", YELLOW, 0.32, coat=1.0)
blue = mat("blue", 0x3E8BFF, 0.3, coat=1.0)
white = mat("white", 0xFFFFFF, 0.35, coat=0.8)
cream = mat("cream", 0xFFF1E0, 0.42, coat=0.5)
maple = mat("maple", 0xF3CFA0, 0.5, coat=0.4)
wood = mat("wood", 0xD99A5B, 0.55, coat=0.3)
wicker = mat("wicker", 0xB9753B, 0.75)
brown = mat("brown", 0x7A4A2B, 0.7)
dark = mat("dark", 0x2B2D33, 0.6)
rubber = mat("rubber", 0x3A3D45, 0.8)
gold = mat("gold", 0xFFC24A, 0.22, 1.0)
steel = mat("steel", 0xC9CED6, 0.25, 0.9)
glass = mat("glass", 0x9ADCF2, 0.06, coat=1.0)
night = mat("night", 0x274B66, 0.08, coat=1.0)
leaf = mat("leaf", 0x4DB56A, 0.7)
leaf2 = mat("leaf light", 0x74CC7C, 0.7)
ocean = mat("ocean", 0x43B4F0, 0.18, coat=1.0)
land = mat("land", 0x6CCB6F, 0.6, coat=0.2)
ice = mat("ice", 0xFFFFFF, 0.5, coat=0.3)
rock = mat("rock", 0xDDD8D2, 0.8)
rock2 = mat("rock dark", 0xC2BCB6, 0.85)
bulb = mat("bulb", 0xFFE3A0, 0.4, glow=1.4)

# ------------------------------------------------------------------------------------------------ Icons

parts = [prism([(-0.78, 0.06), (0.78, 0.06), (0.78, 0.95), (0, 1.62), (-0.78, 0.95)], -0.62, 0.62, cream, 0.05),
         prism([(-1.06, 0.78), (0, 1.76), (1.06, 0.78), (0.95, 0.63), (0, 1.51), (-0.95, 0.63)], -0.80, 0.80, coral, 0.055),
         box((0, 0.05, 0.05), (1.85, 0.10, 1.6), rock, 0.05), box((0.42, 1.52, -0.25), (0.26, 0.62, 0.26), cream, 0.04), box((0.42, 1.84, -0.25), (0.34, 0.10, 0.34), coral, 0.04)]
door = [(-0.20, 0.10), (0.20, 0.10), (0.20, 0.52)] + [(0.20 * math.cos(a * TAU / 24), 0.52 + 0.20 * math.sin(a * TAU / 24)) for a in range(1, 12)] + [(-0.20, 0.52)]
parts += [prism([(x * 1.28, 0.10 + (y - 0.10) * 1.11) for x, y in door], 0.60, 0.655, white, 0.02), prism(door, 0.62, 0.69, teal, 0.02), ball((0.12, 0.42, 0.70), (0.03, 0.03, 0.03), gold, 16, 10)]
for x in (-0.51, 0.51):
    parts += [box((x, 0.62, 0.62), (0.32, 0.36, 0.07), white, 0.025), box((x, 0.62, 0.645), (0.23, 0.27, 0.05), night, 0.015), box((x, 0.62, 0.67), (0.025, 0.27, 0.03), white, 0.008)]
parts += [rod((0, 1.17, 0.58), (0, 1.17, 0.66), 0.16, white, n=36), rod((0, 1.17, 0.60), (0, 1.17, 0.675), 0.11, night, n=36)]
for z in (-0.22, 0.28):
    for k in (1, -1):
        parts += [box((k * 0.78, 0.60, z), (0.07, 0.36, 0.32), white, 0.025), box((k * 0.80, 0.60, z), (0.05, 0.27, 0.23), night, 0.015)]
for x, r in ((-0.72, 0.19), (-0.50, 0.14), (0.62, 0.17)):
    parts.append(ball((x, 0.10 + r * 0.75, 0.74), (r, r * 0.95, r), leaf if r > 0.15 else leaf2, 24, 16))
join("house", parts)

prof = smooth([(0.0, 0.20), (0.35, 0.42), (0.9, 0.86), (1.45, 1.06), (1.95, 0.97), (2.3, 0.66), (2.5, 0.30), (2.56, 0.02)], 36)
prof = [(r, y + 0.95) for y, r in prof]
parts = [lathe(prof, [coral, white, yellow], lambda k, i: 2 if 15 <= i <= 16 else (k // 6) % 2, 96, 0.035, 16),
         lathe([(0.19, 0.88), (0.24, 0.90), (0.24, 0.98), (0.19, 1.0)], yellow, n=48)]
parts += [box((0, 0.27, 0), (0.50, 0.44, 0.50), wicker, 0.09), box((0, 0.48, 0), (0.56, 0.09, 0.56), brown, 0.045), box((0, 0.10, 0), (0.44, 0.07, 0.44), brown, 0.03)]
for x in (-1, 1):
    for z in (-1, 1):
        parts.append(rod((x * 0.21, 0.48, z * 0.21), (x * 0.15, 0.95, z * 0.15), 0.014, brown, n=10))
join("balloon", parts)

parts = [lathe([(0.0, 0.0), (0.80, 0.0), (0.84, 0.04), (0.84, 0.10), (0.76, 0.16), (0.0, 0.16)], dark, n=72, bev=0.02),
         lathe([(0.70, 0.17), (0.71, 0.24)] + [(0.70 * math.cos(a * TAU / 80), 0.26 + 0.52 * math.sin(a * TAU / 80)) for a in range(0, 20)] + [(0.0, 0.78)], gold, n=72),
         rod((0, 0.76, 0), (0, 0.90, 0), 0.05, steel), ball((0, 0.92, 0), (0.15, 0.09, 0.15), coral)]
join("bell", parts)


def case(name, m):
    w, h, d, y = 0.92, 1.12, 0.46, 0.10
    parts = [box((0, y + h / 2, 0), (w, h, d), m, 0.13, 5), box((0, y + h / 2, 0), (w + 0.012, h + 0.012, 0.035), dark, 0.015, 2)]
    for k in (1, -1):
        for x in (-0.28, -0.14, 0.0, 0.14, 0.28):
            parts.append(box((x, y + h / 2, k * d / 2), (0.055, h - 0.30, 0.035), m, 0.016, 3))
        for x in (-0.33, 0.33):
            parts += [rod((x - 0.05, 0.075, k * 0.14), (x + 0.05, 0.075, k * 0.14), 0.075, dark, n=24), box((x, 0.12, k * 0.14), (0.15, 0.06, 0.13), dark, 0.02)]
    for x in (-0.17, 0.17):
        parts.append(rod((x, y + h - 0.02, 0), (x, y + h + 0.36, 0), 0.022, steel, n=14))
    parts += [box((0, y + h + 0.38, 0), (0.46, 0.075, 0.09), dark, 0.035), box((w / 2 + 0.03, y + h * 0.55, 0), (0.05, 0.34, 0.08), dark, 0.024)]
    parts.append(box((0.27, y + h * 0.78, d / 2 + 0.018), (0.19, 0.19, 0.02), white, 0.009, 2))
    join(name, parts)


for name, m in (("case-coral", coral), ("case-teal", teal), ("case-yellow", yellow)):
    case(name, m)

body = [(-1.15, 0.05, -0.02, 0.10), (-0.7, 0.16, -0.14, 0.17), (-0.1, 0.27, -0.25, 0.27), (0.45, 0.29, -0.28, 0.26), (0.85, 0.25, -0.24, 0.21), (1.0, 0.17, -0.17, 0.15)]
parts = [loft(smooth(body, 44), [yellow, coral], lambda z, a, y: 1 if z > 0.72 else 0, 48, 2.1),
         box((0, -0.05, 0.22), (2.9, 0.075, 0.55), coral, 0.036, 4), box((0, 0.03, -0.98), (1.0, 0.055, 0.32), coral, 0.026, 4),
         slab([(-1.18, 0.05), (-0.70, 0.12), (-0.98, 0.55), (-1.22, 0.55)], -0.03, 0.03, coral, 0.028),
         loft(smooth([(-0.25, 0.02, 0.18, 0.24), (0.0, 0.17, 0.12, 0.40), (0.28, 0.17, 0.12, 0.38), (0.50, 0.02, 0.16, 0.24)], 20), [night], lambda z, a, y: 0, 32, 2.0),
         ball((0, 0, 1.03), (0.085, 0.085, 0.10), dark, 24, 16)]
for k in (1, -1):
    parts += [box((k * 1.36, -0.05, 0.22), (0.20, 0.085, 0.555), white, 0.036, 4), rod((k * 0.22, -0.22, 0.45), (k * 0.36, -0.46, 0.45), 0.025, steel, n=12), rod((k * 0.31, -0.48, 0.45), (k * 0.43, -0.48, 0.45), 0.11, dark, n=28)]
join("plane", parts)
join("prop", [box((0, 0, 0.02), (0.10, 1.0, 0.03), wood, 0.014, 2)])

parts = [rod((0, 0, 0), (0, 0.75, 0), 0.075, wood, 0.05, n=16)]
for x, y, z, r, m in ((0, 1.12, 0, 0.50, leaf), (0.26, 0.92, 0.16, 0.32, leaf2), (-0.27, 0.95, 0.10, 0.33, leaf), (0.05, 1.42, 0.05, 0.33, leaf2)):
    parts.append(ball((x, y, z), (r, r * 0.95, r), m, 28, 18))
join("tree", parts)
join("pine", [rod((0, 0, 0), (0, 0.4, 0), 0.07, wood, n=14), lathe([(0.0, 0.28), (0.40, 0.30), (0.46, 0.42), (0.36, 0.95), (0.20, 1.5), (0.05, 1.86), (0.0, 1.9)], leaf, n=40)])
join("cloud", [ball(p, r, white, 32, 20) for p, r in (((0, 0, 0), (0.62, 0.50, 0.5)), ((0.58, -0.10, 0), (0.45, 0.36, 0.4)), ((-0.60, -0.12, 0), (0.42, 0.34, 0.4)), ((0.24, 0.24, -0.05), (0.42, 0.38, 0.4)))])

# The globe has a radius of 1. Longitude 0 faces +z and north is up.
CONTINENTS = [
    [(-168, 66), (-156, 71), (-128, 70), (-110, 68), (-95, 70), (-84, 69), (-94, 59), (-92, 56), (-82, 53), (-79, 51), (-77, 57), (-76, 62), (-66, 60), (-60, 55), (-56, 51), (-66, 49), (-61, 46), (-70, 43), (-75, 38), (-81, 31), (-80, 25), (-83, 29), (-90, 30), (-97, 27), (-97, 21), (-94, 18), (-88, 21), (-88, 16), (-83, 14), (-82, 9), (-77, 8), (-80, 6), (-86, 10), (-95, 14), (-105, 19), (-112, 28), (-115, 31), (-118, 34), (-124, 40), (-124, 48), (-134, 57), (-150, 60), (-160, 55), (-158, 59), (-165, 61)],
    [(-78, 8), (-72, 12), (-62, 10), (-51, 4), (-44, -2), (-35, -6), (-39, -14), (-41, -22), (-48, -27), (-54, -34), (-58, -38), (-65, -42), (-66, -47), (-68, -54), (-73, -52), (-75, -45), (-73, -37), (-71, -28), (-70, -18), (-76, -14), (-81, -5), (-80, 1)],
    [(-6, 35), (10, 37), (11, 33), (20, 31), (32, 31), (35, 27), (38, 19), (43, 12), (51, 11), (47, 4), (40, -3), (40, -11), (35, -20), (33, -26), (28, -33), (19, -34), (15, -27), (12, -17), (13, -8), (9, -1), (9, 4), (4, 6), (-8, 4), (-13, 8), (-17, 14), (-17, 21), (-10, 30)],
    [(-9, 43), (-9, 37), (-2, 37), (3, 42), (8, 44), (12, 42), (16, 38), (18, 40), (13, 45), (19, 42), (22, 37), (26, 41), (35, 36), (35, 31), (39, 21), (43, 13), (52, 16), (59, 22), (56, 26), (50, 30), (57, 26), (66, 25), (72, 21), (74, 15), (77, 8), (80, 13), (87, 21), (92, 22), (95, 16), (99, 9), (103, 2), (101, 12), (106, 9), (109, 13), (106, 20), (113, 22), (121, 28), (120, 35), (125, 39), (127, 35), (129, 38), (133, 43), (141, 52), (137, 54), (155, 59), (157, 51), (163, 60), (179, 64), (179, 69), (160, 70), (140, 73), (113, 74), (104, 77), (80, 73), (68, 69), (55, 69), (44, 67), (28, 71), (15, 68), (5, 61), (7, 58), (12, 58), (17, 61), (22, 65), (22, 60), (20, 55), (10, 54), (2, 51), (-4, 48), (-1, 45)],
    [(114, -22), (122, -18), (130, -12), (136, -12), (136, -16), (140, -17), (142, -11), (146, -19), (153, -26), (150, -37), (144, -39), (138, -35), (131, -31), (124, -33), (115, -34)],
    [(-44, 60), (-22, 70), (-20, 80), (-40, 83), (-60, 81), (-70, 77), (-54, 70)],
    [(-5, 50), (1, 52), (-2, 58), (-6, 58), (-4, 54)], [(131, 32), (136, 34), (141, 36), (144, 43), (140, 44), (138, 38), (132, 35)],
    [(44, -24), (47, -25), (50, -15), (45, -17)], [(109, 1), (117, 6), (118, 1), (115, -4), (110, -3)], [(95, 6), (106, -5), (103, -5)],
    [(131, -1), (141, -3), (150, -10), (142, -9)], [(173, -35), (178, -38), (171, -46), (167, -46)],
]


def on_land(lon, lat):
    if lat < -72:
        return True
    for c in CONTINENTS:
        inside = False
        for (x0, y0), (x1, y1) in zip(c, c[1:] + c[:1]):
            if (y0 > lat) != (y1 > lat) and lon < (x1 - x0) * (lat - y0) / (y1 - y0) + x0:
                inside = not inside
        if inside:
            return True
    return False


bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=7, radius=1.0)
sea = []
for f in bm.faces:
    c = f.calc_center_median().normalized()  # Blender axes: deck (x, y, z) is (x, z, -y) here
    if not on_land(math.degrees(math.atan2(c.x, -c.y)), math.degrees(math.asin(c.z))):
        sea.append(f)
bmesh.ops.delete(bm, geom=sea, context="FACES")
for _ in range(6):
    edge = [v for v in bm.verts if v.is_boundary]
    bmesh.ops.smooth_vert(bm, verts=edge, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
rim = [e for e in bm.edges if e.is_boundary]
low = bmesh.ops.extrude_edge_only(bm, edges=rim)["geom"]
lows = {v for v in low if isinstance(v, bmesh.types.BMVert)}
for v in bm.verts:
    v.co = v.co.normalized() * (0.985 if v in lows else 1.028)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
ground = obj(bm, [land, ice])
for p in ground.data.polygons:
    if abs(p.center.normalized().z) > 0.93:
        p.material_index = 1
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1.0)
join("globe", [obj(bm, ocean), ground])
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0)
pits = [(Vector((math.sin(i * 2.4) * math.sqrt(1 - z * z), math.cos(i * 2.4) * math.sqrt(1 - z * z), z)), 0.12 + 0.17 * ((i * 37) % 10) / 10) for i, z in ((i, 1 - 2 * (i + 0.5) / 26) for i in range(26))]
for v in bm.verts:
    d = v.co.normalized()
    k = 1.0
    for at, r in pits:
        q = math.acos(max(-1, min(1, d.dot(at)))) / r
        k -= 0.06 * (1 - q * q) * r / 0.2 if q < 1 else 0
        k += 0.012 * max(0, 1 - abs(q - 1.12) / 0.2)
    v.co = d * k
join("moon", [obj(bm, rock)])
save("icons")

# ------------------------------------------------------------------------------------------------- Rides

# Carousel. Its deck is at y = 0.5 and it turns about the y axis.
parts = [lathe([(0, 0), (3.55, 0), (3.60, 0.04), (3.60, 0.18), (3.5, 0.22), (0, 0.22)], white, n=96, bev=0.03),
         lathe([(0, 0.22), (3.35, 0.22), (3.38, 0.26), (3.38, 0.44), (3.35, 0.48), (0, 0.48)], coral, n=96, bev=0.02),
         lathe([(3.10, 0.44), (3.42, 0.44), (3.42, 0.50), (3.40, 0.52), (3.10, 0.52)], gold, n=96),
         lathe([(0, 0.44), (3.2, 0.44), (3.2, 0.50), (0, 0.50)], [maple, cream], lambda k, i: (k // 4) % 2, 96)]
for i in range(24):
    a = TAU * i / 24
    parts.append(ball((3.40 * math.sin(a), 0.35, 3.40 * math.cos(a)), (0.055, 0.055, 0.055), bulb, 14, 10))
join("carousel-deck", parts)
parts = [lathe([(0.62, 0.5), (0.62, 0.66), (0.50, 0.74), (0.46, 0.9), (0.46, 3.3), (0.56, 3.5), (0.66, 3.62), (0.66, 3.75)], [white, coral], lambda k, i: 1 if i == 3 and (k // 4) % 2 else 0, 64)]
gore = lambda k, i: (k // 3) % 2
parts += [lathe([(3.62, 3.70), (2.75, 4.12), (1.70, 4.55), (0.75, 5.0), (0.32, 5.3), (0.16, 5.42)], [coral, white], gore, 96),
          lathe([(3.55, 3.66), (3.0, 3.72), (0.6, 3.72)], cream, n=96), lathe([(0.12, 5.38), (0.24, 5.42), (0.24, 5.48), (0.10, 5.54), (0, 5.54)], gold, n=40), ball((0, 5.68, 0), (0.17, 0.17, 0.17), gold)]
bm = bmesh.new()  # The valance hangs in scallops, one to a gore.
n, rows = 384, []
for k in range(n):
    a = TAU * k / n
    drop = 0.26 + 0.20 * abs(math.sin(a * 16))
    rows.append([bm.verts.new(V(math.sin(a) * r, y, math.cos(a) * r)) for r, y in ((3.60, 3.76), (3.68, 3.74), (3.68, 3.74 - drop), (3.62, 3.74 - drop))])
for k in range(n):
    for i in range(4):
        f = bm.faces.new((rows[k][i], rows[(k + 1) % n][i], rows[(k + 1) % n][(i + 1) % 4], rows[k][(i + 1) % 4]))
        f.material_index = (k // 12) % 2
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
parts.append(bevel(obj(bm, [coral, white]), 0.008, 1, 60))
for i in range(32):
    a = TAU * (i + 0.5) / 32
    parts.append(ball((3.70 * math.sin(a), 3.62, 3.70 * math.cos(a)), (0.05, 0.05, 0.05), bulb, 14, 10))
join("carousel-top", parts)
join("pole", [rod((0, 0.5, 0), (0, 3.72, 0), 0.045, gold, n=20)])

# Ferris wheel. It turns about the z axis through the origin of its rim, and cabins hang RIM from there.
RIM, parts = 5.0, []
for k in (1, -1):
    for r, t in ((RIM, 0.085), (RIM * 0.62, 0.05)):
        parts.append(spin([(r + t * math.cos(a * TAU / 12), k * 0.62 + t * math.sin(a * TAU / 12)) for a in range(12)], coral if r == RIM else yellow, 120, "z"))
    for i in range(10):
        a = TAU * i / 10
        parts.append(rod((0.3 * math.sin(a), 0.3 * math.cos(a), k * 0.62), (RIM * math.sin(a), RIM * math.cos(a), k * 0.62), 0.045, steel, n=12))
        for j in (1, -1):
            b = a + j * TAU / 20
            parts.append(rod((RIM * 0.62 * math.sin(b), RIM * 0.62 * math.cos(b), k * 0.62), (RIM * math.sin(a), RIM * math.cos(a), k * 0.62), 0.025, coral, n=10))
    for i in range(30):
        a = TAU * i / 30
        parts.append(ball((RIM * math.sin(a), RIM * math.cos(a), k * 0.72), (0.065, 0.065, 0.065), bulb, 12, 8))
    parts += [rod((0, 0, k * 0.50), (0, 0, k * 0.78), 0.52, coral, n=56, r=0.05), rod((0, 0, k * 0.76), (0, 0, k * 0.84), 0.28, gold, n=40, r=0.03)]
for i in range(10):
    a = TAU * i / 10
    parts.append(rod((RIM * math.sin(a), RIM * math.cos(a), -0.66), (RIM * math.sin(a), RIM * math.cos(a), 0.66), 0.06, gold, n=16))
join("wheel", parts)
parts = [rod((0, 0, -1.15), (0, 0, 1.15), 0.16, steel, n=28)]  # The axle is at the origin and the ground at y = -6.4.
for k in (1, -1):
    for j in (1, -1):
        parts.append(rod((j * 0.05, 0, k * 1.0), (j * 2.5, -6.3, k * 1.35), 0.13, teal, n=22))
    parts += [rod((-1.55, -3.9, k * 1.22), (1.55, -3.9, k * 1.22), 0.08, teal, n=18), rod((0, 0, k * 0.90), (0, 0, k * 1.2), 0.30, coral, n=40, r=0.04)]
parts += [box((0, -6.3, 0), (6.6, 0.2, 4.0), white, 0.09), box((0, -6.14, 0), (6.2, 0.14, 3.6), coral, 0.06)]
join("wheel-stand", parts)


def cabin(name, m):
    """Hangs from the origin."""
    parts = [lathe([(0, -1.42), (0.30, -1.42), (0.47, -1.32), (0.54, -1.10), (0.54, -0.92), (0.50, -0.92), (0.44, -1.1), (0, -1.1)], m, n=48),
             lathe([(0.515, -0.95), (0.57, -0.93), (0.57, -0.87), (0.515, -0.85), (0.48, -0.90)], white, n=48),
             lathe([(0.60, -0.36), (0.42, -0.22), (0.20, -0.12), (0, -0.09)], [m, white], lambda k, i: (k // 6) % 2, 48), lathe([(0, -0.34), (0.60, -0.36)], cream, n=48),
             rod((0, -0.14, 0), (0, 0, 0), 0.04, steel, n=12)]
    for i in range(4):
        a = TAU * (i + 0.5) / 4
        parts.append(rod((0.48 * math.sin(a), -0.92, 0.48 * math.cos(a)), (0.48 * math.sin(a), -0.32, 0.48 * math.cos(a)), 0.022, steel, n=10))
    join(name, parts)


for name, m in (("cabin-coral", coral), ("cabin-teal", teal), ("cabin-yellow", yellow), ("cabin-blue", blue)):
    cabin(name, m)

# A small car, 2.3 m long, on wheels of radius 0.27. The paint is coral.
WR = 0.27
hull = [(-1.10, 0.30), (-1.16, 0.52), (-1.08, 0.72), (-0.95, 0.80), (0.42, 0.80), (0.98, 0.70), (1.14, 0.56), (1.16, 0.32), (1.05, 0.22), (-1.0, 0.22)]
roof = [(-1.0, 0.74), (-0.86, 1.18), (-0.70, 1.27), (0.05, 1.27), (0.20, 1.20), (0.62, 0.74)]
parts = [slab(hull, -0.56, 0.56, coral, 0.12, 6), slab(roof, -0.47, 0.47, coral, 0.10, 6)]
parts += [slab([(-0.72, 0.80), (-0.66, 1.13), (-0.28, 1.13), (-0.28, 0.80)], -0.485, 0.485, night, 0.03, 3), slab([(-0.18, 0.80), (-0.18, 1.13), (0.07, 1.13), (0.34, 0.80)], -0.485, 0.485, night, 0.03, 3)]
wind = Matrix.Rotation(-math.atan2(0.44, 0.40), 3, "X")
parts += [box((0, 0.985, 0.435), (0.76, 0.045, 0.46), night, 0.02, 3, Matrix.Rotation(-math.atan2(0.46, 0.42), 3, "X")), box((0, 0.985, -0.935), (0.72, 0.045, 0.36), night, 0.02, 3, Matrix.Rotation(math.atan2(0.44, 0.14), 3, "X"))]
for k in (1, -1):
    parts += [ball((k * 0.36, 0.56, 1.12), (0.10, 0.10, 0.06), bulb, 24, 14), box((k * 0.40, 0.58, -1.13), (0.16, 0.12, 0.06), yellow, 0.025), box((k * 0.60, 0.84, 0.30), (0.13, 0.10, 0.06), coral, 0.03)]
    for z in (0.68, -0.68):
        parts.append(rod((k * 0.45, WR + 0.02, z), (k * 0.575, WR + 0.02, z), WR + 0.075, dark, n=40, r=0.02))
parts += [box((0, 0.30, 1.13), (0.98, 0.14, 0.12), white, 0.05), box((0, 0.30, -1.13), (0.98, 0.14, 0.12), white, 0.05)]
for x in (-0.3, 0.3):
    parts.append(rod((x, 1.31, -0.62), (x, 1.31, 0.02), 0.025, steel, n=12))
parts += [move(o, (0, 1.30, -0.30)) for o in (box((-0.05, 0.13, 0), (0.62, 0.22, 0.42), wood, 0.05), box((-0.22, 0.13, 0), (0.05, 0.235, 0.435), brown, 0.01), box((0.12, 0.13, 0), (0.05, 0.235, 0.435), brown, 0.01))]
join("car", parts)
parts = [spin([(WR - 0.02, -0.10), (WR, -0.06), (WR, 0.06), (WR - 0.02, 0.10), (WR - 0.09, 0.105), (0.05, 0.08), (0.05, -0.08), (WR - 0.09, -0.105)], dark, 40)]
for k in (1, -1):
    parts.append(rod((k * 0.07, 0, 0), (k * 0.112, 0, 0), WR - 0.095, white, n=32))
    for i in range(5):
        a = TAU * i / 5
        parts.append(rod((k * 0.10, 0.095 * math.cos(a), 0.095 * math.sin(a)), (k * 0.118, 0.095 * math.cos(a), 0.095 * math.sin(a)), 0.024, dark, n=12))
join("tyre", parts)

# A baggage carousel. Its top is at y = 0.6 and its radius is 3.1.
parts = [lathe([(0, 0), (3.0, 0), (3.0, 0.42), (0, 0.42)], white, n=96, bev=0.03)]
join("belt-base", parts)
parts = [lathe([(0, 0.42), (3.18, 0.42), (3.24, 0.47), (3.24, 0.56), (3.18, 0.60), (3.08, 0.60), (3.08, 0.58), (0, 0.58)], [rubber, steel], lambda k, i: 1 if 1 <= i <= 4 else 0, 120)]
for i in range(18):  # Overlapping plates, so that it can be seen turning.
    a = TAU * i / 18
    bm = bmesh.new()
    top, steps = [], 10
    for s in range(steps + 1):
        r = 0.62 + (3.07 - 0.62) * s / steps
        top.append((r, a + 0.32 * (s / steps) ** 1.5))
    for s in range(steps, -1, -1):
        r = 0.62 + (3.07 - 0.62) * s / steps
        top.append((r, a + 0.32 * (s / steps) ** 1.5 + TAU / 18 - 0.035 / r))
    vs = [[bm.verts.new(V(r * math.sin(b), y, r * math.cos(b))) for r, b in top] for y in (0.56, 0.60)]
    bm.faces.new(vs[0]); bm.faces.new(list(reversed(vs[1])))
    for j in range(len(top)):
        q = (j + 1) % len(top)
        bm.faces.new((vs[0][j], vs[0][q], vs[1][q], vs[1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts.append(bevel(obj(bm, rubber if i % 2 else dark), 0.008, 2, 50))
parts.append(lathe([(0.60, 0.58), (0.60, 0.66), (0.52, 0.74), (0, 0.76)], yellow, n=64))
join("belt", parts)

# The coaster's cart. It stands on the rail at the origin.
parts = [slab([(-0.62, 0.20), (-0.70, 0.62), (-0.60, 0.70), (-0.50, 0.44), (0.30, 0.40), (0.42, 0.62), (0.62, 0.58), (0.80, 0.34), (0.78, 0.18)], -0.36, 0.36, yellow, 0.06, 5)]
for z in (-0.42, 0.45):
    for k in (1, -1):
        parts.append(rod((k * 0.30, 0.11, z), (k * 0.40, 0.11, z), 0.11, dark, n=28))
o = [box((0, 0.76, -0.12), (0.52, 0.62, 0.36), coral, 0.08, 4), box((0, 0.76, -0.12), (0.53, 0.63, 0.03), dark, 0.01, 2), box((0, 1.12, -0.12), (0.20, 0.07, 0.06), dark, 0.025)]
for k in (1, -1):
    for x in (-0.13, 0.0, 0.13):
        o.append(box((x, 0.76, -0.12 + k * 0.18), (0.04, 0.42, 0.03), coral, 0.012, 2))
join("cart", parts + o)
join("post", [lathe([(0, 0), (0.62, 0), (0.62, 0.10), (0.20, 0.18), (0.10, 0.30), (0.09, 1.52), (0, 1.55)], teal, n=48, bev=0.02), ball((0, 1.60, 0), (0.17, 0.17, 0.17), gold)])
save("rides")
