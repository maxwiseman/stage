// Draw all placed shapes in an atlas together. Each index selects a
// placement in the high 16 bits and a shared vertex in the low 16 bits.
struct Placement { anchor:vec4f, size:vec4f }
struct Scanned {
    @builtin(position) clip: vec4f,
    @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f,
    @location(3) relative: vec3f,
    // Height of the water that would mirror this object.
    @location(4) @interpolate(flat) pool: f32
}
@group(0) @binding(34) var<storage,read> rocks:array<Vertex>;
@group(0) @binding(35) var<storage,read> stonePlacements:array<Placement>;
@group(0) @binding(39) var rockColor:texture_2d<f32>;
@group(0) @binding(40) var rockDetail:texture_2d<f32>;

fn orient(v:vec3f, angle:f32) -> vec3f {
    let c = cos(angle);
    let s = sin(angle);
    return vec3f(v.x*c+v.z*s, v.y, v.z*c-v.x*s);
}
fn scanned(vertex:Vertex, transform:Placement, plant:bool) -> Scanned {
    let center = transform.anchor;
    let size = transform.size;
    var local = orient(vertex.point.xyz*size.xyz,center.w);
    let n = orient(vertex.normal.xyz/size.xyz,center.w);
    let uv = vec2f(vertex.point.w,vertex.normal.w);
    var world = local+center.xyz;
    let pool = select(0.0,max(0.0,elevation(center.xz))+sampleSurf(center.xz).x,size.w>.5);
    if size.w>.5 {
        world.y += elevation(select(world.xz,center.xz,plant));
    }
    return Scanned(project(world),world,n,uv,local,pool);
}
fn stone(i:u32) -> Scanned {return scanned(rocks[i&65535u],stonePlacements[i>>16u],false);}
@vertex fn vs21(@builtin(vertex_index) i:u32,@builtin(instance_index) tile:u32) -> Shade {return shade(stone(i).p,tile);}
@fragment fn fs21(f:Shade) -> @location(0) f32 {
    if astray(f.clip,f.tile) {discard;}
    return 1.0;
}
@vertex fn vs22(@builtin(vertex_index) i:u32) -> Scanned {return stone(i);}
@vertex fn vs23(@builtin(vertex_index) i:u32) -> Scanned {
    var out = stone(i);
    out.clip = project(vec3f(out.p.x,2.0*out.pool-out.p.y,out.p.z));
    return out;
}

// Reconstruct the tangent frame from derivatives. The scan's glTF UVs
// increase downwards and its normal texture is OpenGL +Y.
fn mapped(p:vec3f, ng:vec3f, uv:vec2f, slope:vec2f) -> vec3f {
    let dx = dpdx(p);
    let dy = dpdy(p);
    let du = dpdx(uv);
    let dv = dpdy(uv);
    let px = cross(dy,ng);
    let py = cross(ng,dx);
    let t = px*du.x+py*dv.x;
    let b = px*du.y+py*dv.y;
    let inv = inverseSqrt(max(1.0e-24,max(dot(t,t),dot(b,b))));
    let signZ = select(-1.0,1.0,dot(dx,px)>0.0);
    return normalize(ng+(slope.x*t-slope.y*b)*inv*signZ);
}
// The scans come with some of the ground they lay on. Bury that part.
fn above_ground(p:vec3f) -> f32 {return select(0.0,elevation(p.xz)+.004,abs(p.z)<60.0);}
fn weathered(f:Scanned, mirror:bool) -> vec4f {
    if mirror && f.p.y<max(f.pool,above_ground(f.p)) {discard;}
    let p = f.p;
    let v = normalize(eye()*select(vec3f(1),vec3f(1,-1,1),mirror)-p);
    let col = textureSample(rockColor,ground,f.uv);
    let nt = textureSample(rockDetail,ground,f.uv);
    let ng = normalize(f.n);
    // The scans hold about a texel per centimetre at their own size and far
    // less once enlarged. Add stone at a fixed world scale.
    let slope = pow(abs(ng),vec3f(4.0));
    let w = slope/dot(slope,vec3f(1));
    let near = cragSample(p/3.7,w);
    let close = cragSample(p.yzx/1.13+.31,w.yzx);
    let fine = energy(pow(near.rgb,vec3f(2.2)))*(.35+4.0*energy(pow(close.rgb,vec3f(2.2))));
    let grown = sat((length(f.relative)-.6)*.5);
    // Beach stones are too small for that. Give them grain and veins instead,
    // and let each be of its own rock.
    let grit = cragSample(p.zxy*2.3+.17,w);
    let kind = textureSampleLevel(noise,tile,f.p.xz*.83,2.0);
    let n = bump(p,mapped(p,ng,f.uv,(nt.xy-.5)*2.32),mix(grit.a*.012,near.a*.10+close.a*.022,.15+.85*grown));
    let variation = textureSample(noise,tile,(p.xz+p.yy*.56)*.034);
    let level = p.y+.28*(variation.b-.5)+.12*(near.a-.5);
    let damp = (1.0-smoothstep(.10,.75,level))*smoothstep(-5.3,-2.3,coastal(p.xz));
    let weed = (1.0-smoothstep(-.05,.34,level))*smoothstep(-2.5,1.0,coastal(p.xz));
    var albedo = pow(col.rgb,vec3f(2.2))*(.82+.42*variation.b)*mix(1.0,clamp(.38+7.0*fine,.42,1.75),.35+.45*grown);
    let vein = clamp(.30+5.5*energy(pow(grit.rgb,vec3f(2.2))),.45,1.7);
    albedo *= mix(vein*mix(vec3f(.58,.56,.54),vec3f(1.12,1.02,.90),smoothstep(.3,.7,kind.b)),vec3f(1),grown);
    albedo = mix(vec3f(energy(albedo)),albedo,.80);
    albedo = mix(albedo*mix(vec3f(1),vec3f(.40,.38,.35),damp),vec3f(.018,.021,.010),weed*.75);
    // Blown and washed sand banks up around the foot and lies in the hollows.
    let above = p.y-elevation(p.xz);
    let banked = (1.0-smoothstep(-.005,.012+.05*variation.a*grown,above+.02*(close.a-.5)))*(1.0-weed)*.85;
    let dusted = .45*grown*smoothstep(.72,.95,n.y)*smoothstep(.45,.75,variation.b)*(1.0-smoothstep(.2,1.2,above));
    albedo = mix(albedo,vec3f(.365,.300,.215)*mix(1.0,.48,damp),max(banked,dusted));
    let rough = mix(max(nt.z,.55),.30,damp);
    let light = visibility(p,ng);
    let cavity = (.25+.75*col.a)*(.70+.30*smoothstep(.2,.65,near.a));
    let share = sunE()/PI*light*sat(dot(n,sun()));
    let nv = sat(dot(n,v));
    let brdf = environmentBRDF(nv,rough);
    let env = reflection(reflect(-v,n),rough)*(.03*brdf.x+brdf.y)*cavity;
    let spec = min(sunGlint(n,v,rough,.03),3.3)*light;
    let rgb = (share+irradiance(n)*cavity)*albedo+env+sunE()*spec;
    return vec4f(haze(rgb,p),1.0+sat(energy(share)/max(.001,energy(share+irradiance(n)))));
}
@fragment fn fs22(f:Scanned) -> Surface {return stationarySurface(weathered(f,false));}
@fragment fn fs23(f:Scanned) -> @location(0) vec4f {return vec4f(weathered(f,true).rgb,travelled(f.p,f.pool));}
