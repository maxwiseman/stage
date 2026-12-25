// Coordinates are in metres, Y up. Uniform offsets are defined in plan.blood
// and coast.blood. Geometry is reconstructed in the vertex stage.
const PI = 3.14159265359;
const TAU = 6.28318530718;
const UP = vec3f(0,1,0);
@group(0) @binding(4) var surf: texture_2d<f32>;
@group(0) @binding(5) var opaque: texture_2d<f32>;
@group(0) @binding(9) var sea: texture_2d<f32>;
@group(0) @binding(13) var sandColor: texture_2d<f32>;
@group(0) @binding(14) var sandNormal: texture_2d<f32>;
@group(0) @binding(15) var noise: texture_2d<f32>;
@group(0) @binding(16) var transect: texture_2d<f32>;
// Heights in metres from tools/coast/beach.py. R: trodden dry sand. G: the
// damp strip with prints and litter. B: open sky. A: shade of the litter.
@group(0) @binding(17) var trodden: texture_2d<f32>;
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
fn grid(i: u32, nx: u32, nz: u32) -> vec2f {
    let offset = array<vec2u,6>(vec2u(0,0),vec2u(1,0),vec2u(0,1),vec2u(1,0),vec2u(1,1),vec2u(0,1));
    let cell = i/6u;
    return vec2f(vec2u(cell%nx,cell/nx)+offset[i%6u])/vec2f(f32(nx),f32(nz));
}
// Each instance supplies 16 x 16 cells. Shared edges use the same UV
// expression, including the outermost edge of the full mesh.
fn patchUV(i:u32, id:u32, nx:u32, nz:u32) -> vec2f {
    let columns = nx/16u;
    let origin = vec2u(id%columns,id/columns)*16u;
    return vec2f(origin+vec2u(i%17u,i/17u))/vec2f(f32(nx),f32(nz));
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
@vertex fn vs5(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
    return vec4f(screen(i).xy,1,1);
}
@fragment fn fs5(@builtin(position) p:vec4f) -> @location(0) vec4f {
    let ray = direction(p.xy);
    return vec4f(atmosphere(ray),1);
}

// The sea floor continues under the shallows. Cross-shore distance remains
// consistent between water, wetness, geometry, plant scatter and shading.
fn shore(z: f32) -> f32 {
    return 0.62*sin(z*0.14)+1.25*sin(z*0.059)+0.13*sin(z*0.46)+bend(z);
}
// Past the cove the coast falls away behind the headlands on both sides.
// The land and water grids slide with it, so they always reach the shore.
fn bend(z: f32) -> f32 {
    let far = max(0.0,abs(z)-62.0);
    return -.0042*far*far/(1.0+.004*far);
}
fn coastal(p: vec2f) -> f32 {return p.x-shore(p.y);}
fn dune(x: f32) -> f32 { return smoothstep(5.6,13.0,-x); }
fn elevation(p: vec2f) -> f32 {
    let x = coastal(p);
    let banks = 1.3+0.67*sin(p.x*0.45+p.y*0.15)+0.37*sin(p.y*0.41-p.x*0.12)+0.22*cos(p.x*1.33+p.y*0.26);
    let k = textureSampleLevel(noise,tile,p*0.052,2).b-0.5;
    return -0.065*x+dune(x)*(banks+k*0.78)+k*0.026;
}
// Feet, wind and waves shape the last few centimetres of sand. The mesh
// follows them near the camera, and light is traced through them everywhere.
const TRODDEN_M = 12.288;
fn troddenUV(p:vec2f) -> vec2f {return vec2f(coastal(p),p.y)/TRODDEN_M;}
// How much of each layer lies here: loose dry sand, then the damp strip.
fn trampled(p:vec2f) -> vec2f {
    let x = coastal(p);
    let rag = textureSampleLevel(noise,tile,p/9.0,2.0).b-.5;
    let dry = smoothstep(6.05,6.95,-x+1.3*rag);
    // The wind has smoothed the steep dune, except where people climbed it.
    let climbed = smoothstep(.40,.62,textureSampleLevel(noise,tile,p/31.0+.37,2.0).b+.10*rag);
    let dune = mix(1.0,.22+.55*climbed,smoothstep(8.5,11.5,-x));
    return vec2f(dry*dune,(1.0-dry)*smoothstep(-.1,1.2,-x));
}
fn footing(p:vec2f, lod:f32) -> f32 {
    return dot(textureSampleLevel(trodden,tile,troddenUV(p),lod).xy,trampled(p));
}
// Sun that clears the sand around this point. The sun is half a degree wide,
// so the edge of the shade softens with distance.
fn clearing(uv:vec2f, here:f32, on:vec2f, lod:f32, seed:f32) -> f32 {
    let flat = max(.05,length(sun().xz));
    let climb = sun().y/flat;
    let way = sun().xz/flat/TRODDEN_M;
    let reach = min(.075/climb,.62);
    var lit = 1.0;
    // Keep the closest probe even when the rest are spread over time.
    // On a cut the first frame still evaluates the complete shadow.
    let stride = i32(shadowRays(1u,2u,3u));
    let phase = i32(view.data[10].x)%stride;
    for (var i=0;i<18;i=select(i+stride,1+phase,i==0)) {
        let u = (f32(i)+.3+.7*seed)/18.0;
        let s = reach*u*u+.003;
        let h = dot(textureSampleLevel(trodden,tile,uv+way*s,lod).xy,on);
        lit = min(lit,.5+(here+s*climb-h)/(s*.019+.0022));
    }
    return smoothstep(0.0,1.0,sat(lit));
}
fn sampleSurf(p: vec2f) -> vec4f {
    return textureSampleLevel(surf,linearClamp,vec2f((coastal(p)+8.0)/40.96,0.5+p.y/128.0),0);
}
fn sunken(relief:texture_2d<f32>, uv:vec2f, path:vec2f, dx:vec2f, dy:vec2f, on:f32) -> vec2f {
    if on<.02 {return uv;}
    var at = uv;
    var before = 0.0;
    for (var i=0;i<10;i++) {
        let down = 1.0-textureSampleGrad(relief,ground,at,dx,dy).a;
        let over = f32(i)/10.0-down;
        // Meet between the last two steps, or the steps show.
        if over>=0.0 {return at+path*.1*over/max(.001,over-before);}
        before = over;
        at -= path*.1;
    }
    return at;
}
struct WorldPoint { @builtin(position) clip: vec4f, @location(0) world: vec3f, @location(1) normal: vec3f }
// Shadow maps draw the ground and sea with half as many cells a side.
fn beachPoint(uv:vec2f) -> vec3f {
    let z = uv.y*2.0-1.0;
    let xz = vec2f(-31.0+uv.x*54.0+64.0*pow(uv.x,10.0)-75.0*pow(1.0-uv.x,12.0),z*(25.0+60.0*z*z+170.0*pow(abs(z),7.0)));
    let at = xz+vec2f(bend(xz.y),0);
    return vec3f(at.x,elevation(at),at.y);
}
@vertex fn vs18(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> Shade {
    let n = u32(view.data[5].x)/2u;
    let tiles = (n/16u)*(n/16u);
    let uv = patchUV(i,id%tiles,n,n);
    if id<tiles {return shade(beachPoint(uv),0u);}
    // The fine tile gets its own patch of ground, a little low, so only a
    // crest or a hollow shades the sand and never the difference in meshes.
    // Reach towards the sun, where whatever casts a long shadow stands.
    let c = groveCenter();
    let at = c.xz+(uv-.5)*GROVE*2.4+sun().xz*GROVE*.6;
    return shade(vec3f(at.x,elevation(at)-.03,at.y),1u);
}
@fragment fn fs18(f:Shade) -> @location(0) f32 {
    if astray(f.clip,f.tile) {discard;}
    return 1.0;
}
// The visible ground has cells of about two centimetres near the camera,
// growing with distance.
fn spreading(s:f32) -> f32 {return 7.0*s+30.0*s*s*s+235.0*pow(abs(s),8.0)*s;}
fn groundXZ(s: vec2f) -> vec2f {
    let ahead = basis()[2].xz;
    let focus = eye().xz+ahead/max(.05,length(ahead))*3.4;
    return focus+vec2f(spreading(s.x),spreading(s.y));
}
@vertex fn vs6(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> WorldPoint {
    if hiddenPatch(id,false) {return WorldPoint(vec4f(-2,-2,2,1),vec3f(0),UP);}
    let n = u32(view.data[5].x)*3u;
    let s = patchUV(i,id,n,n)*2.0-1.0;
    let xz = groundXZ(s);
    let cell = length(vec2f(7.0)+90.0*s*s+2115.0*pow(abs(s),vec2f(8.0)))*2.0/f32(n);
    let fine = 1.0-smoothstep(.10,.30,cell);
    var pos = vec3f(xz.x,elevation(xz),xz.y);
    if fine>0.0 {pos.y += fine*footing(xz,clamp(log2(cell/.006),0.0,6.0));}
    let dx = vec2f(0.18,0);
    let dy = vec2f(0,0.18);
    let smoothN = normalize(vec3f(elevation(xz-dx)-elevation(xz+dx),0.36,elevation(xz-dy)-elevation(xz+dy)));
    return WorldPoint(project(pos),pos,smoothN);
}

@group(0) @binding(24) var dampColor: texture_2d<f32>;
@group(0) @binding(25) var dampNormal: texture_2d<f32>;
@group(0) @binding(26) var shellColor: texture_2d<f32>;
@group(0) @binding(27) var shellNormal: texture_2d<f32>;
@group(0) @binding(30) var ground: sampler;

@fragment fn fs6(in: WorldPoint) -> @location(0) vec4f {
    let p = in.world;
    let v = normalize(eye()-p);
    let xz = p.xz;
    let x = coastal(xz);
    let left = sampleResidue(xz);
    let depth = left.z;
    let wetness = left.w;
    let sunk = smoothstep(.004,.035,depth)*step(p.y,.4);
    // Broad, soft variation: shade in one channel, dryness in the other.
    let vast = textureSampleLevel(noise,tile,xz.yx/47.0+.19,2.0);
    let relief = vec4f(.5,.5,vast.b,vast.w);
    let wind = textureSample(noise,tile,xz/23.0);
    let detail = textureSample(noise,tile,xz/4.92);
    let foot = length(fwidth(xz));
    // Wind ripples: asymmetric, forked, and only on open dry slopes. Work
    // with their height, so slope and shade come from the same shape.
    let bend = xz.x+.32*xz.y+.62*wind.b+.23*detail.b;
    let phase = bend*TAU/.17;
    let rippled = smoothstep(.36,.62,wind.w+.25*(detail.w-.5))*smoothstep(3.6,6.0,-x)*(1.0-smoothstep(.02,.085,foot));
    let ridge = (cos(phase)+.42*cos(2.0*phase+.9))*rippled;
    // Swash, dark wet sand and the last high-water mark have different
    // timescales. Do not darken the whole beach as one straight strip.
    let margin = x+5.7+(relief.a-.5)*1.6+.58*(wind.b-.5)+.18*(detail.b-.5);
    // Waves soaked this far a little while ago. Sand dries from the top down,
    // in patches, and stays dark where the ground dips.
    let tide = smoothstep(-1.5,1.7,margin+.9*(detail.w-.5));
    let damp = sat(.80*tide+.62*wetness);
    let film = smoothstep(.70,.985,wetness+.06*(detail.b-.5)+.12*(relief.a-.5))*tide;
    let line = 1.0-smoothstep(.07,1.34,abs(margin+1.58*(wind.b-.5)));
    let grit = (1.0-smoothstep(.02,.3,depth))*sat(line*.88+.30*dune(x))*smoothstep(.36,.68,.59*detail.b+.41*wind.b);
    let dryUV = xz/2.0+.066*(wind.rb-.5);
    let wetUV = xz.yx/1.87+.14*(wind.xy-.5);
    let shellUV = xz/3.0+.014*(detail.rb-.5);
    let offset = v.xz/max(.24,abs(v.y));
    // Walk into the relief, so pebbles and prints hide what is behind them.
    let dx = dpdx(xz);
    let dy = dpdy(xz);
    let close = 1.0-smoothstep(.003,.012,foot);
    let dug = sunken(shellNormal,shellUV,offset*.024/3.0*close,dx/3.0,dy/3.0,close*step(.03,grit));
    let dryN = textureSample(sandNormal,ground,dryUV);
    let wetN = textureSample(dampNormal,ground,wetUV);
    // Gradients must come from the whole quad even where only one pixel
    // contains shells. Skip the anisotropic reads on bare sand.
    let du = dpdx(dug);
    let dv = dpdy(dug);
    var gritN = vec4f(.5);
    var bits = vec4f(0);
    if grit>0.0 {
        gritN = textureSampleGrad(shellNormal,ground,dug,du,dv);
        bits = textureSampleGrad(shellColor,ground,dug,du,dv);
    }
    let dry = textureSample(sandColor,ground,dryUV+offset*(dryN.a-.56)*.003);
    let wet = textureSample(dampColor,ground,wetUV+offset.yx*(wetN.a-.5)*.006);
    // Grains up close: the texture tile stops short of single grains.
    let near = 1.0-smoothstep(.002,.014,foot);
    var grain = vec4f(.5);
    if near>0.0 && damp<1.0 {grain = textureSampleGrad(noise,ground,xz*2.9,dx*2.9,dy*2.9);}
    // Pale quartz sand. Water between the grains traps light, and darkens
    // and warms it by about half.
    let pale = pow(dry.rgb,vec3f(2.2))*vec3f(2.95,2.85,2.90)*(1.0+.62*near*(grain.w-.5));
    let soaked = pow(mix(dry.rgb*1.52,wet.rgb*1.22,.55),vec3f(2.2))*mix(vec3f(.47,.425,.385),vec3f(.92,.90,.86),sunk);
    let shells = pow(bits.rgb,vec3f(2.2))*vec3f(1.40,1.36,1.38);
    // Heavy dark minerals settle in the troughs of ripples and along streaks.
    let streak = smoothstep(.56,.82,relief.b*.4+wind.b*.6)*.22+.16*sat(-ridge)*rippled;
    let sand = mix(mix(pale*(1.0-streak),soaked,damp),shells*mix(1.0,.55,damp),grit);
    let occlusion = mix(mix(dry.a,wet.a,damp),bits.a,grit);
    let base = sand*(.86+.22*relief.a+.13*(wind.b-.5))*(1.0-.16*film);

    let slope = mix(mix((dryN.xy-.5)*1.7,(wetN.yx-.5)*1.5,damp),(gritN.xy-.5)*1.8,grit)+
        (detail.xy-.5)*.30*(1.0-damp)+(grain.xy-.5)*.42*near*(1.0-damp);
    let crest = -(sin(phase)+.84*sin(2.0*phase+.9))*.17*rippled;
    let dn = (slope+vec2f(crest,.32*crest)*vec2f(-1,-1)+.34*(relief.yx-.5)*(1.0-.6*damp))*(1.0-.965*film);
    // Dimples, prints and litter, in metres. Slopes come from the same heights
    // as the mesh, so the light agrees with the outline.
    // Once submerged, the model has no tread, local shadow or surface
    // reflection. Only run those paths on exposed sand and in the swash.
    var albedo = base;
    var ng = normalize(in.normal);
    var height = 0.0;
    var shade = 1.0;
    // With no relief the first tap is the lowest point of clearing's
    // penumbra. Retain that grazing-angle dimming in the evening.
    let climb = sun().y/max(.05,length(sun().xz));
    let seed = spin(p);
    let first = min(.075/climb,.62)*sq((.3+.7*seed)/18.0)+.003;
    var clear = smoothstep(0.0,1.0,.5+first*climb/(first*.019+.0022));
    if sunk<1.0 {
        let on = trampled(xz)*(1.0-sunk);
        if any(on>vec2f(0)) {
            let treadUV = troddenUV(xz);
            let lod = clamp(log2(max(foot,.001)/.006)+.35,0.0,9.0);
            let tread = textureSampleLevel(trodden,tile,treadUV,lod);
            let gap = max(.006,foot);
            height = dot(tread.xy,on);
            let hx = dot(textureSampleLevel(trodden,tile,treadUV+vec2f(gap/TRODDEN_M,0),lod).xy,on)-height;
            let hz = dot(textureSampleLevel(trodden,tile,treadUV+vec2f(0,gap/TRODDEN_M),lod).xy,on)-height;
            // Dark stones, pale shell and weed keep their colour.
            let bare = smoothstep(.08,.30,abs(tread.a-1.0))*on.y;
            albedo = mix(base,vec3f(.215,.190,.160)*tread.a*mix(1.0,.62,damp),bare);
            ng = normalize(ng-vec3f(hx,0,hz)/gap);
            shade = mix(1.0,tread.b,on.x)*(1.0-.55*sat(-tread.g*45.0-.15)*on.y);
            clear = clearing(treadUV,height,on,lod,seed);
        }
        shade *= 1.0-.72*cover(p+UP*max(0.0,-height))*(1.0-sunk);
    }
    let n = normalize(ng+vec3f(dn.x,0,-dn.y));
    // Under water, light arrives through the surface. The surface itself is in
    // the shadow map for the sake of the rollers, so look from just above it.
    // Lift the point a little too, so a low sun does not draw every dimple.
    let light = visibility(p+UP*((depth+.05)*sunk+.012*dusk()+max(0.0,-height)),normalize(in.normal))*clear;
    // Rough grains send light back towards the sun, so sand looks flatter
    // than a matte surface (Oren and Nayar). It dies away as sand gets wet.
    // Grains and unseen ripples catch a low sun beyond the edge of shade.
    let facing = dot(normalize(mix(n,ng,.62*dusk())),sun());
    let nl = .5*(facing+sqrt(facing*facing+.016));
    let nv = sat(dot(n,v));
    let flat = max(0.0,dot(v,sun())-nl*nv)/max(max(nl,nv),.08);
    let lit = nl*(.79+.36*flat*(1.0-damp))*light;
    // Each pebble and dimple keeps the sun off what lies behind it.
    var hidden = 0.0;
    if close>0.0 {
        let slant = sun().xz/max(.3,sun().y);
        if grit>0.0 {
            let pebble = textureSampleGrad(shellNormal,ground,dug+slant*.011/3.0,dx/3.0,dy/3.0).a-gritN.a;
            hidden += sat(pebble*3.0)*grit;
        }
        if damp<1.0 {
            let dimple = textureSampleGrad(sandNormal,ground,dryUV+slant*.013/2.0,dx/2.0,dy/2.0).a-dryN.a;
            hidden += sat(dimple*2.2)*(1.0-damp)*(1.0-grit);
        }
        hidden *= close;
    }
    let share = sunE()/PI*lit*(1.0-.75*hidden);
    let sheltered = irradiance(n)*occlusion*shade*(.90+.10*ridge);
    let lineUV = (xz+vec2f(.2,0)*wetness)/vec2f(3.1,2.6);
    let lineDx = dpdx(lineUV);
    let lineDy = dpdy(lineUV);
    var reflected = vec3f(0);
    if sunk<1.0 {
        let rough = mix(mix(.92,.36,damp),.065,film);
        let brdf = environmentBRDF(nv,rough);
        var seen = reflection(reflect(-v,n),rough);
        if film>0.0 {
            let object = mirroredObject(p,v,n,.02)*film;
            seen = seen*(1.0-object.a)+object.rgb;
            // Bubbles stranded by the last wave, drying out one by one.
            let lines = textureSampleGrad(lace,ground,lineUV,lineDx,lineDy);
            let scum = smoothstep(.0,.05,film*.13+.10*left.x*film-lines.g)*(1.0-smoothstep(.05,.3,foot))*(1.0-sunk);
            albedo = mix(albedo,vec3f(.72),.6*scum);
        }
        let mirrored = seen*(.02*brdf.x+brdf.y)*mix(.35,1.0,max(film,damp*.7))*(1.0-sunk);
        let glint = min(sunGlint(n,v,max(rough,.16),.02),6.0)*light*(1.0-sunk);
        reflected = mirrored+sunE()*glint;
    }
    let color = (sheltered+share)*albedo+reflected;
    let part = energy(share)/max(.001,energy(share+sheltered));
    // Alpha marks ground that stays above the sea, plus its share of sun.
    return vec4f(haze(color,p),select(0.0,1.0+part,p.y>.36));
}
