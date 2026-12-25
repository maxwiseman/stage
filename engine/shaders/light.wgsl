// All light comes from the captured sky. The probe baker separates it
// into a sun, prefiltered reflections and a diffuse probe, in one exposure.
@group(0) @binding(56) var lighting: texture_2d<f32>;
@group(0) @binding(12) var environment: texture_2d<f32>;

fn probeCount() -> i32 {return max(1,i32(textureDimensions(lighting).y)/32);}
fn probeIndex() -> f32 {return max(view.data[6].y,0.);}
fn sunE() -> vec3f { return textureLoad(lighting,vec2i(i32(probeIndex()),32*probeCount()),0).rgb; }
fn groundE() -> vec3f { return textureLoad(lighting,vec2i(i32(probeIndex())+probeCount(),32*probeCount()),0).rgb; }

// Diffuse light arriving from the whole sphere, already divided by pi. The
// lower half carries light returned by the surrounding ground.
fn irradiance(n: vec3f) -> vec3f {
    let u = atan2(n.x,-n.z)/TAU+.5;
    let v = clamp(acos(clamp(n.y,-1.0,1.0))/PI,.5/32.0,31.5/32.0);
    return textureSampleLevel(lighting,tile,vec2f(u,(v+probeIndex())*32.0/f32(textureDimensions(lighting).y)),0).rgb;
}

fn skyUV(d: vec3f) -> vec2f {
    let angle = atan2(d.x,-d.z);
    return vec2f(view.data[9].x+(angle-view.data[5].z)/TAU, acos(clamp(d.y,0.0,1.0))*2.0/PI);
}
// One hemisphere. The bake may be 2048 or 4096 texels around.
fn skySize() -> vec2f {
    let size = vec2f(textureDimensions(environment));
    return vec2f(size.x,size.y/f32(probeCount()));
}
fn sampleSky(uv: vec2f, lod: f32) -> vec3f {
    let edge = .5*exp2(ceil(lod))/skySize().y;
    let at = vec2f(uv.x,(clamp(uv.y,edge,1.0-edge)+probeIndex())/f32(probeCount()));
    return textureSampleLevel(environment,tile,at,lod).rgb;
}
// Level 0 is a mirror, level 6 is fully rough.
fn sky(d: vec3f, lod: f32) -> vec3f { return sampleSky(skyUV(d),lod); }
fn glossyLevel(rough: f32) -> f32 {
    return clamp(select(2.3+(rough-.22)*4.75,rough*10.5,rough<.22),0.0,6.0);
}
// Reflections that dip below the horizon see the ground instead.
fn reflection(r: vec3f, rough: f32) -> vec3f {
    // Return some of the sky lift in specular reflections. The diffuse
    // probe already includes the restored daylight on the ground.
    let tint = view.data[8].w;
    let above = sky(vec3f(r.x,max(r.y,.004),r.z),glossyLevel(rough))*tint;
    let soft = .02+rough*.42;
    return mix(irradiance(r),above,smoothstep(-soft,soft,r.y));
}

// Catmull-Rom in five taps. Linear filtering draws diamonds in magnified cloud.
fn cubicSky(uv: vec2f) -> vec3f {
    let size = skySize();
    let p = uv*size-.5;
    let f = fract(p);
    let base = floor(p)+.5;
    let w0 = f*(-.5+f*(1.0-.5*f));
    let w1 = 1.0+f*f*(-2.5+1.5*f);
    let w2 = f*(.5+f*(2.0-1.5*f));
    let w3 = f*f*(-.5+.5*f);
    let w12 = w1+w2;
    let a = (base-1.0)/size;
    let b = (base+w2/w12)/size;
    let c = (base+2.0)/size;
    let total = w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y;
    return max(vec3f(0),(sampleSky(vec2f(b.x,a.y),0)*w12.x*w0.y+sampleSky(vec2f(a.x,b.y),0)*w0.x*w12.y+
        sampleSky(b,0)*w12.x*w12.y+sampleSky(vec2f(c.x,b.y),0)*w3.x*w12.y+
        sampleSky(vec2f(b.x,c.y),0)*w12.x*w3.y)/total);
}

fn atmosphere(ray: vec3f) -> vec3f {
    let uv = skyUV(ray);
    let d = length(ray-sun());
    let disk = 1.0-smoothstep(.0044,.0052,d);
    let veil = exp(-26.0*d)*.55+exp(-90.0*d)*2.2;
    return cubicSky(uv)*view.data[6].w+sunE()*(veil+disk*60.0);
}
