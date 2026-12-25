// Five orthographic views of the unswayed canopy. Project along the chosen
// ray onto the horizontal plane. Height is monotonic along every such ray.
// The 320 m footprint leaves a border around the 256 m lookup grid.
@group(0) @binding(99) var skyTop: texture_depth_2d;
@group(0) @binding(100) var skyEast: texture_depth_2d;
@group(0) @binding(101) var skyWest: texture_depth_2d;
@group(0) @binding(102) var skySouth: texture_depth_2d;
@group(0) @binding(103) var skyNorth: texture_depth_2d;
const SKY_X = vec2f(1.1,0.);
const SKY_Z = vec2f(0.,1.1);
fn skyClip(p:vec3f, slope:vec2f) -> vec3f {
    let h = p.y-scene.focus.y;
    return vec3f((p.xz-scene.padding[3].xy-slope*h)/160.,.5-h/256.);
}
fn skyCaster(i:u32, j:u32, slope:vec2f) -> Cutout {
    let o = scene.items[j];
    let p = basis3(o)*geometry[i].p.xyz+o.c.yzw;
    return cutout(skyClip(p,slope),i,j);
}
@vertex fn vs75(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Cutout {return skyCaster(i,j,vec2f(0.));}
@vertex fn vs76(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Cutout {return skyCaster(i,j,SKY_X);}
@vertex fn vs77(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Cutout {return skyCaster(i,j,-SKY_X);}
@vertex fn vs78(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Cutout {return skyCaster(i,j,SKY_Z);}
@vertex fn vs79(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Cutout {return skyCaster(i,j,-SKY_Z);}
@fragment fn fs75(f:Cutout) -> @location(0) f32 {return keep(f);}
@fragment fn fs76(f:Cutout) -> @location(0) f32 {return keep(f);}
@fragment fn fs77(f:Cutout) -> @location(0) f32 {return keep(f);}
@fragment fn fs78(f:Cutout) -> @location(0) f32 {return keep(f);}
@fragment fn fs79(f:Cutout) -> @location(0) f32 {return keep(f);}

// Four bilinear comparisons per cell soften the edges of thin blockers.
fn skyRay(map:texture_depth_2d, p:vec3f, slope:vec2f) -> f32 {
    let q = skyClip(p,slope);
    let uv = q.xy*vec2f(.5,-.5)+.5;
    let d = vec2f(.65,-.65)/320.;
    let z = q.z-.0004;
    return .25*(textureSampleCompareLevel(map,compareLight,uv+d.xx,z)
               +textureSampleCompareLevel(map,compareLight,uv+d.xy,z)
               +textureSampleCompareLevel(map,compareLight,uv+d.yx,z)
               +textureSampleCompareLevel(map,compareLight,uv+d.yy,z));
}

// Stack four height slices vertically. Keep the horizontal first moment so
// two sides of a wall can receive different amounts of light in the same cell.
@vertex fn vs80(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs80(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let layer = floor(pos.y/128.);
    let xz = scene.padding[3].xy+(vec2f(pos.x,pos.y-128.*layer)-64.)*CELL;
    let p = vec3f(xz.x,scene.focus.y+.3+(layer-1.)*3.,xz.y);
    let top = skyRay(skyTop,p,vec2f(0.));
    let e = skyRay(skyEast,p,SKY_X);
    let w = skyRay(skyWest,p,-SKY_X);
    let s = skyRay(skySouth,p,SKY_Z);
    let n = skyRay(skyNorth,p,-SKY_Z);
    return vec4f(.25*(e-w),.25*(s-n),top,.25*(e+w+s+n));
}

fn skyShade(uv:vec2f, normal:vec3f, h:f32) -> f32 {
    // Stay within one slice even along the outer edge of the grid.
    let k = clamp(floor(h),0.,2.);
    let st = vec2f(uv.x+.5,(clamp(uv.y+.5,.5/128.,1.-.5/128.)+k)*.25);
    let a = textureSampleLevel(skyAccess,linearClamp,st,0.);
    let b = textureSampleLevel(skyAccess,linearClamp,st+vec2f(0.,.25),0.);
    let v = mix(a,b,sat(h-k));
    return sat(mix(v.w+dot(v.xy,normal.xz),v.z,.1+.2*sat(normal.y)));
}
