// Stage scenes. The device receives one compact array per view and
// a second bind group per immutable mesh. Both hosts use these entry points.
struct SceneLamp { pos: vec4f, color: vec4f }
struct Object3 {
    a: vec4f, b: vec4f, c: vec4f, tint: vec4f,
    material: vec4f, extra: vec4f, keys: vec4f,
    oldA: vec4f, oldB: vec4f, oldC: vec4f,
    more: vec4f, // Tile size of a mapped surface, sway, normal and occlusion strength
    inside: vec4f, // Reach of glass, its index, reach of soaked light, waterline
}
struct SceneData {
    eye: vec4f, right: vec4f, up: vec4f, forward: vec4f,
    sun: vec4f, key: vec4f, sky: vec4f, horizon: vec4f, ground: vec4f,
    focus: vec4f, east: vec4f, north: vec4f, lens: vec4f, detail: vec4f,
    lawn: vec4f, counts: vec4f, padding: array<vec4f,4>,
    lamps: array<SceneLamp,16>, items: array<Object3>,
}
struct Point3 { p: vec4f, n: vec4f, color: vec4f }
@group(0) @binding(80) var<storage,read> scene: SceneData;
@group(0) @binding(82) var sceneShadow: texture_depth_2d;
@group(0) @binding(88) var nearShadow: texture_depth_2d;
@group(0) @binding(85) var bareGround: texture_2d<f32>;
@group(1) @binding(0) var<storage,read> geometry: array<Point3>;
@group(1) @binding(1) var baseMap: texture_2d<f32>;
@group(1) @binding(2) var baseFilter: sampler;

fn sceneLinear(c: vec3f) -> vec3f {
    return select(pow(max((c+.055)/1.055,vec3f(0)),vec3f(2.4)),c/12.92,c<=vec3f(.04045));
}
fn basis3(o: Object3) -> mat3x3f {
    return mat3x3f(o.a.xyz,vec3f(o.a.w,o.b.xy),vec3f(o.b.zw,o.c.x));
}
// Anchor each shadow map to its own texel grid in the light plane. The
// unsnapped focus still drives reflections, the lens and depth along the sun.
fn sceneLight(p: vec3f, zoom:f32) -> vec3f {
    let q = (p-scene.focus.xyz)/scene.focus.w;
    let center = scene.focus.xyz+vec3f(0.,0.,scene.detail.w);
    // Match stage_plan. The depth attachment cannot be bound for reading
    // in the vertex passes which draw it.
    let tier = select(select(1024.,1536.,view.viewport.w>=.5),2048.,view.viewport.w>=1.5);
    let halfSide = select(.5*tier,256.,view.viewport.y<=360.);
    let cells = vec2f(dot(center,scene.east.xyz),dot(center,scene.north.xyz))*(halfSide*zoom/scene.focus.w);
    let xy = vec2f(dot(q,scene.east.xyz),dot(q,scene.north.xyz))*zoom+(cells-round(cells))/halfSide;
    return vec3f(xy,0.5-dot(q,scene.sun.xyz)*.125);
}
fn visibilityMap(map:texture_depth_2d, p:vec3f, normal:vec3f, zoom:f32, outside:f32) -> f32 {
    let span = scene.focus.w/f32(textureDimensions(map).x);
    let q = sceneLight(p+normal*span*1.6/zoom,zoom);
    let uv = q.xy*vec2f(.5,-.5)+.5;
    let feather = 1.0-smoothstep(.92,1.,max(abs(q.x),abs(q.y)));
    if feather == 0. || q.z<=0. || q.z>=1. {return outside;}
    var result = 0.;
    let step = (.6+scene.east.w*10.)/f32(textureDimensions(map).x);
    for(var i=0u;i<4u;i++){
        let offset = vec2f(f32(i&1u),f32(i>>1u))-.5;
        result += textureSampleCompareLevel(map,compareLight,uv+step*offset,q.z-.00018);
    }
    return mix(outside,.25*result,feather);
}
fn sceneVisibility(p: vec3f, normal: vec3f) -> f32 {
    let wide = visibilityMap(sceneShadow,p,normal,1.,1.);
    if view.data[5].w<.5 {return wide;}
    return visibilityMap(nearShadow,p,normal,3.,wide);
}
@vertex fn vs54(@builtin(vertex_index) i:u32, @builtin(instance_index) j:u32) -> @builtin(position) vec4f {
    let o = scene.items[j];
    return vec4f(sceneLight(basis3(o)*geometry[i].p.xyz+o.c.yzw,3.),1.);
}
@fragment fn fs54() -> @location(0) f32 {return 1.;
}
@vertex fn vs48(@builtin(vertex_index) i:u32, @builtin(instance_index) j:u32) -> @builtin(position) vec4f {
    let o = scene.items[j];
    return vec4f(sceneLight(basis3(o)*geometry[i].p.xyz+o.c.yzw,1.),1.);
}
@fragment fn fs48() -> @location(0) f32 {return 1.;}
@vertex fn vs49(@builtin(vertex_index) i:u32, @builtin(instance_index) j:u32) -> @builtin(position) vec4f {
    let o = scene.items[j];
    let p = basis3(o)*geometry[i].p.xyz+o.c.yzw;
    return vec4f((p.xz-scene.eye.xz)/18.,.5,1.);
}
@fragment fn fs49() -> @location(0) f32 {return 1.;}

