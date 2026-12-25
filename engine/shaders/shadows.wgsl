// Light-space depths are in metres divided by 96. Separate frusta keep the
// aircraft's contact edges sharp as it crosses the edge of the beach tile.
@group(0) @binding(11) var shadowDepth: texture_depth_2d;
@group(0) @binding(29) var wingDepth: texture_depth_2d;
@group(0) @binding(31) var compareLight: sampler_comparison;
@group(0) @binding(47) var distanceDepth: texture_depth_2d;
const TERRAIN_SIZE = vec2f(23,20);
const TERRAIN_CENTER = vec3f(-3.1,.43,0);
const DISTANCE_SIZE = vec2f(134,126);
const PLANE_SIZE = vec2f(17.5,15.5);
fn lightPosition(p: vec3f, extent: vec2f) -> vec3f {
    let right = normalize(cross(sun(),UP));
    let up = cross(right,sun());
    return vec3f(vec2f(dot(right,p),-dot(up,p))/extent+0.5,0.5-dot(sun(),p)/96.0);
}
fn fromUV(uv:vec3f) -> vec4f {return vec4f((uv.xy-0.5)*vec2f(2,-2),uv.z,1);}
// One texture holds two square tiles. The upper covers the beach. The lower
// follows the camera over a few metres of ground, fine enough for one leaf.
const GROVE = 8.5;
fn shadowSize() -> f32 {return view.data[6].w;}
// A low sun sees the ground edge-on, so the tile needs less height.
fn groveSize() -> vec2f {return vec2f(GROVE,GROVE*sun().y+1.8*sqrt(1.0-sq(sun().y)));}
fn groveCenter() -> vec3f {
    let ahead = basis()[2].xz;
    let at = eye().xz+ahead/max(.05,length(ahead))*GROVE*.47;
    let c = vec3f(at.x,elevation(at)+.35,at.y);
    // Move in whole texels, or edges crawl as the camera flies.
    let right = normalize(cross(sun(),UP));
    let up = cross(right,sun());
    let q = vec2f(dot(right,c),dot(up,c));
    let step = groveSize()/shadowSize();
    let d = floor(q/step)*step-q;
    return c+right*d.x+up*d.y;
}
fn tileClip(p:vec3f, tile:u32) -> vec4f {
    var clip = fromUV(lightPosition(p-TERRAIN_CENTER,TERRAIN_SIZE));
    if tile==1u {clip = fromUV(lightPosition(p-groveCenter(),groveSize()));}
    clip.y = clip.y*.5+select(.5,-.5,tile==1u);
    return clip;
}
struct Shade { @builtin(position) clip:vec4f, @location(0) @interpolate(flat) tile:u32 }
fn shade(p:vec3f, tile:u32) -> Shade {return Shade(tileClip(p,tile),tile);}
// Leave out what cannot shade the ground in the fine tile.
fn outside(p:vec3f, tile:u32, room:f32) -> bool {
    if tile==0u {return false;}
    let uv = lightPosition(p-groveCenter(),groveSize());
    return abs(uv.x-.5)*GROVE>.5*GROVE+room || abs(uv.y-.5)*groveSize().y>.5*groveSize().y+room;
}
fn nowhere() -> Shade {return Shade(vec4f(-2,-2,2,1),0u);}
// Nothing may spill into the other tile.
fn astray(clip:vec4f, tile:u32) -> bool {return (clip.y>shadowSize())!=(tile==1u);}
fn farShadow(p:vec3f) -> vec3f {
    let uv = lightPosition(p,DISTANCE_SIZE);
    return vec3f(uv.xy,.5+(uv.z-.5)/3.0);
}
fn farClip(p:vec3f) -> vec4f {return fromUV(farShadow(p));}
fn wingClip(p:vec3f) -> vec4f {return fromUV(lightPosition(p,PLANE_SIZE));}

const DISK = array<vec2f,8>(
    vec2f(-.177, .19),vec2f(.39,.046),vec2f(-.314,-.452),vec2f(-.097,.663),
    vec2f(.635,-.38),vec2f(-.773,-.237),vec2f(.319,.823),vec2f(.34,-.891));

