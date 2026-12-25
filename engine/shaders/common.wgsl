// `last` is the same block from the previous frame of this view.
struct View { viewport: vec4f, data: array<vec4f,15>, last: array<vec4f,16> }
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var linearClamp: sampler;
@group(0) @binding(2) var destination: texture_storage_2d<rgba16float, write>;

// Final history and display size. The viewport is the shading grid.
fn filmSize() -> vec2f {return view.data[10].zw;}

fn screen(i: u32) -> vec4f {
    let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
    return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}
@group(0) @binding(31) var compareLight: sampler_comparison;

const PI = 3.14159265359;
const TAU = 6.28318530718;
const UP = vec3f(0,1,0);
@group(0) @binding(5) var opaque: texture_2d<f32>;
@group(0) @binding(9) var translucentLayer: texture_2d<f32>;
@group(0) @binding(19) var tile: sampler;

fn eye() -> vec3f { return view.data[0].xyz; }
fn sun() -> vec3f { return view.data[4].xyz; }
fn clock() -> f32 { return view.viewport.z; }
fn sat(a: f32) -> f32 { return clamp(a,0.0,1.0); }
fn sq(v: f32) -> f32 { return v*v; }
fn hash(x: vec2f) -> f32 {
    var p = fract(x.xyx*0.1031);
    p += dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
}
fn basis() -> mat3x3f {
    let delta = view.data[1].xyz-eye();
    let f = select(vec3f(0,0,-1),normalize(delta),dot(delta,delta)>1e-9);
    let side = cross(f,view.data[7].xyz);
    let fallback = cross(f,select(UP,vec3f(0,0,1),abs(f.y)>0.999));
    let r = normalize(select(fallback,side,dot(side,side)>1e-9));
    return mat3x3f(r,cross(r,f),f);
}
fn scale() -> vec2f {
    return vec2f(filmSize().x/filmSize().y,1)*tan(view.data[0].w*PI/360.0);
}
fn project(p: vec3f) -> vec4f {
    let v = (p-eye())*basis();
    let xy = v.xy/scale()+vec2f(view.data[1].w*v.z,0)+view.data[9].zw*v.z;
    let near = view.data[7].w;
    let far = view.data[8].x;
    return vec4f(xy,(v.z-near)*(far/(far-near)),v.z);
}
fn direction(p: vec2f) -> vec3f {
    let uv = (p/view.viewport.xy*2.0-1.0)*vec2f(1,-1)-view.data[9].zw;
    return normalize(basis()*vec3f((uv-vec2f(view.data[1].w,0))*scale(),1));
}

// The second attachment carries previous minus current world position.
// Zero means a stationary surface. The camera transform is applied once
// during resolve, so procedural and indexed geometry can share a frame.
struct Surface {
    @location(0) color: vec4f,
    @location(1) motion: vec4f,
}
fn stationarySurface(c:vec4f) -> Surface {return Surface(c,vec4f(0,0,0,1));}
@group(0) @binding(86) var displacement: texture_2d<f32>;
