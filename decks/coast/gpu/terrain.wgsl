// Low relief, crags and maritime forest behind the foreground beach.
@group(0) @binding(41) var<storage,read> terrain:array<Vertex>;
@group(0) @binding(43) var crags:texture_2d<f32>;
@group(0) @binding(44) var meadow:texture_2d<f32>;
@group(0) @binding(45) var<storage,read> trees:array<Tree>;
@group(0) @binding(52) var<storage,read> sunlit:array<vec2f>;
@group(0) @binding(63) var treeColor:texture_2d<f32>;
@group(0) @binding(64) var treeShape:texture_2d<f32>;
// Root and size. Then the height in metres where the day sun and the dusk
// sun first reach the crown, open sky, and a random shade.
struct Tree { root:vec4f, reach:vec4f }
struct Ridge {
    @builtin(position) clip:vec4f, @location(0) point:vec4f, @location(1) normal:vec4f, @location(2) sunlight:f32,
}
fn mountain(i:u32, mirror:bool) -> Ridge {
    let v = terrain[i];
    let p = v.point.xyz*select(vec3f(1),vec3f(1,-1,1),mirror);
    return Ridge(project(p),v.point,v.normal,sunlit[i][u32(probeIndex())]);
}
@vertex fn vs24(@builtin(vertex_index) i:u32) -> Ridge {return mountain(i,false);}
@vertex fn vs25(@builtin(vertex_index) i:u32) -> Ridge {return mountain(i,true);}

fn cragSample(p:vec3f, w:vec3f) -> vec4f {
    // The fourth-power blend suppresses projections almost parallel to
    // the surface. At grazing incidence those would be the costliest taps.
    let dx = dpdx(p);
    let dy = dpdy(p);
    var sum = vec4f(0);
    if w.x>=.004 {sum += textureSampleGrad(crags,ground,p.zy,dx.zy,dy.zy)*w.x;}
    if w.y>=.004 {sum += textureSampleGrad(crags,ground,p.xz,dx.xz,dy.xz)*w.y;}
    if w.z>=.004 {sum += textureSampleGrad(crags,ground,p.xy,dx.xy,dy.xy)*w.z;}
    return sum/dot(w,step(vec3f(.004),w));
}
// One geology for the cliffs and islands. Keep the brightness and relief of
// the aerial photographs, and take the color from weathered coastal stone.
fn stoneColor(lum:f32, bed:f32) -> vec3f {
    let dark = mix(vec3f(.052,.047,.042),vec3f(.085,.066,.048),bed);
    let pale = mix(vec3f(.310,.280,.235),vec3f(.360,.300,.215),bed);
    return mix(dark,pale,smoothstep(.02,.42,lum));
}
fn hillside(f:Ridge, mirror:bool) -> vec4f {
    let p = f.point.xyz;
    let ng = normalize(f.normal.xyz);
    let slope = pow(abs(ng),vec3f(4.0));
    let w = slope/dot(slope,vec3f(1));
    let broad = cragSample(p/34.0,w);
    let close = cragSample(p.yzx/9.3+.37,w.yzx);
    let turf = textureSample(meadow,ground,p.xz*.057);
    let tint = textureSample(noise,tile,p.xz*.011);
    let lum = energy(pow(broad.rgb,vec3f(2.2)))*(.45+3.4*energy(pow(close.rgb,vec3f(2.2))));
    // Tilted beds, cut back where the stone is softer.
    let bed = p.y*.72+p.x*.13-p.z*.07+2.2*(tint.b-.5)+1.1*(broad.a-.5);
    let strata = .5+.5*sin(bed*1.9)*sin(bed*.61+1.0);
    let height = .9*broad.a+.28*close.a+.35*strata*(1.0-w.y);
    let n = bump(p,ng,height*(1.0-w.y*.4));
    let cover = smoothstep(.50,.78,ng.y+.33*(turf.a-.5)+.22*(tint.b-.5))*smoothstep(3.0,8.0,p.y+3.0*(tint.w-.5));
    let grass = pow(turf.rgb,vec3f(2.2));
    let scrub = mix(vec3f(energy(grass)),grass,.55)*mix(vec3f(.62,.60,.40),vec3f(.40,.50,.28),tint.w);
    var color = mix(stoneColor(lum,strata)*(.68+.32*strata),scrub,cover);
    color = mix(color,vec3f(.020,.022,.012),f.normal.w*cover*.72);
    // Weed and spray keep the foot of the rock dark.
    let wet = 1.0-smoothstep(.5,2.6,p.y+1.6*(broad.a-.5));
    color *= mix(vec3f(1),vec3f(.30,.31,.27),wet);
    let access = f.point.w*(.62+.38*smoothstep(.25,.7,broad.a));
    let share = sunE()/PI*sat(dot(n,sun()))*f.sunlight*clouds(p);
    if mirror && p.y<0.0 {discard;}
    let rgb = color*(share+irradiance(n)*access);
    return vec4f(haze(rgb,p),1.0+sat(energy(share)/max(.001,energy(share+irradiance(n)))));
}
@fragment fn fs24(f:Ridge) -> Surface {return stationarySurface(hillside(f,false));}
@fragment fn fs25(f:Ridge) -> @location(0) vec4f {return vec4f(hillside(f,true).rgb,travelled(f.point.xyz,0.0));}