// A half-degree sun gives a wider penumbra for a high wing than a grass
// stem. Search a small ring for occluders before filtering comparisons.
fn airplaneLight(p: vec3f, n: vec3f) -> f32 {
    let texel = 1.0/f32(textureDimensions(wingDepth).x);
    let plane = p-view.data[2].xyz;
    let uv = lightPosition(plane+(n*0.97+sun()*0.65)*texel*PLANE_SIZE.x,PLANE_SIZE);
    let bound = max(abs(uv.x-0.5),abs(uv.y-0.5));
    if bound>0.496 || view.data[4].w<0.5 {return 1.0;}
    let search = max(1.0*texel,.00465*max(0.0,(uv.z-0.42)*96.0)/PLANE_SIZE.x);
    var separation = 0.0;
    var count = 0.001;
    let dims = vec2f(textureDimensions(wingDepth));
    for(var j=0u;j<5u;j++) {
        let c = vec2i(clamp((uv.xy+DISK[j]*search)*dims,vec2f(0),dims-1.0));
        let distance = uv.z-textureLoad(wingDepth,c,0);
        separation += max(distance,0.0);
        count += select(0.0,1.0,distance>0.0);
    }
    let width = max(vec2f(texel*0.76),vec2f(separation/count*96.0*.0052)/PLANE_SIZE);
    var amount = 0.0;
    for (var k=0u;k<8u;k++) {
        amount += textureSampleCompareLevel(wingDepth,compareLight,uv.xy+width*DISK[k],uv.z);
    }
    return mix(amount*0.125,1.0,smoothstep(0.465,0.495,bound));
}
// The spiral is fixed. Rotate and normalize it once per filter instead
// of taking sine, cosine and a square root at every shadow lookup.
// tap[j] = (cos(a),sin(a))*sqrt(j+0.5) for a = j*2.39996.
const SPIRAL = array<vec2f,7>(
    vec2f(0.70710678,0.00000000),
    vec2f(-0.90308608,0.82730619),
    vec2f(0.13822203,-1.57508561),
    vec2f(1.13829926,1.48468003),
    vec2f(-2.08889752,-0.36946873),
    vec2f(1.97876124,-1.25877081),
    vec2f(-0.66181600,2.46211283));
