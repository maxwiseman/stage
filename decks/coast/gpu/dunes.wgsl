// Beach grass and shrubs. Tuft and leaf IDs stay fixed across frames, cameras
// and quality changes, so a leaf never jumps when the view does.
struct Leaf {
    @builtin(position) clip: vec4f,
    @location(0) world: vec3f,
    @location(1) tint: vec3f,
    @location(2) normal: vec3f,
    @location(3) along: vec3f,
}
// Where a tuft grows, and how thickly. XZ of the root, density, and mass,
// which is zero for a bare patch.
fn tuft(id:u32) -> vec4f {
    let cell = vec2f(f32(id),0.78);
    let salt = vec2f(hash(cell+8.2),hash(cell+14.63));
    let zx = (vec2f(f32(id/16u)-21.0,f32(id%16u))+salt)*vec2f(0.67,0.58)+vec2f(0,6.14);
    let root = vec2f(shore(zx.x)-zx.y,zx.x);
    let density = textureSampleLevel(noise,tile,root*0.017,3).b;
    let mass = smoothstep(5.8,9.3,zx.y+density*1.42)*(0.18+1.26*density);
    return vec4f(root,density,select(mass,0.0,hash(cell+33.1)>mass || mass<0.27));
}
fn reed(i: u32, id: u32, far: bool, least: f32) -> Leaf {
    let segments = select(4u,2u,far);
    let blade = (i/2u)/(segments+1u);
    let uv = vec2f(f32(i%2u), f32((i/2u)%(segments+1u))/f32(segments));
    let t = uv.y;
    let none = Leaf(vec4f(-2,-2,2,1),vec3f(0),vec3f(0),UP,vec3f(0));
    let cell = vec2f(f32(id),select(0.78,1.84,far));
    let salt = vec2f(hash(cell+8.2),hash(cell+14.63));
    let vigour = hash(cell+107.41);
    var zx = vec2f(f32(id/16u)-21.0,f32(id%16u))+salt;
    zx = zx*vec2f(0.67,0.58)+vec2f(0,6.14);
    if far {
        let row = f32(id/9u);
        zx = vec2f((row%54.0+salt.x)*1.4+14.0,(f32(id%9u)+salt.y)*1.03+6.4);
        zx.x *= select(-1.0,1.0,row>=54.0);
    }
    let root = vec2f(shore(zx.x)-zx.y,zx.x);
    let density = textureSampleLevel(noise,tile,root*0.017,3).b;
    let mass = smoothstep(5.8,9.3,zx.y+density*1.42)*(0.18+1.26*density);
    if hash(cell+33.1)>mass || mass<0.27 {return none;}

    let seed = vec2f(f32(id),f32(blade));
    let spread = hash(seed+15.73);
    let angle = TAU*hash(seed+72.12);
    let dir = vec2f(cos(angle),sin(angle));
    let bunch = select(1.0,1.7,far);
    let start = root+dir*sqrt(spread)*(.045+.085*salt.y)*bunch;
    let toEye = eye()-vec3f(start.x,elevation(start)+.3,start.y);
    let range = length(toEye);
    // Never thinner than a pixel. Draw fewer leaves instead as they shrink.
    let natural = select(.0034,.0052,far)*(.75+.7*hash(seed+8.2));
    let pixel = 1.25*range*scale().y/view.viewport.y*2.0*.55;
    // In the shadow map, never thinner than a texel, or most leaves would miss.
    let width = max(natural,select(pixel,least,least>0.0));
    if hash(seed+3.7)>1.6*natural/width+.12 {return none;}

    // A leaf is an arc: upright in the middle of the clump, thrown outwards at
    // the rim, and drooping further the longer it has grown.
    let old = hash(seed+9.12);
    let size = (.40+.42*vigour)*min(mass,1.15)*(.42+.72*hash(seed+36.3))*select(1.0,1.45,far);
    let gust = textureSampleLevel(noise,tile,start*.045+vec2f(.09,-.025)*clock(),3).b;
    let wind = .16+.55*(gust-.32)+.05*sin(clock()*5.4+angle*3.0+start.x*4.0);
    let lean = .05+.62*spread*spread+.16*hash(seed+51.0);
    let curl = (.25+1.25*hash(seed+27.0)*(.4+.6*spread))*(.7+.6*vigour)+.25;
    let bend = lean+curl*t;
    let reach = size*(cos(lean)-cos(bend))/curl;
    let rise = size*(sin(bend)-sin(lean))/curl;
    let blown = vec2f(-1.0,.28)*wind*size*t*t;
    let twist = (hash(seed+61.0)-.5)*2.2;
    let flat = vec2f(-dir.y,dir.x)*cos(twist)+dir*sin(twist)*.7;
    // Rolled leaves taper only near the tip.
    let taper = width*(1.0-pow(t,3.0)*.93);
    let middle = vec3f(start.x+dir.x*reach+blown.x,elevation(start)-.03+rise-.35*wind*wind*size*t*t,start.y+dir.y*reach+blown.y);
    let p = middle+vec3f(flat.x,0,flat.y)*(uv.x-.5)*taper;
    let along = normalize(vec3f(dir.x*sin(bend)+2.0*blown.x/size*t,cos(bend),dir.y*sin(bend)+2.0*blown.y/size*t));
    let across = normalize(vec3f(flat.x,0,flat.y));
    let n = normalize(cross(across,along)+across*(uv.x-.5)*1.1);

    // Living leaves are grey-green, pale at the sheath and dry at the tip.
    // About a third of any clump is last year's straw.
    let living = mix(vec3f(.070,.098,.036),vec3f(.122,.142,.066),hash(seed+23.14));
    let dead = mix(vec3f(.345,.270,.155),vec3f(.215,.172,.112),hash(seed+45.3));
    let dry = smoothstep(.54,.72,old+.22*(density-.5));
    var color = mix(living,dead,max(dry,smoothstep(.72,1.0,t)*.75));
    color = mix(vec3f(.27,.225,.135),color,smoothstep(.02,.30,t));
    // Neighbours shade the lower leaves from the sky.
    let open = mix(.22,1.0,smoothstep(0.0,.62,rise/max(size,.01)+.25*spread*t));
    return Leaf(project(p),p,color,n*open,along);
}
@vertex fn vs9(@builtin(vertex_index) i:u32,@builtin(instance_index) both:u32) -> Shade {
    let id = both%672u;
    let tile = both/672u;
    if tile==1u {
        let t = tuft(id);
        if t.w<=0.0 || outside(vec3f(t.x,elevation(t.xy)+.3,t.y),tile,.9) {return nowhere();}
    }
    let least = select(1.2*TERRAIN_SIZE.x,1.0*GROVE,tile==1u)/shadowSize();
    let leaf = reed(i,id,false,least);
    if leaf.clip.x==-2.0 && leaf.clip.z==2.0 {return nowhere();}
    return shade(leaf.world,tile);
}
@fragment fn fs9(f:Shade) -> @location(0) f32 {
    if astray(f.clip,f.tile) {discard;}
    return 1.0;
}
@vertex fn vs10(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> Leaf {return reed(i,id,false,0.0);}
@vertex fn vs11(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> Leaf {return reed(i,id,true,0.0);}

// Leaves reflect about as much light as they let through. What comes through
// has lost its blue, so a leaf with the sun behind it turns yellow-green.
fn leafLight(p:vec3f, pigment:vec3f, facing:vec3f, open:f32, rough:f32, shaded:f32, wax:f32) -> vec4f {
    let v = normalize(eye()-p);
    let n = facing*select(-1.0,1.0,dot(facing,v)>0.0);
    let nl = dot(n,sun());
    let inner = pigment*vec3f(1.12,1.10,.45);
    let forward = pow(sat(dot(-v,sun())),6.0);
    let sunny = sunE()/PI*shaded*mix(.55,1.0,open);
    let direct = sunny*(pigment*sat(nl*.9+.1)+inner*(.75*sat(-nl*.9+.1)+.35*forward));
    let nv = sat(dot(n,v));
    let brdf = environmentBRDF(nv,rough);
    // Mix both sides of the sky: light also arrives through the leaf.
    let ambient = (.65*irradiance(n)*pigment+.35*irradiance(-n)*inner)*open;
    let gloss = irradiance(reflect(-v,n))*(.035*brdf.x+brdf.y)*open*.6*wax;
    let glint = min(sunGlint(n,v,rough,.035),2.5)*shaded*open*wax;
    let part = energy(direct)/max(1.e-4,energy(direct+ambient));
    return vec4f(haze(direct+ambient+gloss+sunE()*glint,p),1.0+sat(part));
}
fn blade(f: Leaf) -> vec4f {
    let open = min(length(f.normal),1.0);
    return leafLight(f.world,f.tint,normalize(f.normal),open,.46,visibility(f.world,UP),1.0);
}
@fragment fn fs10(f: Leaf) -> Surface {return stationarySurface(blade(f));}
@fragment fn fs11(f: Leaf) -> Surface {return stationarySurface(blade(f));}

@group(0) @binding(48) var<storage,read> herbs:array<Vertex>;
@group(0) @binding(49) var<storage,read> herbPlacements:array<Placement>;
@group(0) @binding(53) var herbColor:texture_2d<f32>;
@group(0) @binding(54) var herbDetail:texture_2d<f32>;

fn shrub(i:u32) -> Scanned {
    let at = herbPlacements[i>>16u];
    var leaf = scanned(herbs[i&65535u],at,true);
    let phase = dot(at.anchor.xz,vec2f(.91,1.8))+clock()*2.1;
    let flex = sat(leaf.relative.y/at.size.y)*leaf.relative.y;
    let drift = vec3f(-.16,0,.05)*flex*(.61+.38*sin(phase)+.27*sin(phase*1.73+leaf.relative.x*9.0));
    leaf.p += drift;
    // The outer leaves shade the ones near the stem.
    let middle = leaf.relative/at.size.xyz-vec3f(0,.16,0);
    leaf.pool = smoothstep(.04,.42,length(middle*vec3f(1,1.15,1)));
    leaf.clip = project(leaf.p);
    return leaf;
}
@vertex fn vs31(@builtin(vertex_index) i:u32,@builtin(instance_index) tile:u32) -> Scanned {
    var leaf = shrub(i);
    leaf.clip = vec4f(-2,-2,2,1);
    if outside(leaf.p,tile,.4) {return leaf;}
    leaf.clip = tileClip(leaf.p,tile);
    leaf.pool = f32(tile);
    return leaf;
}
@fragment fn fs31(f:Scanned) -> @location(0) f32 {
    if textureSample(herbColor,linearClamp,f.uv).a<.38 || astray(f.clip,u32(f.pool+.5)) {discard;}
    return 1.0;
}
@vertex fn vs32(@builtin(vertex_index) i:u32) -> Scanned {return shrub(i);}
@fragment fn fs32(f:Scanned) -> Surface {
    let leaf = textureSample(herbColor,linearClamp,f.uv);
    let data = textureSample(herbDetail,linearClamp,f.uv);
    let patches = textureSample(noise,tile,f.p.xz*.091);
    let n = mapped(f.p,normalize(f.n),f.uv,(data.xy-.5)*1.43);
    // Smaller mip levels thin out the leaves. Keep their total cover.
    let texels = length(fwidth(f.uv)*2048.0);
    let cover = leaf.a*(1.0+.2*max(0.0,log2(max(texels,1.0))));
    let grainy = fract(52.9829189*fract(dot(floor(f.clip.xy)+5.588238*(view.data[10].x%32.0),vec2f(.06711056,.00583715))));
    if cover<.24+.32*grainy {discard;}
    // The dark background bleeds into the edge of every scanned leaf.
    let clean = min(leaf.rgb/max(.36,leaf.a),vec3f(.88));
    var pigment = pow(clean,vec3f(2.2));
    let grey = energy(pigment);
    let grass = f.uv.x<.5 && f.uv.y<.5;
    let broom = f.uv.x>.5 && f.uv.y<.5;
    // Salt wind dulls leaves and dries the exposed side first. No two sprigs
    // are the same age: some are fresh, others have turned olive or rust.
    let sprig = textureSample(noise,tile,f.p.xz*1.9+f.p.yy*1.3);
    let age = sat(.5+1.9*(sprig.b-.5)+.7*(patches.b-.5));
    pigment = mix(vec3f(grey),pigment,.76);
    let fresh = select(vec3f(.98,1.05,.95),vec3f(.86,1.36,1.0),broom);
    let tired = select(vec3f(1.16,1.0,.74),vec3f(1.14,1.20,.84),broom);
    pigment *= mix(fresh,tired,age)*(.86+.60*sprig.g);
    let dry = select(.10,.62,grass)*smoothstep(.35,.70,patches.b);
    pigment = mix(pigment,grey*vec3f(1.55,1.22,.72),dry);
    let open = (.30+.70*smoothstep(-.03,.32,f.relative.y))*(.35+.65*data.w)*mix(.46,1.0,f.pool);
    // The scan knows how matte each leaf is. Only smooth ones may shine.
    let rough = clamp(data.z+.10*(sprig.r-.5),.42,.95);
    let wax = mix(1.0,.22,smoothstep(.45,.78,rough));
    return stationarySurface(leafLight(f.p,pigment,n,open,rough,visibility(f.p,UP),wax));
}