@vertex fn vs50(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
    return vec4f(screen(i).xy,1,1);
}
@fragment fn fs50(@builtin(position) pixel:vec4f) -> Surface {
    if scene.north.w>.5 {return stationarySurface(vec4f(0.));}
    let d = direction(pixel.xy);
    if view.data[6].y>=0. {return stationarySurface(vec4f(veiled(d)*scene.ground.w,1));}
    let air = mix(scene.horizon.xyz,scene.sky.xyz,smoothstep(-.07,.57,d.y));
    return stationarySurface(vec4f(sceneLinear(air)*scene.ground.w,1.));
}

struct Surface3 {
    @builtin(position) clip: vec4f, @location(0) p: vec3f, @location(1) n: vec3f,
    @location(2) color: vec4f, @location(3) uv: vec2f, @location(4) @interpolate(flat) index: u32,
    @location(5) delta: vec3f,
}
fn shape3(i:u32,j:u32) -> Surface3 {
    let o = scene.items[j];
    let v = geometry[i];
    let m = basis3(o);
    let p = m*v.p.xyz+o.c.yzw;
    let adj = mat3x3f(cross(m[1],m[2]),cross(m[2],m[0]),cross(m[0],m[1]));
    let normal = normalize(adj*v.n.xyz)*select(1.,-1.,determinant(m)<0.);
    let last = mat3x3f(o.oldA.xyz,vec3f(o.oldA.w,o.oldB.xy),vec3f(o.oldB.zw,o.oldC.x));
    let previous = last*v.p.xyz+o.oldC.yzw;
    return Surface3(project(p),p,normal,o.tint*v.color,vec2f(v.p.w,v.n.w),j,previous-p);
}
@vertex fn vs51(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Surface3 {return shape3(i,j);}
@vertex fn vs53(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Surface3 {return shape3(i,j);}

fn sceneGrain(p:vec2f) -> f32 {
    var v = fract(vec3f(p.xyx)*vec3f(.1031,.103,.0973));
    v += dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
}
fn sceneMist(rgb: vec3f, p:vec3f) -> vec3f {
    let d = distance(p,scene.eye.xyz)*scene.horizon.w;
    return mix(sceneLinear(scene.horizon.xyz),rgb,exp(-d*d));
}
fn surface3(f: Surface3) -> vec4f {
    let o = scene.items[f.index];
    let flags = u32(o.material.w);
    let texel = textureSample(baseMap,baseFilter,f.uv);
    let a = f.color.a*select(1.,texel.a,o.extra.w!=0.);
    if a<max(.001,o.extra.w) {discard;}
    let alpha = select(a,1.,o.extra.w>0.);
    var color = f.color.rgb*texel.rgb;
    if (flags&32u)!=0u {return vec4f(color*o.material.z*alpha,alpha);}
    let n = normalize(f.n);
    let v = normalize(scene.eye.xyz-f.p);
    let l = scene.sun.xyz;
    let nl = dot(n,l);
    let rough = clamp(o.material.x,.09,1.);
    let metal = o.material.y;
    let grain = o.extra.x+select(0.,.14,(flags&16u)!=0u);
    if grain>0. {
        let coord = f.p.xz+vec2f(f.p.y,scene.detail.w);
        color *= 1.+grain*(sceneGrain(floor(coord*37.))-.5);
    }
    var rgb = color;
    if (flags&2u)==0u {
        let vis = sceneVisibility(f.p,n);
        let sun = sceneLinear(scene.key.xyz)*scene.key.w*.21*vis;
        var ambient = mix(sceneLinear(scene.ground.xyz),sceneLinear(scene.sky.xyz),n.y*.5+.5);
        var fill = scene.sky.w*(vec3f(.32)+ambient*.21);
        if view.data[6].y>=0. {
            fill = irradiance(n)*scene.sky.w;
            ambient = reflection(reflect(-v,n),rough);
        }
        let glint = max(dot(normalize(v+l),n),0.);
        let gloss = pow(glint,2./(rough*rough))*(.04+metal*.8)/rough;
        let coat = o.extra.z*pow(glint,142.)*.62;
        let edge = pow(1.-clamp(dot(n,v),0.,1.),4.);
        let shine = mix(vec3f(1.),color,metal)*gloss+coat;
        let diffuse = max(0.,nl)+o.extra.y*(.18+.34*max(-nl,0.));
        rgb = color*(fill+sun*diffuse)*(1.-.68*metal)
            +sun*shine*max(0.,nl)+ambient*(.06+edge*.4)*(metal+o.extra.z*.48);
        for(var i=0u;i<u32(scene.counts.y);i++){
            let lamp = scene.lamps[i];
            let delta = lamp.pos.xyz-f.p;
            let r2 = dot(delta,delta);
            let fall = max(0.,1.-r2/max(.001,lamp.pos.w*lamp.pos.w));
            let ld = normalize(delta);
            rgb += sceneLinear(lamp.color.xyz)*lamp.color.w*fall*fall/(1.+r2)*
                (color*max(0.,dot(n,ld))+.18*pow(max(0.,dot(n,normalize(v+ld))),32.));
        }
    }
    rgb += color*o.material.z;
    if (flags&4u)==0u {rgb = sceneMist(rgb,f.p);}
    return vec4f(rgb*scene.ground.w*alpha,alpha);
}
@fragment fn fs51(f:Surface3) -> Surface {return Surface(surface3(f),vec4f(f.delta,1.));}
@fragment fn fs53(f:Surface3) -> Surface {
    let c = surface3(f);
    return Surface(c,vec4f(f.delta*c.a,c.a));
}

struct Blade3 { @builtin(position) clip:vec4f, @location(0) p:vec3f, @location(1) light:f32 }
@vertex fn vs52(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Blade3 {
    // Stable world-space jitter, including on either side of a scenery wrap.
    let drift = vec2f(0.,scene.detail.w);
    let origin = floor((scene.eye.xz+drift)*10.);
    let cell = origin+vec2f(f32(j%313u),f32(j/313u))-156.;
    let seed = sceneGrain(cell);
    let pos = (cell+vec2f(seed,sceneGrain(cell.yx)))*.1-drift;
    let uv = (pos-scene.eye.xz)*vec2f(1.,-1.)/36.+.5;
    let blocked = textureLoad(bareGround,vec2i(uv*1024.),0).r;
    let h = scene.lawn.y*(.38+.62*seed)*(1.-smoothstep(10.,15.,distance(pos,scene.eye.xz)));
    if blocked>.5 || h==0. {return Blade3(vec4f(0,0,2,1),vec3f(0),0.);}
    let tip = i==2u;
    let x = select(select(-.009,.009,i==1u),.04*(seed-.5),tip);
    let p = vec3f(pos.x,scene.lawn.x+select(0.,h,tip),pos.y)+scene.right.xyz*x;
    return Blade3(project(p),p,select(.5,1.55,tip)+.3*seed);
}
@fragment fn fs52(f:Blade3) -> Surface {
    let base = sceneLinear(vec3f(scene.lawn.zw,scene.counts.x));
    return stationarySurface(vec4f(sceneMist(base*f.light*(.5+.62*sceneVisibility(f.p,vec3f(0,1,0))),f.p),1.));
}