struct Crown {
    @builtin(position) clip:vec4f, @location(0) uv:vec2f, @location(1) p:vec3f,
    @location(2) @interpolate(flat) id:u32, @location(3) local:vec2f,
}
fn tree(i:u32, id:u32, mirror:bool) -> Crown {
    let root = trees[id].root;
    let salt = hash(root.xz);
    let kind = u32(salt*7.999);
    let uv = grid(i,1u,1u);
    let side = normalize(vec3f(root.z-eye().z,0,eye().x-root.x));
    let x = (uv.x-.5)*select(1.0,-1.0,fract(salt*61.0)>.5);
    let p = root.xyz+root.w*(side*(uv.x-.5)*.5*mix(.92,1.28,fract(salt*37.0))+UP*uv.y);
    let cell = vec2f(f32(kind%4u),f32(kind/4u));
    let at = (cell+vec2f(clamp(x+.5,.012,.988),1.0-clamp(uv.y,.004,.996)))/vec2f(4,2);
    return Crown(project(p*select(vec3f(1),vec3f(1,-1,1),mirror)),at,p,id,vec2f(x,uv.y));
}
@vertex fn vs26(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> Crown {return tree(i,id,false);}
@vertex fn vs27(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> Crown {return tree(i,id,true);}

// Light a card as the volume it stands for. Needles pass light on, so thin
// edges glow when the sun is behind them and the heart of the crown does not.
fn canopy(f:Crown, mirror:bool) -> vec4f {
    let leaf = textureSample(treeColor,linearClamp,f.uv);
    let shape = textureSample(treeShape,linearClamp,f.uv);
    let texels = length(fwidth(f.uv)*1024.0);
    // Smaller mips blur the leader into a blob. Hold the crown to a spire.
    let spire = .5*pow(1.0-f.local.y,.72)+.012;
    let cover = leaf.a*(1.0+.16*max(0.0,log2(texels)))*(1.0-smoothstep(.75,1.15,abs(f.local.x)/spire));
    let grainy = fract(52.9829189*fract(dot(floor(f.clip.xy)+5.588238*(view.data[10].x%32.0),vec2f(.06711056,.00583715))));
    if cover<select(.10+.78*grainy,.42,mirror) {discard;}
    let data = trees[f.id];
    let toEye = eye()-f.p;
    let v = normalize(toEye);
    let facing = normalize(vec3f(toEye.x,0,toEye.z));
    let side = vec3f(-facing.z,0,facing.x)*sign(f.local.x*(f.uv.x*4.0-floor(f.uv.x*4.0)-.5)+1.e-6);
    let flat = shape.xy*2.0-1.0;
    let n = normalize(side*flat.x+UP*(flat.y+.12)+facing*sqrt(max(.05,1.0-dot(flat,flat))));
    // Neighbours shade the lower boughs, unevenly.
    let start = data.reach[u32(probeIndex())]+1.6*(shape.z-.5);
    let sunlight = smoothstep(-1.6,2.2,f.local.y*data.root.w-start);
    let open = shape.z*(.42+.58*smoothstep(.05,.75,f.local.y));
    let nl = dot(n,sun());
    let thin = smoothstep(.25,.9,1.0-abs(dot(n,v)));
    let behind = pow(sat(dot(-v,sun())),4.0);
    let salt = hash(data.root.zx);
    let pigment = pow(leaf.rgb,vec3f(2.2))*mix(vec3f(.78,.93,.80),vec3f(1.02,1.0,.74),salt)*(.75+.5*data.reach.w)*.98;
    let gather = .22+.78*open;
    let share = sunE()/PI*sunlight*clouds(data.root.xyz)*gather*(sat(nl*.82+.18)+vec3f(1.0,1.02,.55)*(.12*sat(.35-nl)+(.08+.7*thin)*behind));
    let rgb = pigment*(share+irradiance(n)*open*(.35+.65*data.reach.z));
    return vec4f(haze(rgb,f.p),1.0+sat(energy(share)/max(.001,energy(share+irradiance(n)))));
}
@fragment fn fs26(f:Crown) -> Surface {return stationarySurface(canopy(f,false));}
@fragment fn fs27(f:Crown) -> @location(0) vec4f {return vec4f(canopy(f,true).rgb,travelled(f.p,0.0));}
