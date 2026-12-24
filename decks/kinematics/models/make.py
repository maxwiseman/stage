"""Makes this deck's 3D models. Run it with Blender after changing anything here:

    blender --background --factory-startup --python decks/kinematics/models/make.py

Every top-level object in a file is a part the deck can place by name. Sizes are metres, and coordinates
are written the way the deck uses them: x to the left, y up, z forwards.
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


red = mat("paint", 0xF03A1E, 0.32, coat=1.0)
cream = mat("cream", 0xFFF3DC, 0.35, coat=0.8)
dark = mat("dark", 0x1B2029, 0.6)
tyre = mat("tyre", 0x17191E, 0.85)
chrome = mat("chrome", 0xE8EDF2, 0.16, 1.0)
steel = mat("steel", 0x8C97A6, 0.38, 0.85)
glass = mat("glass", 0x12304A, 0.04, coat=1.0)
yellow = mat("yellow", 0xFFC21A, 0.4, coat=0.5)
navy = mat("navy", 0x1D3557, 0.45, coat=0.3)
wood = mat("wood", 0xC98A4A, 0.75)

# ------------------------------------------------------------------------------------------------- Car
# A salt-flat streamliner, 6 m long. Its middle is at z = 0 and its wheels stand on y = 0.

WR = 0.42
FRONT, REAR = 1.75, -1.55


def car(name, paint):
    hull = smooth([(-3.0, 0.03, 0.62, 0.72), (-2.5, 0.20, 0.42, 0.92), (-1.7, 0.42, 0.25, 1.06), (-0.7, 0.56, 0.18, 1.12), (0.4, 0.60, 0.17, 1.06),
                   (1.4, 0.55, 0.18, 0.93), (2.2, 0.43, 0.20, 0.78), (2.75, 0.26, 0.26, 0.62), (3.0, 0.08, 0.36, 0.50)], 90)
    parts = [loft(hull, [paint, cream], lambda z, a, y: 1 if 0.50 < y < 0.60 and -2.6 < z < 1.9 else 0)]
    # Cockpit: a long teardrop of dark glass with a fairing behind it.
    parts.append(loft(smooth([(-1.75, 0.03, 0.9, 1.04), (-1.1, 0.22, 0.9, 1.34), (-0.5, 0.31, 0.9, 1.50), (0.0, 0.32, 0.9, 1.50), (0.6, 0.24, 0.9, 1.26), (1.1, 0.04, 0.9, 1.00)], 50),
                      [paint, glass], lambda z, a, y: 1 if z > -0.42 and y > 1.08 else 0, 48, 2.2))
    # Tail fin.
    parts.append(slab([(-2.95, 0.66), (-1.45, 1.02), (-2.35, 1.86), (-2.62, 1.96), (-3.10, 1.96), (-3.16, 1.86)], -0.05, 0.05, paint, 0.035))
    for k in (1, -1):
        parts.append(slab([(-2.60, 1.42), (-2.18, 1.42), (-2.44, 1.70), (-2.80, 1.70)], k * 0.045, k * 0.062, cream, 0.006, 1))
        # Wheel pods, open at the bottom where the wheel shows.
        for z in (FRONT, REAR):
            pod = loft(smooth([(z - 1.05, 0.02, 0.50, 0.56), (z - 0.6, 0.15, 0.36, 0.84), (z, 0.20, 0.32, 0.97), (z + 0.5, 0.17, 0.34, 0.86), (z + 0.85, 0.03, 0.46, 0.60)], 36),
                       [paint, cream], lambda q, a, y: 0, 36, 2.4)
            for v in pod.data.vertices:
                v.co.x += k * 0.88
            parts.append(pod)
            parts.append(rod((k * 0.45, WR, z), (k * 0.85, WR, z), 0.07, steel))
        # The number, on a white disc.
        parts.append(rod((k * 0.50, 0.80, -0.55), (k * 0.585, 0.80, -0.55), 0.27, cream, n=48))
        parts.append(box((k * 0.592, 0.80, -0.55), (0.02, 0.32, 0.075), dark, 0.008, 1))
        parts.append(rod((k * 0.20, 0.60, -2.65), (k * 0.20, 0.60, -2.95), 0.075, chrome))
        parts.append(rod((k * 0.20, 0.60, -2.94), (k * 0.20, 0.60, -2.955), 0.055, dark))
    parts.append(ball((0, 0.43, 2.82), (0.15, 0.085, 0.20), dark))
    join(name, parts)


car("red", red)
car("blue", mat("blue paint", 0x1F6FE0, 0.32, coat=1.0))

W = 0.13
parts = [spin([(WR - 0.02, -W * 0.7), (WR, -W * 0.4), (WR, W * 0.4), (WR - 0.02, W * 0.7), (WR - 0.08, W), (WR - 0.13, W), (WR - 0.13, -W), (WR - 0.08, -W)], tyre)]
for k in (1, -1):
    parts.append(spin([(0.06, k * 0.09), (0.25, k * 0.115), (WR - 0.125, k * 0.125), (WR - 0.125, k * 0.04), (0.06, k * 0.04)], chrome))
    for i in range(5):  # Dark spots, so that it can be seen turning.
        a = TAU * i / 5
        parts.append(rod((k * 0.09, math.cos(a) * 0.17, math.sin(a) * 0.17), (k * 0.118, math.cos(a) * 0.17, math.sin(a) * 0.17), 0.045, dark, n=16))
    parts.append(ball((k * 0.10, 0, 0), (0.05, 0.06, 0.06), red, 20, 12))
join("wheel", parts)
save("car")

# --------------------------------------------------------------------------------------------- Launcher
# The barrel turns about the origin and points along +z. The ball starts at the origin too, so every flight
# begins and ends at the same height, which the equations on the slides assume.

BR = 0.62
parts = [spin([(BR, -0.5), (BR, 2.2), (BR + 0.16, 2.2), (BR + 0.16, 2.05), (BR + 0.10, 1.98), (BR + 0.10, -0.5)], navy, axis="z")]
for z in (0.35, 1.25):
    parts.append(spin([(BR + 0.08, z - 0.10), (BR + 0.16, z - 0.08), (BR + 0.16, z + 0.08), (BR + 0.08, z + 0.10)], yellow, axis="z"))
parts.append(ball((0, 0, -0.55), (BR + 0.10, BR + 0.10, 0.45), navy))
parts.append(rod((0, 0, -0.95), (0, 0, -1.22), 0.14, steel))
for k in (1, -1):
    parts.append(rod((k * 0.6, 0, 0), (k * 1.02, 0, 0), 0.19, steel))
join("barrel", parts)

parts = []
for k in (1, -1):
    parts.append(slab([(-0.95, -0.85), (0.95, -0.85), (0.24, 0.16), (0.0, 0.27), (-0.24, 0.16)], k * 0.84, k * 1.0, yellow, 0.05))
    parts.append(rod((k * 1.0, 0, 0), (k * 1.06, 0, 0), 0.24, dark, n=36))
parts.append(box((0, -0.80, 0), (2.5, 0.20, 2.5), dark, 0.05))
join("cradle", parts)
save("launcher")

# ------------------------------------------------------------------------------------------- Small things

parts = [rod((0, 0, 0), (0, 1.75, 0), 0.035, cream, n=14), ball((0, 1.78, 0), (0.06, 0.06, 0.06), cream, 16, 10)]
bm = bmesh.new()  # A pennant that flies backwards, with a ripple in it.
rows = []
for i in range(13):
    t = i / 12
    x = 0.10 * math.sin(t * 5.0) * t
    h = 0.33 * (1 - t) + 0.02
    rows.append([[bm.verts.new(V(x + s, 1.42 + h, -t * 1.15)), bm.verts.new(V(x + s, 1.42 - h, -t * 1.15))] for s in (0.012, -0.012)])
for a, b in zip(rows, rows[1:]):
    bm.faces.new((a[0][0], a[0][1], b[0][1], b[0][0]))
    bm.faces.new((a[1][1], a[1][0], b[1][0], b[1][1]))
    for e in (0, 1):
        bm.faces.new((a[0][e], b[0][e], b[1][e], a[1][e]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
parts.append(obj(bm, yellow))
join("flag", parts)

# A drop tower. Its platform is 20 m up and the balls start at z = 0, off its front edge.
H = 20.0
parts = []
legs = [(x, z) for x in (-0.9, 0.9) for z in (-2.9, -1.1)]
for x, z in legs:
    parts.append(rod((x, 0, z), (x, H - 0.8, z), 0.09, steel, n=12))
n = 8
for i in range(n + 1):
    y = min(i * (H - 0.8) / n, H - 0.8)
    for a, b in ((0, 1), (2, 3), (0, 2), (1, 3)):
        parts.append(rod((legs[a][0], y, legs[a][1]), (legs[b][0], y, legs[b][1]), 0.05, steel, n=8))
        if i < n:
            y2 = y + (H - 0.8) / n
            p, q = (a, b) if i % 2 else (b, a)
            parts.append(rod((legs[p][0], y, legs[p][1]), (legs[q][0], y2, legs[q][1]), 0.035, steel, n=8))
parts.append(box((0, H - 0.72, -1.75), (2.6, 0.16, 3.1), yellow, 0.04))
join("tower", parts)

# A target: a bowl of rings facing up, 3 m across.
parts = []
for i, (r, m) in enumerate(((1.75, red), (1.25, cream), (0.75, red), (0.32, yellow))):
    parts.append(rod((0, 0.02, 0), (0, 0.16 + i * 0.05, 0), r, m, n=64))
join("target", parts)

# A jump ramp that rises 3 m over 9 m along +z.
outline = [(0, 0)] + [(9 * i / 24, 3 * (i / 24) ** 1.6) for i in range(1, 25)] + [(9, 0)]
parts = [slab(outline, -1.7, 1.7, cream, 0.03, 2)]
for k in (1, -1):
    parts.append(slab([(z, y + 0.05) for z, y in outline[1:-1]] + [(z, y - 0.22) for z, y in reversed(outline[6:-1])], k * 1.62, k * 1.82, red, 0.02, 2))
join("ramp", parts)
save("things")