fn turn(seed:f32, count:u32) -> mat2x2f {
    let angle = seed*2.39996;
    let x = vec2f(cos(angle),sin(angle))*inverseSqrt(f32(count));
    return mat2x2f(x,vec2f(-x.y,x.x));
}
// The sample pattern moves each frame. Reduce the number of taps only
// while accumulating a valid history and keep the full filter on cuts.
fn shadowRays(full:u32, middle:u32, low:u32) -> u32 {
    return select(full,select(middle,low,view.viewport.w<.5),view.viewport.w<1.5 && view.data[9].y>.5);
}
fn distantVisibility(p: vec3f, n: vec3f) -> f32 {
    let texel = 1.0/f32(textureDimensions(distanceDepth).x);
    let uv = farShadow(p+(1.22*n+.72*sun())*(texel*DISTANCE_SIZE.x));
    let bound = max(abs(uv.x-.5),abs(uv.y-.5));
    if bound>.49 {return 1.0;}
    let seed = spin(p);
    let count = shadowRays(5u,3u,2u);
    let kernel = turn(seed*6.0,count);
    var amount = 0.0;
    for(var j=0u;j<count;j++) {
        amount += textureSampleCompareLevel(distanceDepth,compareLight,uv.xy+texel*1.9*(kernel*SPIRAL[j]),uv.z);
    }
    return mix(amount/f32(count),1.0,smoothstep(.41,.49,bound));
}
// The sun is half a degree wide. Its shadow edge spreads by about a hundredth
// of the distance to whatever stands in the way, half of it to either side.
// Leaves are so thin that a search for them often finds none. Compare anyway.
fn tileLight(uv:vec3f, extent:vec2f, tile:f32, seed:f32) -> f32 {
    let size = shadowSize();
    let texel = 1.0/size;
    let probes = shadowRays(5u,2u,1u);
    let search = turn(seed,probes);
    let taps = shadowRays(7u,3u,2u);
    let kernel = turn(seed+3.0,taps);
    var gap = 0.0;
    var count = .001;
    for (var j=0u;j<probes;j++) {
        let at = clamp(vec2i((uv.xy+(search*SPIRAL[j])*texel*8.0)*size),vec2i(0),vec2i(i32(size)-1));
        let d = uv.z-textureLoad(shadowDepth,at+vec2i(0,i32(tile*size)),0);
        if d>0.0 {gap += d; count += 1.0;}
    }
    let width = clamp(vec2f(gap/count*96.0*.0049)/extent,vec2f(.72*texel),vec2f(20.0*texel));
    var amount = 0.0;
    for (var k=0u;k<taps;k++) {
        let at = clamp(uv.xy+width*(kernel*SPIRAL[k]),vec2f(texel),vec2f(1.0-texel));
        amount += textureSampleCompareLevel(shadowDepth,compareLight,vec2f(at.x,(at.y+tile)*.5),uv.z);
    }
    return amount/f32(taps);
}
fn coastLight(p: vec3f, n: vec3f) -> f32 {
    let seed = spin(p)*6.0;
    let small = groveSize();
    let close = lightPosition(p-groveCenter()+(1.3*n+.8*sun())*small.x/shadowSize(),small);
    let rim = max(abs(close.x-.5),abs(close.y-.5));
    var fine = 1.0;
    if rim<.49 {
        fine = tileLight(close,small,1.0,seed);
        if rim<.42 {return fine;}
    }
    let uv = lightPosition(p-TERRAIN_CENTER+(1.09*n+.61*sun())*TERRAIN_SIZE.x/shadowSize(),TERRAIN_SIZE);
    let bound = max(abs(uv.x-.5),abs(uv.y-.5));
    var light = 1.0;
    if bound<.49 {light = tileLight(uv,TERRAIN_SIZE,0.0,seed);}
    if bound>.39 {light = mix(light,distantVisibility(p,n),smoothstep(.39,.48,bound));}
    return mix(fine,light,smoothstep(.42,.49,rim));
}
// Sky kept from the ground by whatever grows or lies on it. Look around a
// point just above, and count what the sun meets first at about that height.
fn cover(p:vec3f) -> f32 {
    let uv = lightPosition(p+UP*.17-TERRAIN_CENTER,TERRAIN_SIZE);
    if max(abs(uv.x-.5),abs(uv.y-.5))>.47 {return 0.0;}
    let size = shadowSize();
    let seed = spin(p)*6.0+1.7;
    var found = 0.0;
    let taps = shadowRays(7u,4u,3u);
    let kernel = turn(seed,taps);
    for (var j=0u;j<taps;j++) {
        let at = uv.xy+(kernel*SPIRAL[j])*.21/TERRAIN_SIZE;
        let d = (uv.z-textureLoad(shadowDepth,vec2i(at*size),0))*96.0;
        found += smoothstep(-.12,-.04,d)*(1.0-smoothstep(.35,.7,d));
    }
    return found/f32(taps);
}
fn visibility(p:vec3f,n:vec3f) -> f32 {return coastLight(p,n)*airplaneLight(p,n)*clouds(p);}

@vertex fn vs28(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> @builtin(position) vec4f {
    let n = u32(view.data[5].x)/2u;
    return farClip(beachPoint(patchUV(i,id,n,n)));
}
@fragment fn fs28() -> @location(0) f32 {return 1.0;}
@vertex fn vs29(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> @builtin(position) vec4f {
    let uv = patchUV(i,id,u32(view.data[5].x)/2u,u32(view.data[5].y)/2u);
    let xz = (uv-0.5)*vec2f(42,88)+vec2f(13,0);
    return farClip(vec3f(xz.x,waves(xz).x,xz.y));
}
@fragment fn fs29() -> @location(0) f32 {return 1.0;}
@vertex fn vs30(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
    return farClip(stone(i).p);
}
@fragment fn fs30() -> @location(0) f32 {return 1.0;}
