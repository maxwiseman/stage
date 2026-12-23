#include <metal_stdlib>
using namespace metal;

// ---------------------------------------------------------------- shared math

constant float PI = 3.14159265;

static float3 to_linear(float3 c) { return select(c / 12.92, pow((c + 0.055) / 1.055, 2.4), c > 0.04045); }
static float3 to_srgb(float3 c) { return select(c * 12.92, 1.055 * pow(max(c, 0.0), 1.0 / 2.4) - 0.055, c > 0.0031308); }
static float ign(float2 p) { return fract(52.9829189 * fract(dot(p, float2(0.06711056, 0.00583715)))); }

struct Full { float4 pos [[position]]; float2 uv; };

vertex Full vs_full(uint id [[vertex_id]]) {
    float2 p = float2((id << 1) & 2, id & 2);
    Full o;
    o.pos = float4(p * 2.0 - 1.0, 0, 1);
    o.uv = float2(p.x, 1.0 - p.y);
    return o;
}

constexpr sampler s_linear(filter::linear, mip_filter::linear, address::clamp_to_edge, max_anisotropy(8));

// ------------------------------------------------------------------ 2D shapes

struct Quad2 {
    float4 m;      // 2x2 matrix, columns packed a b c d
    float4 place;  // tx ty w h
    float4 c0;
    float4 c1;
    float4 edge;   // border colour
    float4 p;      // kind, radius, border width, softness
    float4 q;      // gradient angle | arc start, sweep, thickness
};

struct V2 {
    float4 pos [[position]];
    float2 local;
    float2 uv;
    uint id [[flat]];
};

vertex V2 vs_quad(uint vid [[vertex_id]], uint iid [[instance_id]],
                  const device Quad2 *quads [[buffer(0)]], constant float4 &view [[buffer(1)]]) {
    const device Quad2 &q = quads[iid];
    float2 corner = float2(vid & 1, vid >> 1) * 2.0 - 1.0;
    float grow = q.p.x == 3.0 || q.p.x == 4.0 ? 0.0 : q.p.w * 2.0 + 2.0;
    float2 local = corner * (q.place.zw * 0.5 + grow);
    float2 world = q.m.xy * local.x + q.m.zw * local.y + q.place.xy;
    V2 o;
    o.pos = float4(world.x / view.x * 2.0 - 1.0, 1.0 - world.y / view.y * 2.0, 0, 1);
    o.local = local;
    o.uv = corner * 0.5 + 0.5;
    o.id = iid;
    return o;
}

