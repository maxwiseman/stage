#include <metal_stdlib>
using namespace metal;

// ---------------------------------------------------------------- shared math

constant float PI = 3.14159265;

static float3 to_linear(float3 c) { return select(c / 12.92, pow((c + 0.055) / 1.055, 2.4), c > 0.04045); }
static float ign(float2 p) { return fract(52.9829189 * fract(dot(p, float2(0.06711056, 0.00583715)))); }

struct Full { float4 pos [[position]]; };

vertex Full vs_full(uint id [[vertex_id]]) {
    float2 p = float2((id << 1) & 2, id & 2);
    Full o;
    o.pos = float4(p * 2.0 - 1.0, 0, 1);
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

// Stage layers store premultiplied sRGB. A Bevy base color texture uses
// straight alpha, so undo premultiplication before the sRGB target encodes it.
fragment float4 fs_layer(Full in [[stage_in]], texture2d<float> layer [[texture(0)]]) {
    float4 t = layer.read(uint2(in.pos.xy));
    return float4(to_linear(t.rgb / max(t.a, 1e-4)), t.a);
}