static float sd_round(float2 p, float2 b, float r) {
    float2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

fragment float4 fs_quad(V2 in [[stage_in]], const device Quad2 *quads [[buffer(0)]],
                        texture2d<float> tex [[texture(0)]]) {
    const device Quad2 &q = quads[in.id];
    int kind = int(q.p.x);
    float2 half_size = q.place.zw * 0.5;
    if (kind == 3) {
        float4 t = tex.sample(s_linear, in.uv);
        return q.q.x > 0.5 ? t * q.c0.a : float4(q.c0.rgb, q.c0.a) * t.a;
    }
    if (kind == 2) {
        float2 p = in.local;
        float r = half_size.x - q.q.z * 0.5;
        float ang = atan2(p.x, -p.y) - q.q.x;
        ang = ang - floor(ang / (2 * PI)) * 2 * PI;
        float sweep = q.q.y;
        float d;
        if (ang <= sweep || sweep >= 2 * PI - 1e-3) {
            d = abs(length(p) - r) - q.q.z * 0.5;
        } else {
            float2 a = r * float2(sin(q.q.x), -cos(q.q.x));
            float2 b = r * float2(sin(q.q.x + sweep), -cos(q.q.x + sweep));
            d = min(length(p - a), length(p - b)) - q.q.z * 0.5;
        }
        return q.c0 * saturate(0.5 - d / (fwidth(d) + 1e-5));
    }
    float d = sd_round(in.local, half_size, min(q.p.y, min(half_size.x, half_size.y)));
    float soft = q.p.w;
    if (soft > 0.0) return q.c0 * smoothstep(soft, -soft, d);
    float aa = fwidth(d) + 1e-5;
    float cover = saturate(0.5 - d / aa); // exact for straight edges, so full-screen fills have no seam
    if (kind == 4) {
        float4 t = tex.sample(s_linear, in.uv);
        return t * (cover * q.c0.a);
    }
    float2 dir = float2(cos(q.q.x), sin(q.q.x));
    float span = abs(dir.x) * half_size.x + abs(dir.y) * half_size.y;
    float g = clamp(dot(in.local, dir) / max(span, 1e-4) * 0.5 + 0.5, 0.0, 1.0);
    float4 fill = mix(q.c0, q.c1, g);
    if (q.p.z > 0.0) {
        float inner = saturate(0.5 - (d + q.p.z) / aa);
        fill = mix(q.edge + fill * (1.0 - q.edge.a), fill, inner);
    }
    fill += (ign(in.pos.xy) - 0.5) / 255.0 * fill.a;
    return fill * cover;
}

struct Tri2 { packed_float2 pos; packed_float4 col; };
struct VT { float4 pos [[position]]; float4 col; };

vertex VT vs_tri(uint vid [[vertex_id]], const device Tri2 *v [[buffer(0)]], constant float4 &view [[buffer(1)]]) {
    VT o;
    float2 p = v[vid].pos;
    o.pos = float4(p.x / view.x * 2.0 - 1.0, 1.0 - p.y / view.y * 2.0, 0, 1);
    o.col = float4(v[vid].col);
    return o;
}
fragment float4 fs_tri(VT in [[stage_in]]) { return in.col; }

// ------------------------------------------------------------------ 3D scenes

struct Scene3 {
    float4x4 view_proj;
    float4x4 inv_view_proj;
    float4x4 sun_proj;
    float4x4 far_proj; // a wider, coarser shadow map around the first
    float4 eye;        // xyz, seconds
    float4 sun_dir;    // xyz towards the sun, shadow texel in world units
    float4 sun_col;    // linear rgb, how much shadows widen per unit of distance
    float4 sky;        // linear rgb, ambient strength
    float4 horizon;    // linear rgb, fog density
    float4 ground;     // linear rgb, light count
    float4 view_size;  // pixels, 1 / pixels
    float4 params;     // near, far, ao radius, ao strength
    float4 lens;       // blur in pixels far away, distance in focus, how far ground patterns are moved along z
};

struct Inst3 {
    float4 r0, r1, r2; // rows of the 3x4 world matrix
    float4 col;        // linear rgb, alpha
    float4 mat;        // rough, metal, emissive, flags
    float4 more;       // mottle, translucency, lacquer, and which cameras miss it
};

struct Light3 { float4 pos; float4 col; };
struct Vert3 { packed_float3 pos; packed_float3 nrm; };
struct Skin3 { packed_float2 uv; packed_uchar4 col; }; // only models have these
constant bool has_skin [[function_constant(0)]];

// Instance flags.
constant int UNSHADED = 2, UNFOGGED = 4, LAWN = 16;

static float hash1(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
static float4 hash4(float2 p) {
    float4 q = float4(dot(p, float2(127.1, 311.7)), dot(p, float2(269.5, 183.3)), dot(p, float2(419.2, 371.9)), dot(p, float2(97.3, 157.1)));
    return fract(sin(q) * 43758.5453);
}
static float vnoise(float2 p) {
    float2 i = floor(p), f = p - i;
    f = f * f * (3 - 2 * f);
    return mix(mix(hash1(i), hash1(i + float2(1, 0)), f.x), mix(hash1(i + float2(0, 1)), hash1(i + 1), f.x), f.y);
}
// How much darker bare lawn is than blades in the sun. Close up it shows between them; far off it stands in for them.
static float lawn_shade(float dist) { return mix(0.55, 0.92, smoothstep(6.0, 40.0, dist)); }
// Patches of lighter and darker grass, shared by the ground and the blades so that they match.
static float3 lawn(float3 c, float2 p) {
    float broad = vnoise(p * 0.045) * 0.6 + vnoise(p * 0.17 + 7.0) * 0.4, fine = vnoise(p * 1.3);
    float k = broad * 0.75 + fine * 0.25;
    return c * mix(float3(0.72, 0.80, 0.70), float3(1.30, 1.14, 0.98), k);
}

struct V3 {
    float4 pos [[position]];
    float3 world;
    float3 nrm;
    float2 uv;
    float3 tint;
    uint id [[flat]];
};

static float3 apply(const device Inst3 &i, float3 p) {
    return float3(dot(i.r0.xyz, p) + i.r0.w, dot(i.r1.xyz, p) + i.r1.w, dot(i.r2.xyz, p) + i.r2.w);
}

static float3 apply_normal(const device Inst3 &i, float3 n) {
    // The cofactor matrix keeps normals right under non-uniform scale.
    float3 a = i.r0.xyz, b = i.r1.xyz, c = i.r2.xyz;
    float3x3 cof = float3x3(cross(b, c), cross(c, a), cross(a, b));
    float3 r = float3(dot(cof[0], n), dot(cof[1], n), dot(cof[2], n));
    float det = dot(a, cross(b, c));
    return normalize(r * (det < 0 ? -1.0 : 1.0));
}

vertex V3 vs_mesh(uint vid [[vertex_id]], uint iid [[instance_id]], const device Vert3 *verts [[buffer(0)]],
                  const device Inst3 *inst [[buffer(1)]], constant Scene3 &sc [[buffer(2)]],
                  const device Skin3 *skin [[buffer(4), function_constant(has_skin)]]) {
    V3 o;
    float3 w = apply(inst[iid], float3(verts[vid].pos));
    o.pos = sc.view_proj * float4(w, 1);
    o.world = w;
    o.nrm = apply_normal(inst[iid], float3(verts[vid].nrm));
    o.uv = has_skin ? float2(skin[vid].uv) : float2(0);
    o.tint = has_skin ? float3(uchar4(skin[vid].col).rgb) / 255.0 : float3(1);
    o.tint *= o.tint; // stored as square roots, to keep dark colours smooth
    o.id = iid;
    return o;
}

vertex float4 vs_depth(uint vid [[vertex_id]], uint iid [[instance_id]], const device Vert3 *verts [[buffer(0)]],
                       const device Inst3 *inst [[buffer(1)]], constant Scene3 &sc [[buffer(2)]]) {
    return sc.view_proj * float4(apply(inst[iid], float3(verts[vid].pos)), 1);
}

vertex float4 vs_far_shadow(uint vid [[vertex_id]], uint iid [[instance_id]], const device Vert3 *verts [[buffer(0)]],
                            const device Inst3 *inst [[buffer(1)]], constant Scene3 &sc [[buffer(2)]]) {
    return sc.far_proj * float4(apply(inst[iid], float3(verts[vid].pos)), 1);
}

// Where grass must not grow, seen from above: x and z of the middle, and half the width.
vertex float4 vs_bare(uint vid [[vertex_id]], uint iid [[instance_id]], const device Vert3 *verts [[buffer(0)]],
                      const device Inst3 *inst [[buffer(1)]], constant float4 &area [[buffer(2)]]) {
    float3 w = apply(inst[iid], float3(verts[vid].pos));
    return float4((w.x - area.x) / area.z, (w.z - area.y) / area.z, 0.5, 1);
}
fragment float fs_bare() { return 1.0; }

vertex float4 vs_shadow(uint vid [[vertex_id]], uint iid [[instance_id]], const device Vert3 *verts [[buffer(0)]],
                        const device Inst3 *inst [[buffer(1)]], constant Scene3 &sc [[buffer(2)]]) {
    return sc.sun_proj * float4(apply(inst[iid], float3(verts[vid].pos)), 1);
}

static float3 sky_at(constant Scene3 &sc, float3 d, float rough) {
    float soft = mix(0.04, 0.9, rough);
    float up = smoothstep(-soft * 0.5, 1.0, d.y + 0.0);
    // Paler than the sky that is drawn, as if it had clouds in it: pure blue turns gold and skin green.
    float3 c = mix(sc.horizon.rgb, sc.sky.rgb, pow(up, 0.65) * 0.5);
    float glow = pow(saturate(dot(d, sc.sun_dir.xyz)), mix(60.0, 6.0, rough));
    c += sc.sun_col.rgb * glow * 0.05 * (1.0 - rough * 0.7);
    return mix(sc.ground.rgb, c, smoothstep(-soft, soft, d.y));
}

static float far_shadow_at(constant Scene3 &sc, float3 world, float3 n, depth2d<float> map) {
    constexpr sampler cmp(filter::linear, compare_func::less_equal, address::clamp_to_edge);
    float texel = sc.sun_dir.w * 5.0 * 2.0;
    float4 h = sc.far_proj * float4(world + n * texel * 2.0, 1);
    float2 uv = float2(h.x * 0.5 + 0.5, 0.5 - h.y * 0.5);
    if (any(uv < 0.0) || any(uv > 1.0) || h.z > 1.0) return 1.0;
    float sum = 0, px = 1.0 / map.get_width();
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) sum += map.sample_compare(cmp, uv + float2(x, y) * px, h.z - 0.0006);
    float edge = max(abs(uv.x - 0.5), abs(uv.y - 0.5)) * 2.0;
    return mix(sum / 9.0, 1.0, smoothstep(0.85, 1.0, edge));
}

// Sharp where things touch and wider further from what casts it, the way sunlight falls.
static float shadow_at(constant Scene3 &sc, float3 world, float3 n, float2 px, depth2d<float> map, depth2d<float> wide) {
    constexpr sampler cmp(filter::linear, compare_func::less_equal, address::clamp_to_edge);
    constexpr sampler raw(filter::nearest, address::clamp_to_edge);
    float slope = 1.0 - saturate(dot(n, sc.sun_dir.xyz));
    float3 p = world + n * sc.sun_dir.w * (1.5 + 3.0 * slope);
    float4 h = sc.sun_proj * float4(p, 1);
    float2 uv = float2(h.x * 0.5 + 0.5, 0.5 - h.y * 0.5);
    float edge = max(abs(uv.x - 0.5), abs(uv.y - 0.5)) * 2.0;
    if (edge >= 1.0) return far_shadow_at(sc, world, n, wide);
    float size = float(map.get_width()), across = sc.sun_dir.w * size, deep = across * 3.0;
    // How fast this surface's own depth changes across the map, so that a wide blur on a flat floor
    // does not make the floor shade itself.
    float3 rx = float3(sc.sun_proj[0][0], sc.sun_proj[1][0], sc.sun_proj[2][0]);
    float3 ry = float3(sc.sun_proj[0][1], sc.sun_proj[1][1], sc.sun_proj[2][1]);
    float3 rz = float3(sc.sun_proj[0][2], sc.sun_proj[1][2], sc.sun_proj[2][2]);
    float nl = max(dot(n, sc.sun_dir.xyz), 0.15), along = dot(rz, sc.sun_dir.xyz);
    float2 g = float2(-dot(rx, n) / dot(rx, rx), dot(ry, n) / dot(ry, ry)) / nl * along * 2.0;
    float a = ign(px) * 2 * PI;
    float look = max(sc.sun_col.w * 3.0 / across, 2.0 / size), gap = 0, hits = 0;
    for (int i = 0; i < 9; i++) {
        float t = a + i * 2.39996;
        float2 o = float2(cos(t), sin(t)) * sqrt((i + 0.5) / 9.0) * look;
        float z = map.sample(raw, uv + o), mine = h.z + dot(o, g);
        if (z < mine - 0.0002) { gap += mine - z; hits++; }
    }
    float lit = 1.0;
    if (hits == 9) {
        lit = 0;
    } else if (hits > 0) {
        float spread = clamp(gap / hits * deep * sc.sun_col.w / across, 1.3 / size, look);
        float sum = 0;
        for (int i = 0; i < 14; i++) {
            float t = a + i * 2.39996;
            float2 o = float2(cos(t), sin(t)) * sqrt((i + 0.5) / 14.0) * spread;
            sum += map.sample_compare(cmp, uv + o, h.z + dot(o, g));
        }
        lit = sum / 14.0;
    }
    return edge > 0.88 ? mix(lit, far_shadow_at(sc, world, n, wide), smoothstep(0.88, 1.0, edge)) : lit;
}

static float ggx(float3 n, float3 v, float3 l, float a) {
    float3 h = normalize(v + l);
    float nh = saturate(dot(n, h)), nl = saturate(dot(n, l)), nv = saturate(dot(n, v)) + 1e-4;
    float a2 = a * a, d = nh * nh * (a2 - 1) + 1;
    float D = a2 / (PI * d * d);
    float k = a * 0.5;
    float G = 1.0 / ((nl * (1 - k) + k) * (nv * (1 - k) + k) * 4.0);
    return D * G * nl;
}

static float3 fog(constant Scene3 &sc, float3 c, float3 world) {
    float dist = length(world - sc.eye.xyz);
    float f = 1.0 - exp(-pow(dist * sc.horizon.w, 2.0));
    return mix(c, sc.horizon.rgb, f);
}

fragment float4 fs_mesh(V3 in [[stage_in]], bool front [[front_facing]], const device Inst3 *inst [[buffer(1)]],
                        constant Scene3 &sc [[buffer(2)]], const device Light3 *lights [[buffer(3)]],
                        texture2d<float> tex [[texture(0), function_constant(has_skin)]],
                        depth2d<float> map [[texture(1)]], depth2d<float> wide [[texture(2)]], texture2d<float> creases [[texture(3)]]) {
    const device Inst3 &i = inst[in.id];
    int flags = int(i.mat.w);
    float3 n = normalize(in.nrm) * (front ? 1.0 : -1.0);
    float3 v = normalize(sc.eye.xyz - in.world);
    float rough = clamp(i.mat.x, 0.045, 1.0), metal = i.mat.y, soft = i.more.y;
    float3 albedo = i.col.rgb * in.tint;
    if (has_skin) {
        constexpr sampler wrap(filter::linear, mip_filter::linear, address::repeat, max_anisotropy(8));
        albedo *= to_linear(tex.sample(wrap, in.uv).rgb);
    }
    float2 ground = in.world.xz + float2(0, sc.lens.z);
    if (i.more.x > 0) {
        float m = vnoise(ground * 0.9) * 0.5 + vnoise(ground * 4.7) * 0.3 + vnoise(ground * 31.0) * 0.2;
        albedo *= 1.0 + i.more.x * (m - 0.5) * 2.0;
    }
    float dist = length(sc.eye.xyz - in.world);
    if (flags & LAWN) albedo = lawn(albedo, ground) * lawn_shade(dist);
    float3 f0 = mix(float3(0.04), albedo, metal);
    float3 diff = albedo * (1.0 - metal);
    float a = rough * rough;
    float nv = saturate(dot(n, v));
    float crease = creases.sample(s_linear, in.pos.xy * sc.view_size.zw).r;

    float sh = (flags & UNSHADED) ? 1.0 : shadow_at(sc, in.world, n, in.pos.xy, map, wide);
    float3 l = sc.sun_dir.xyz;
    float3 fr = f0 + (1.0 - f0) * pow(1.0 - saturate(dot(v, normalize(v + l))), 5.0);
    float wrapped = saturate((dot(n, l) + soft * 0.5) / (1.0 + soft * 0.5));
    float3 c = sc.sun_col.rgb * sh * (diff * wrapped / PI * (1.0 - fr) + fr * min(ggx(n, v, l, a), 40.0));
    // Light glowing through leaves and thin rubber when the sun is behind them.
    c += sc.sun_col.rgb * diff * soft * mix(0.35, 1.0, sh) * pow(saturate(dot(-v, l)), 4.0) * 0.25;

    // Sky light: diffuse from the hemisphere around the normal, specular along the reflection. Only this
    // light is darkened in creases; full sun reaches into them.
    float3 env_f = f0 + (max(float3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
    float3 amb = mix(sc.ground.rgb, mix(sc.horizon.rgb, sc.sky.rgb, saturate(n.y) * 0.55), n.y * 0.5 + 0.5);
    float3 back = reflect(-v, n);
    // Creases bounce light of their own colour, so they darken less where the surface is bright.
    float3 dark = mix(float3(crease), float3(1.0), albedo * (1.0 - crease) * 0.6);
    c += sc.sky.w * (diff * amb * dark + env_f * sky_at(sc, back, rough) * mix(1.0, 0.6, rough) * mix(crease, 1.0, 0.25));

    for (int k = 0; k < int(sc.ground.w); k++) {
        float3 d = lights[k].pos.xyz - in.world;
        float far = length(d);
        float fall = pow(saturate(1.0 - pow(far / lights[k].pos.w, 4.0)), 2.0) / (far * far + 0.05);
        float3 pl = d / far;
        c += lights[k].col.rgb * fall * (diff * saturate(dot(n, pl)) / PI + f0 * min(ggx(n, v, pl, a), 20.0));
    }
    if (i.more.z > 0) { // a clear, smooth layer on top
        float f = (0.04 + 0.96 * pow(1.0 - nv, 5.0)) * i.more.z;
        float3 shine = sky_at(sc, back, 0.06) * sc.sky.w * mix(crease, 1.0, 0.4) + sc.sun_col.rgb * sh * min(ggx(n, v, l, 0.012), 60.0);
        c = c * (1.0 - f) + shine * f;
    }
    c += albedo * i.mat.z;
    if (!(flags & UNFOGGED)) c = fog(sc, c, in.world);
    return float4(c * i.col.a, i.col.a);
}

// ---------------------------------------------------------------- grass

struct Blades {
    float4 middle; // x, z, distance between blades, blades per side
    float4 shape;  // height, width, ground level, seconds
    float4 col;    // linear rgb, rows per blade
    float4 ring;   // inner and outer distance, size of a pixel one unit away, strength
    float4 area;   // the picture of bare ground: middle x and z, half width
};
struct VG { float4 pos [[position]]; float3 world; float3 col; float up; float lit; };

vertex VG vs_grass(uint vid [[vertex_id]], uint iid [[instance_id]], constant Blades &b [[buffer(0)]], constant Scene3 &sc [[buffer(2)]],
                   depth2d<float> map [[texture(1)]], depth2d<float> wide [[texture(2)]], texture2d<float> bare [[texture(3)]]) {
    constexpr sampler cmp(filter::linear, compare_func::less_equal, address::clamp_to_edge);
    VG o;
    int n = int(b.middle.w);
    float2 cell = float2(int(iid) % n, int(iid) / n) - float(n / 2) + round(b.middle.xy / b.middle.z);
    float drift = sc.lens.z;
    float4 h = hash4(cell + float2(0, round(drift / b.middle.z)));
    float2 at = (cell + h.xy) * b.middle.z;
    float dist = length(at - sc.eye.xz);
    // Thin out towards the edges of the ring instead of stopping at a line.
    float show = 1.0 - smoothstep(b.ring.y * 0.8, b.ring.y, dist);
    if (b.ring.x > 0) show *= smoothstep(b.ring.x * 0.8, b.ring.x, dist);
    float tall = b.shape.x * (0.55 + 0.75 * h.w) * (0.65 + 0.7 * vnoise((at + float2(0, drift)) * 0.6)) * b.ring.w * smoothstep(h.z - 0.12, h.z + 0.02, show);
    float2 uv = (at - b.area.xy) / b.area.z;
    tall *= 1.0 - smoothstep(0.15, 0.6, bare.sample(s_linear, float2(uv.x, -uv.y) * 0.5 + 0.5, level(0)).r);
    o.pos = float4(0, 0, -2, 1);
    o.world = float3(at.x, b.shape.z, at.y);
    o.col = float3(0);
    o.up = o.lit = 0;
    if (tall < 0.004) return o;
    int rows = int(b.col.w), row = int(vid) / 2;
    float t = float(row) / (rows - 1), side = row == rows - 1 ? 0.0 : (vid & 1 ? 1.0 : -1.0);
    float ang = h.z * 2 * PI, bend = h.x * 2 * PI;
    float wide_px = max(b.shape.y * (0.7 + 0.6 * h.y), dist * b.ring.z * 1.1);
    float gust = sin(b.shape.w * 1.7 + at.x * 0.35 + at.y * 0.22) * 0.5 + sin(b.shape.w * 3.1 + at.x * 1.1 + h.x * 6.0) * 0.25;
    float2 lean = float2(cos(bend), sin(bend)) * (0.25 + 0.35 * h.y) + float2(0.8, 0.5) * gust * 0.22;
    float3 p = float3(at.x, b.shape.z, at.y);
    p.xz += float2(cos(ang), sin(ang)) * side * wide_px * 0.5 * (1.0 - t * 0.55) + lean * tall * t * t;
    p.y += tall * t * (1.0 - 0.12 * dot(lean, lean));
    o.world = p;
    o.pos = sc.view_proj * float4(p, 1);
    o.up = t;
    // Darker at the root and brighter at the tip, until blades are too short for that to look like anything.
    float shade = mix(lawn_shade(length(p - sc.eye.xyz)), mix(0.50, 1.32, t) * mix(0.88, 1.14, h.y), saturate(b.ring.w * 1.5) * smoothstep(0.02, 0.08, tall));
    o.col = lawn(b.col.rgb, at + float2(0, drift)) * shade;
    float4 s = sc.sun_proj * float4(at.x, b.shape.z + tall * 0.6, at.y, 1);
    float2 suv = float2(s.x * 0.5 + 0.5, 0.5 - s.y * 0.5);
    o.lit = 1.0;
    if (all(suv > 0.0) && all(suv < 1.0)) {
        float px = 2.0 / map.get_width();
        o.lit = 0;
        for (int k = 0; k < 4; k++) o.lit += map.sample_compare(cmp, suv + (float2(k & 1, k >> 1) - 0.5) * px * 2.0, s.z - 0.0008, level(0)) * 0.25;
    } else {
        s = sc.far_proj * float4(at.x, b.shape.z + tall, at.y, 1);
        suv = float2(s.x * 0.5 + 0.5, 0.5 - s.y * 0.5);
        if (all(suv > 0.0) && all(suv < 1.0)) o.lit = wide.sample_compare(cmp, suv, s.z - 0.002, level(0));
    }
    return o;
}
fragment float4 fs_grass(VG in [[stage_in]], constant Scene3 &sc [[buffer(2)]], texture2d<float> creases [[texture(3)]]) {
    // Lit like the ground it grows on.
    float crease = creases.sample(s_linear, in.pos.xy * sc.view_size.zw).r;
    float3 l = sc.sun_dir.xyz, v = normalize(sc.eye.xyz - in.world);
    float3 sun = sc.sun_col.rgb * in.lit * (saturate(l.y) / PI + 0.10 * in.up * pow(saturate(dot(-v, l)), 3.0));
    float3 c = in.col * (sun + sc.sky.w * mix(sc.horizon.rgb, sc.sky.rgb, 0.55) * crease);
    return float4(fog(sc, c, in.world), 1);
}

struct SkyOut { float4 pos [[position]]; float2 ndc; };
vertex SkyOut vs_sky(uint id [[vertex_id]]) {
    float2 p = float2((id << 1) & 2, id & 2) * 2.0 - 1.0;
    SkyOut o;
    o.pos = float4(p, 1.0, 1);
    o.ndc = p;
    return o;
}
fragment float4 fs_sky(SkyOut in [[stage_in]], constant Scene3 &sc [[buffer(2)]]) {
    float4 a = sc.inv_view_proj * float4(in.ndc, 0, 1), b = sc.inv_view_proj * float4(in.ndc, 1, 1);
    float3 d = normalize(b.xyz / b.w - a.xyz / a.w);
    float up = saturate(d.y), sun = saturate(dot(d, sc.sun_dir.xyz));
    float3 c = mix(sc.horizon.rgb, sc.sky.rgb, pow(up, 0.65));
    c += sc.sun_col.rgb * (pow(sun, 12.0) * 0.03 + pow(sun, 260.0) * 0.12) * sc.sky.w;
    return float4(c, 1);
}

// A 2D layer standing in the 3D world.
vertex V3 vs_panel(uint vid [[vertex_id]], uint iid [[instance_id]], const device Inst3 *inst [[buffer(1)]],
                   constant Scene3 &sc [[buffer(2)]]) {
    float2 c = float2(vid & 1, vid >> 1);
    V3 o;
    o.world = apply(inst[iid], float3(c - 0.5, 0));
    o.pos = sc.view_proj * float4(o.world, 1);
    o.nrm = float3(0, 0, 1);
    o.uv = float2(c.x, 1.0 - c.y);
    o.tint = float3(1);
    o.id = iid;
    return o;
}
fragment float4 fs_panel(V3 in [[stage_in]], const device Inst3 *inst [[buffer(1)]], constant Scene3 &sc [[buffer(2)]],
                         texture2d<float> tex [[texture(0)]]) {
    float4 t = tex.sample(s_linear, in.uv);
    float3 c = to_linear(t.rgb / max(t.a, 1e-4)) * inst[in.id].mat.z;
    float a = t.a * inst[in.id].col.a;
    return float4(c * a, a);
}

// ------------------------------------------------- ambient occlusion and post

static float3 world_at(constant Scene3 &sc, float2 uv, float z) {
    float4 p = sc.inv_view_proj * float4(uv.x * 2 - 1, 1 - uv.y * 2, z, 1);
    return p.xyz / p.w;
}

fragment float fs_ao(Full in [[stage_in]], constant Scene3 &sc [[buffer(0)]], depth2d<float> depth [[texture(0)]]) {
    constexpr sampler near(filter::nearest, address::clamp_to_edge);
    float2 px = sc.view_size.zw;
    in.uv = (floor(in.uv * sc.view_size.xy) + 0.5) * px; // the middle of a full-size pixel
    float z = depth.sample(near, in.uv);
    if (z >= 1.0) return 1.0;
    float3 p = world_at(sc, in.uv, z);
    float3 xr = world_at(sc, in.uv + float2(px.x, 0), depth.sample(near, in.uv + float2(px.x, 0))) - p;
    float3 xl = p - world_at(sc, in.uv - float2(px.x, 0), depth.sample(near, in.uv - float2(px.x, 0)));
    float3 yd = world_at(sc, in.uv + float2(0, px.y), depth.sample(near, in.uv + float2(0, px.y))) - p;
    float3 yu = p - world_at(sc, in.uv - float2(0, px.y), depth.sample(near, in.uv - float2(0, px.y)));
    float3 dx = dot(xr, xr) < dot(xl, xl) ? xr : xl, dy = dot(yd, yd) < dot(yu, yu) ? yd : yu;
    float3 n = normalize(cross(dy, dx));
    if (dot(n, sc.eye.xyz - p) < 0) n = -n;

    float radius = sc.params.z, occ = 0, spin = ign(in.pos.xy) * 2 * PI;
    float3 t = normalize(abs(n.y) < 0.9 ? cross(n, float3(0, 1, 0)) : cross(n, float3(1, 0, 0)));
    float3 b = cross(n, t);
    const int N = 14;
    for (int i = 0; i < N; i++) {
        float u = (i + 0.5) / N, ang = spin + i * 2.39996;
        float h = sqrt(1.0 - u * 0.95), r = sqrt(1.0 - h * h);
        float3 dir = t * cos(ang) * r + b * sin(ang) * r + n * h;
        float len = radius * mix(0.08, 1.0, fract(i * 0.618 + ign(in.pos.yx + 7.0)));
        float4 q = sc.view_proj * float4(p + n * radius * 0.03 + dir * len, 1);
        if (q.w <= 0) continue;
        float2 uv = float2(q.x / q.w * 0.5 + 0.5, 0.5 - q.y / q.w * 0.5);
        float sz = depth.sample(near, uv);
        if (sz < q.z / q.w) {
            float gap = length(world_at(sc, uv, sz) - p);
            occ += smoothstep(radius * 2.0, radius * 0.5, gap);
        }
    }
    return saturate(1.0 - occ / N * sc.params.w);
}

fragment float fs_ao_blur(Full in [[stage_in]], texture2d<float> ao [[texture(0)]], depth2d<float> depth [[texture(1)]],
                          constant Scene3 &sc [[buffer(0)]]) {
    constexpr sampler near(filter::nearest, address::clamp_to_edge);
    float2 px = 1.0 / float2(ao.get_width(), ao.get_height());
    float n = sc.params.x, f = sc.params.y;
    float z0 = n * f / (f - depth.sample(near, in.uv) * (f - n)), sum = 0, w = 0;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
        float2 uv = in.uv + float2(x, y) * px;
        float z = n * f / (f - depth.sample(near, uv) * (f - n));
        float k = exp(-abs(z - z0) / (z0 * 0.02 + 1e-4));
        sum += ao.sample(near, uv).r * k;
        w += k;
    }
    return sum / max(w, 1e-4);
}

fragment float4 fs_bright(Full in [[stage_in]], texture2d<float> src [[texture(0)]]) {
    float4 s = src.sample(s_linear, in.uv);
    float m = max(s.r, max(s.g, s.b));
    return float4(min(s.rgb * smoothstep(1.0, 2.2, m), 12.0), 0);
}
fragment float4 fs_down(Full in [[stage_in]], texture2d<float> src [[texture(0)]]) {
    float2 h = 0.5 / float2(src.get_width(), src.get_height());
    float4 s = src.sample(s_linear, in.uv) * 4.0;
    s += src.sample(s_linear, in.uv - h * 2) + src.sample(s_linear, in.uv + h * 2);
    s += src.sample(s_linear, in.uv + float2(h.x, -h.y) * 2) + src.sample(s_linear, in.uv - float2(h.x, -h.y) * 2);
    return s / 8.0;
}
fragment float4 fs_up(Full in [[stage_in]], texture2d<float> src [[texture(0)]]) {
    float2 h = 1.0 / float2(src.get_width(), src.get_height());
    float4 s = 0;
    s += src.sample(s_linear, in.uv + float2(-h.x, 0)) + src.sample(s_linear, in.uv + float2(h.x, 0));
    s += src.sample(s_linear, in.uv + float2(0, -h.y)) + src.sample(s_linear, in.uv + float2(0, h.y));
    s += 2.0 * (src.sample(s_linear, in.uv + h * 0.5) + src.sample(s_linear, in.uv - h * 0.5));
    return s / 8.0;
}

// Khronos PBR Neutral: keeps saturated toy colours saturated and only rolls off highlights.
static float3 neutral(float3 c) {
    const float start = 0.8 - 0.04, desat = 0.15;
    float x = min(c.r, min(c.g, c.b));
    float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
    c -= off;
    float peak = max(c.r, max(c.g, c.b));
    if (peak < start) return c;
    float d = 1.0 - start, np = 1.0 - d * d / (peak + d - start);
    c *= np / peak;
    float g = 1.0 - 1.0 / (desat * (peak - np) + 1.0);
    return mix(c, float3(np), g);
}

// Lens blur. How many pixels wide a point at this depth spreads: 0 in focus, positive behind, negative in front.
static float spread_at(constant Scene3 &sc, float depth) {
    float n = sc.params.x, f = sc.params.y, z = n * f / (f - depth * (f - n));
    return clamp(sc.lens.x * (z - sc.lens.y) / max(z, 1e-3), -sc.lens.x * 1.5, sc.lens.x);
}
fragment float4 fs_lens(Full in [[stage_in]], texture2d<float> hdr [[texture(0)]], depth2d<float> depth [[texture(1)]],
                        constant Scene3 &sc [[buffer(0)]]) {
    constexpr sampler near(filter::nearest, address::clamp_to_edge);
    float mine = spread_at(sc, depth.sample(near, in.uv)), reach = sc.lens.x * 1.5;
    float3 sum = hdr.sample(s_linear, in.uv).rgb;
    float w = 1, a = ign(in.pos.xy) * 2 * PI;
    for (int i = 0; i < 28; i++) {
        float r = sqrt((i + 0.5) / 28.0) * reach, t = a + i * 2.39996;
        float2 uv = in.uv + float2(cos(t), sin(t)) * r * sc.view_size.zw;
        float s = spread_at(sc, depth.sample(near, uv));
        // Something sharp behind must not bleed over what is in front of it.
        float k = smoothstep(r - 1.0, r + 1.0, s > mine ? min(abs(s), abs(mine) * 1.5) : abs(s));
        sum += min(hdr.sample(s_linear, uv).rgb, 8.0) * k;
        w += k;
    }
    return float4(sum / w, saturate(abs(mine) - 0.6));
}

fragment float4 fs_post(Full in [[stage_in]], texture2d<float> hdr [[texture(0)]], texture2d<float> lens [[texture(1)]],
                        texture2d<float> bloom [[texture(2)]], constant float4 &k [[buffer(0)]]) {
    float4 c = hdr.sample(s_linear, in.uv);
    float4 soft = lens.sample(s_linear, in.uv);
    float3 rgb = mix(c.rgb, soft.rgb, soft.a) + bloom.sample(s_linear, in.uv).rgb * k.y;
    float2 d = in.uv - 0.5;
    rgb *= k.x * (1.0 - dot(d, d) * k.z);
    rgb = to_srgb(neutral(max(rgb, 0.0)));
    rgb += (ign(in.pos.xy) - 0.5) / 255.0;
    return float4(rgb * (c.a > 0 ? 1.0 : 0.0), c.a);
}
