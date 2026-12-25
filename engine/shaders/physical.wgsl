// Physically based surfaces for scenes lit by a captured sky. One GGX lobe
// under an optional coat, image-based light, transmission through leaves and
// soft shadows from three nested maps. scene.wgsl owns the shared layouts.
@group(0) @binding(89) var shadowFar: texture_depth_2d;
@group(0) @binding(90) var mipSource: texture_2d<f32>;
@group(1) @binding(3) var normalMap: texture_2d<f32>;
@group(1) @binding(4) var finishMap: texture_2d<f32>; // Occlusion, roughness, metal

@vertex fn vs61(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs61(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    return textureSampleLevel(mipSource,linearClamp,pos.xy*2./vec2f(textureDimensions(mipSource)),0.);
}

// Per-pixel noise that moves every frame, for the temporal pass to average.
fn dither(pixel:vec2f) -> f32 {
    return fract(52.9829189*fract(dot(floor(pixel)+5.588238*(view.data[10].x%64.),vec2f(.06711056,.00583715))));
}
fn valueNoise(p:vec2f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2f(1,0)),u.x),mix(hash(i+vec2f(0,1)),hash(i+vec2f(1,1)),u.x),u.y);
}
fn cloudNoise(p:vec2f) -> f32 {
    return .5*valueNoise(p)+.3*valueNoise(p*2.17+7.3)+.2*valueNoise(p*4.61-3.1);
}

// Wind: a slow lean that grows with height, and leaves that flutter.
fn swayed(o:Object3, p:vec3f, time:f32) -> vec3f {
    let amount = o.more.y*scene.padding[2].y;
    if amount<=0. {return p;}
    let root = o.c.yzw;
    let height = max(p.y-root.y,0.);
    let gust = .55+.45*sin(time*.37+dot(root.xz,vec2f(.071,.053)));
    let phase = dot(root.xz,vec2f(.83,.61));
    let lean = vec2f(sin(time*1.13+phase)+.6*sin(time*2.31+phase*1.7),.5*cos(time*.97+phase*1.3));
    let flutter = sin(time*5.1+dot(p,vec3f(3.1,4.3,2.7)))+.7*sin(time*7.7+dot(p,vec3f(-5.3,2.9,4.1)));
    let reach = select(0.,1.,o.extra.w!=0.);
    return p+amount*gust*(vec3f(lean.x,0.,lean.y)*.006*pow(height,1.35)+vec3f(.7,.5,.6)*flutter*.012*reach);
}
fn placed(i:u32, j:u32) -> vec3f {
    let o = scene.items[j];
    return swayed(o,basis3(o)*geometry[i].p.xyz+o.c.yzw,scene.detail.z);
}

// The far map covers six times the reach and needs the same extra depth.
const FAR = 6.;
fn farLight(p:vec3f) -> vec3f {
    let q = sceneLight(p,1./FAR);
    return vec3f(q.xy,.5+(q.z-.5)/FAR);
}
struct Cutout { @builtin(position) clip:vec4f, @location(0) uv:vec2f, @location(1) @interpolate(flat) cut:f32 }
fn cutout(clip:vec3f, i:u32, j:u32) -> Cutout {
    let o = scene.items[j];
    return Cutout(vec4f(clip,1.),vec2f(geometry[i].p.w,geometry[i].n.w),select(o.extra.w,3.,o.inside.x>0.));
}
fn keep(f:Cutout) -> f32 {
    // Browsers only allow this outside a branch.
    let clear = textureSample(baseMap,baseFilter,f.uv).a < f.cut*.8;
    // Glass lets half the light by. The shadow filter evens out the holes.
    let hole = (u32(f.clip.x)+u32(f.clip.y))%2u == 0u;
    let glass = f.cut > 2.;
    if (glass && hole) || (!glass && clear) {discard;}
    return 1.;
}
@vertex fn vs59(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Cutout {return cutout(sceneLight(placed(i,j),1.),i,j);}
@fragment fn fs59(f:Cutout) -> @location(0) f32 {return keep(f);}
@vertex fn vs62(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Cutout {return cutout(sceneLight(placed(i,j),3.),i,j);}
@fragment fn fs62(f:Cutout) -> @location(0) f32 {return keep(f);}
@vertex fn vs63(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Cutout {return cutout(farLight(placed(i,j)),i,j);}
@fragment fn fs63(f:Cutout) -> @location(0) f32 {return keep(f);}
@vertex fn vs60(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> @builtin(position) vec4f {return vec4f(farLight(placed(i,j)),1.);}
@fragment fn fs60() -> @location(0) f32 {return 1.;}

// A gap between leaves can clear the entire contact search. Still sample
// the sun's disc on the wide map, with the same footprint in both cascades.
// Use a representative distance along the light ray to keep the footprint
// steady even when the nearest leaf changes.
fn canopySun(p:vec3f, slope:f32, bias:f32, soft:f32, cover:f32) -> f32 {
    let q = sceneLight(p,1.);
    let uv = q.xy*vec2f(.5,-.5)+.5;
    let reach = scene.focus.w;
    let span = min(16.,.05*reach/soft);
    let radius = soft*span;
    // A nearby object off the ray cannot cast a broad shadow. Relax this
    // limit under dense cover, where foliage hides nearer casters in the map.
    let cone = span*(1.-smoothstep(.4,1.,cover));
    let side = f32(textureDimensions(sceneShadow).x);
    // On Low, isolated samples repeat the silhouette of a leaf across
    // the ground. Cover the whole 10x10 neighbourhood with 25 bilinear
    // comparisons. Pair adjacent texels at their weighted centre on each
    // axis so the filter slides continuously with the receiver.
    if side<=1024. {
        let phase = fract(uv*side-.5);
        let texels = radius*side/(2.*reach);
        let width2 = sq(clamp(texels,1.,5.));
        var taps:array<vec4f,5>;
        for (var i=0;i<5;i++) {
            let x = vec2f(f32(i*2-4))-phase;
            let a = max(vec2f(0.),1.-x*x/width2);
            let b = max(vec2f(0.),1.-(x+1.)*(x+1.)/width2);
            taps[i] = vec4f(x+b/max(a+b,vec2f(.00001)),a+b);
        }
        var total = 0.;
        var light = 0.;
        for (var i=0;i<5;i++) {
            for (var j=0;j<5;j++) {
                let offset = vec2f(taps[i].x,taps[j].y);
                let weight = taps[i].z*taps[j].w;
                let r = length(offset)/texels;
                let plane = max(r*cone,bias+r*radius*slope)/(8.*reach);
                light += weight*textureSampleCompareLevel(sceneShadow,compareLight,uv+offset/side,q.z-plane);
                total += weight;
            }
        }
        return light/total;
    }
    let samples = select(20u,36u,view.viewport.w>1.5);
    var lit = 0.;
    for (var i=0u;i<samples;i++) {
        let r = sqrt((f32(i)+.5)/f32(samples));
        let angle = f32(i)*2.39996;
        let tap = uv+vec2f(cos(angle),sin(angle))*r*radius/(2.*reach);
        let plane = max(r*cone,bias+r*radius*slope)/(8.*reach);
        lit += textureSampleCompareLevel(sceneShadow,compareLight,tap,q.z-plane);
    }
    return lit/f32(samples);
}

// Find what blocks the light, then blur by its distance from this point. The
// sun is a disc, so an edge is crisp at a tyre and soft under a treetop.
fn softShadow(map:texture_depth_2d, p:vec3f, n:vec3f, zoom:f32, bias:f32, outside:f32) -> f32 {
    let reach = scene.focus.w/zoom;
    let side = f32(textureDimensions(map).x);
    let texel = 2.*reach/side;
    var q:vec3f;
    // One unit of depth in metres, for this map.
    var range = scene.focus.w*8.;
    let slope = min(3.,sqrt(max(0.,1.-sq(dot(n,sun()))))/max(.08,abs(dot(n,sun()))));
    let at = p+n*texel*(1.2+.8*slope);
    if zoom<1. {q = farLight(at); range *= FAR;}
    else {q = sceneLight(at,zoom);}
    let edge = max(abs(q.x),abs(q.y));
    let feather = 1.-smoothstep(.90,.99,edge);
    if feather<=0. || q.z<=0. || q.z>=1. {return outside;}
    let uv = q.xy*vec2f(.5,-.5)+.5;
    let soft = max(.004,scene.east.w);
    // Stable spirals keep the same penumbra when history is rejected in motion.
    let count = select(6u,10u,view.viewport.w>1.5);
    let find = clamp(soft*3.2/reach*.5,1.5/side,24./side);
    // In a forest, only the first ten metres of the ray determine contact
    // softness. Distant leaves would inflate the penumbra under a vehicle.
    let trees = scene.padding[2].z>0. && zoom>=1.;
    var cover = 0.;
    var near = 0.;
    var hits = 0.;
    for (var i=0u;i<count;i++) {
        let r = sqrt(f32(i)/f32(count));
        let angle = f32(i)*2.39996;
        let offset = vec2f(cos(angle),sin(angle))*r*find;
        let d = textureLoad(map,clamp(vec2i((uv+offset)*side),vec2i(0),vec2i(i32(side)-1)),0);
        let plane = (bias+r*find*2.*reach*slope*.8)/range;
        if d<q.z-plane {
            cover += 1.;
            if !trees || (q.z-d)*range<10. {near += d; hits += 1.;}
        }
    }
    if hits==0. {
        if trees {return mix(outside,canopySun(p,slope,bias,soft,cover/f32(count)),feather);}
        let center = textureSampleCompareLevel(map,compareLight,uv,q.z-bias/range);
        return mix(outside,center,feather);
    }
    let gap = max(0.,(q.z-near/hits)*range);
    let radius = clamp(soft*gap*.5/reach,.7/side,24./side);
    let taps = select(count,2u*count,radius*side>3.);
    var lit = 0.;
    for (var i=0u;i<taps;i++) {
        let r = sqrt((f32(i)+.5)/f32(taps));
        let angle = f32(i)*2.39996+1.7;
        let offset = vec2f(cos(angle),sin(angle))*r*radius;
        let plane = (bias+r*radius*2.*reach*slope*.8)/range;
        lit += textureSampleCompareLevel(map,compareLight,uv+offset,q.z-plane);
    }
    return mix(outside,lit/f32(taps),feather);
}
fn daylight(p:vec3f, n:vec3f) -> f32 {
    // Only visit coarser maps in the overlap or beyond the finer map.
    // Leave room for the normal offset used by softShadow.
    let q = sceneLight(p,1.);
    let edge = max(abs(q.x),abs(q.y));
    let inside = q.z>.01 && q.z<.99;
    if inside && view.data[5].w>.5 && edge<.29 {
        return softShadow(nearShadow,p,n,3.,.006,1.);
    }
    var lit = 1.;
    if scene.padding[2].x>.5 && (!inside || edge>.88) {lit = softShadow(shadowFar,p,n,1./FAR,.05,1.);}
    lit = softShadow(sceneShadow,p,n,1.,.012,lit);
    if view.data[5].w>.5 {lit = softShadow(nearShadow,p,n,3.,.006,lit);}
    return lit;
}

struct Finish { base:vec3f, alpha:f32, n:vec3f, rough:f32, metal:f32, ao:f32 }
struct Mapped { uv:vec2f, dx:vec2f, dy:vec2f }
fn unpackNormal(t:vec3f, strength:f32) -> vec3f {
    let v = t*2.-1.;
    return vec3f(v.xy*strength,max(v.z,.05));
}
// Tangents from screen derivatives. glTF has v pointing down the image.
fn bumped(n:vec3f, bump:vec3f, dp1:vec3f, dp2:vec3f, m:Mapped) -> vec3f {
    let a = cross(dp2,n);
    let b = cross(n,dp1);
    let flip = sign(dot(dp1,a));
    let t = (a*m.dx.x+b*m.dy.x)*flip;
    let v = (a*m.dx.y+b*m.dy.y)*flip;
    let size = max(dot(t,t),dot(v,v));
    if size<1.e-20 {return n;}
    return normalize((t*bump.x-v*bump.y)*inverseSqrt(size)+n*bump.z);
}
fn turned(v:vec2f) -> vec2f {return vec2f(.7986*v.x-.6018*v.y,.6018*v.x+.7986*v.y);}

fn skin3(f:Surface3, o:Object3, n:vec3f, dp1:vec3f, dp2:vec3f, duv1:vec2f, duv2:vec2f, faded:f32, turn:f32) -> Finish {
    var out: Finish;
    var tex: vec4f;
    var data: vec3f;
    var bump: vec3f;
    out.n = n;
    let size = o.more.x;
    if size>0. {
        // Map the world itself along the axis this face looks down.
        let at = f.p+vec3f(0.,0.,scene.detail.w);
        let flat = abs(n);
        var u = vec3f(1,0,0);
        var v = vec3f(0,0,1);
        if flat.x>flat.y && flat.x>flat.z {u = vec3f(0,0,-sign(n.x)); v = vec3f(0,-1,0);}
        else if flat.z>flat.y {u = vec3f(sign(n.z),0,0); v = vec3f(0,-1,0);}
        let m = Mapped(vec2f(dot(at,u),dot(at,v))/size,vec2f(dot(dp1,u),dot(dp1,v))/size,vec2f(dot(dp2,u),dot(dp2,v))/size);
        // A second, turned copy hides the repeat of the first.
        let k = Mapped(turned(m.uv)*.83+.37,turned(m.dx)*.83,turned(m.dy)*.83);
        let a = textureSampleGrad(baseMap,baseFilter,m.uv,m.dx,m.dy);
        let b = textureSampleGrad(baseMap,baseFilter,k.uv,k.dx,k.dy);
        let blend = smoothstep(.38,.62,cloudNoise(m.uv*.61)+.25*(energy(a.rgb)-energy(b.rgb)));
        tex = mix(a,b,blend);
        data = mix(textureSampleGrad(finishMap,baseFilter,m.uv,m.dx,m.dy).rgb,textureSampleGrad(finishMap,baseFilter,k.uv,k.dx,k.dy).rgb,blend);
        let one = unpackNormal(textureSampleGrad(normalMap,baseFilter,m.uv,m.dx,m.dy).rgb,o.more.z);
        let two = unpackNormal(textureSampleGrad(normalMap,baseFilter,k.uv,k.dx,k.dy).rgb,o.more.z);
        let twoBack = vec3f(.7986*two.x-.6018*two.y,.6018*two.x+.7986*two.y,two.z);
        bump = mix(one,twoBack,blend);
        out.n = normalize(u*bump.x-v*bump.y+n*bump.z);
        // Thin edges break up along the texture instead of ending in a line.
        if faded<.995 && (faded*1.35+(energy(tex.rgb)-.25)*.9+(cloudNoise(at.xz*3.1)-.5)*.9)<.25+turn*.35 {discard;}
        tex.a = 1.;
    } else {
        let m = Mapped(f.uv,duv1,duv2);
        tex = textureSampleGrad(baseMap,baseFilter,f.uv,duv1,duv2);
        data = textureSampleGrad(finishMap,baseFilter,f.uv,duv1,duv2).rgb;
        bump = unpackNormal(textureSampleGrad(normalMap,baseFilter,f.uv,duv1,duv2).rgb,o.more.z);
        if bump.x!=0. || bump.y!=0. {out.n = bumped(n,bump,dp1,dp2,m);}
    }
    // An averaged normal is shorter where it hides detail. Give the lost
    // detail back as roughness, or a distant surface glitters.
    let spread = clamp(1.-length(bump/vec3f(max(o.more.z,.001),max(o.more.z,.001),1.)),0.,.5)*o.more.z;
    let base = f.color.rgb*tex.rgb;
    out.base = base;
    out.alpha = tex.a;
    out.rough = sqrt(sat(sq(clamp(o.material.x*data.g,.04,1.))+spread*.6));
    out.metal = sat(o.material.y*data.b);
    out.ao = mix(1.,data.r,o.more.w);
    return out;
}

fn lobe(nh:f32, nv:f32, nl:f32, rough:f32) -> f32 {
    let a2 = sq(sq(rough));
    let d = a2/(PI*sq(nh*nh*(a2-1.)+1.));
    let g = nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
    return d*.5/max(g,1.e-5);
}
fn schlick(vh:f32) -> f32 {let k = 1.-sat(vh); return sq(sq(k))*k;}
fn splitSum(rough:f32, nv:f32) -> vec2f {
    let r = rough*vec4f(-1.,-.0275,-.572,.022)+vec4f(1.,.0425,1.04,-.04);
    let k = min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;
    return vec2f(-1.04,1.04)*k+r.zw;
}
fn sceneHaze(ray:vec3f) -> vec3f {
    let flat = max(length(ray.xz),1.e-4);
    // It scatters the sun forwards, so it glows towards the light and stays clear elsewhere.
    let toSun = max(0.,dot(normalize(vec3f(ray.x,.30*flat+max(ray.y,0.),ray.z)),sun()));
    return sky(normalize(vec3f(ray.x,.05*flat,ray.z)),4.)*.50+sunE()*(.008+.14*pow(toSun,8.));
}
fn aerial(rgb:vec3f, p:vec3f) -> vec3f {
    let ray = p-scene.eye.xyz;
    let d = length(ray)*scene.horizon.w;
    if d<=0. {return rgb;}
    return mix(sceneHaze(ray),rgb,exp(-d*sqrt(d)));
}
// The same haze in front of the sky: thick along the ground, thin overhead.
fn veiled(d:vec3f) -> vec3f {
    let through = scene.horizon.w*min(1500.,25./max(d.y,.015));
    if through<=0. {return atmosphere(d);}
    return mix(sceneHaze(d),atmosphere(d),exp(-through*sqrt(through)));
}

// `mirror` is the share of light a level surface reflects, left for the composite to add.
struct Lit { color:vec4f, direct:f32, mirror:f32 }
fn physical(f:Surface3, pixel:vec2f, over:bool) -> Lit {
    let o = scene.items[f.index];
    let dp1 = dpdx(f.p);
    let dp2 = dpdy(f.p);
    let duv1 = dpdx(f.uv);
    let duv2 = dpdy(f.uv);
    let bent1 = dpdx(f.n);
    let bent2 = dpdy(f.n);
    let flags = u32(o.material.w);
    let turn = dither(pixel);
    // Derivatives must come before anything that depends on the surface.
    let coverage = textureSample(baseMap,baseFilter,f.uv).a*f.color.a;
    let edge = max(length(vec2f(dpdx(coverage),dpdy(coverage))),.02);
    if (flags&32u)!=0u {
        let t = textureSampleGrad(baseMap,baseFilter,f.uv,duv1,duv2);
        let a = f.color.a*t.a;
        if a<.001 {discard;}
        return Lit(vec4f(f.color.rgb*t.rgb*o.material.z*a,a),0.,0.);
    }
    let v = normalize(scene.eye.xyz-f.p);
    // The face itself says which side is seen. Leaves have two.
    var face = cross(dp1,dp2);
    face *= sign(dot(face,v));
    var ng = normalize(f.n);
    if dot(face,ng)<0. {ng = -ng;}
    let m = skin3(f,o,ng,dp1,dp2,duv1,duv2,f.color.a,turn);
    var alpha = 1.;
    if o.extra.w>0. {
        // Hold the coverage of small leaves through the mip chain, then turn
        // a sharpened edge into a dither for the temporal pass.
        let dims = vec2f(textureDimensions(baseMap));
        let lod = max(0.,.5*log2(max(dot(duv1*dims,duv1*dims),dot(duv2*dims,duv2*dims))));
        if (coverage*(1.+lod*.22)-o.extra.w)/edge+.5<turn {discard;}
    } else if over {
        alpha = f.color.a*select(1.,m.alpha,o.extra.w!=0.);
        if alpha<.002 {discard;}
    }
    var base = m.base;
    if o.extra.x>0. {
        let at = f.p.xz+vec2f(f.p.y*.7,scene.detail.w);
        base *= 1.+o.extra.x*((cloudNoise(at*.21)-.5)*1.5+(cloudNoise(at*1.9+4.)-.5)*.7);
    }
    if (flags&2u)!=0u {
        return Lit(vec4f((base*(1.+o.material.z))*scene.ground.w*alpha,alpha),0.,0.);
    }
    // Below a waterline, with a ragged edge where water creeps up.
    var damp = 0.;
    if o.inside.w>0. {
        let line = o.inside.w-4096.+(cloudNoise(vec2f(f.p.x-f.p.z,f.p.y)*23.)-.5)*.022;
        damp = 1.-smoothstep(line-.003,line+.009,f.p.y);
        base = mix(base,pow(max(base,vec3f(0.)),vec3f(1.18))*.52,damp);
    }
    if (flags&128u)!=0u {base = overgrown(base,f.p);}
    var n = m.n;
    // Keep a bent normal from pointing away from the eye.
    let away = dot(n,v);
    if away<.02 {n = normalize(n+v*(.02-away));}
    let l = sun();
    let nl = dot(n,l);
    let nv = max(dot(n,v),.02);
    let h = normalize(v+l);
    let nh = sat(dot(n,h));
    let vh = sat(dot(v,h));
    let curve = min(.18,.5*(dot(bent1,bent1)+dot(bent2,bent2)));
    let rough = sqrt(sqrt(sat(sq(sq(mix(m.rough,min(m.rough,.40),damp)))+curve)));
    let soft = o.extra.y;
    let f0 = mix(vec3f(.04),base,m.metal);
    let diffuse = base*(1.-m.metal);
    // Light passes through a leaf, so test the side that faces the sun.
    let side = select(-ng,ng,dot(ng,l)>=0. || soft<=0.);
    let faces = dot(side,l);
    var vis = 0.;
    if faces>0. {vis = daylight(f.p,side);}
    let beam = sunE()*vis;
    let fresnel = f0+(1.-f0)*schlick(vh);
    let onto = sat(nl);
    var direct = diffuse*(1.-fresnel)*beam*onto/PI;
    // Thin leaves glow with light from behind. Rubber and wax only bleed a
    // little past the edge of their own shadow.
    let glowing = pow(max(diffuse,vec3f(0.)),vec3f(.82))*vec3f(1.04,1.08,.62);
    if o.extra.w!=0. {direct += glowing*beam*soft*sat(-nl)*.9/PI;}
    else if soft>0. {
        let wrap = max(0.,(nl+soft)/sq(1.+soft))-max(0.,nl)/sq(1.+soft)*1.;
        direct += diffuse*sqrt(max(diffuse,vec3f(.0001)))*sunE()*mix(vis,1.,.25)*max(0.,wrap)/PI;
    }
    // Thick flesh, wax and jelly. Light that has crossed them takes on their colour, and blue is lost first.
    let soak = o.inside.z;
    // Kept apart from the direct light, as small shadows on the surface don't stop it.
    var crossed = vec3f(0.);
    if soak>0. {
        let tint = pow(max(diffuse,vec3f(0.)),vec3f(.62));
        let deep = sceneLightDistance(f.p-ng*soak*.12,soak*.8,turn)/soak;
        let gone = exp(-(1.2-tint)*deep);
        let past = .30+.70*sq(sat(.5-.5*dot(v,l)));
        // It also carries light around the edge of the shade.
        let wide = 1.+.45*tint;
        let round = max(vec3f(0.),(nl+.45*tint)/(wide*wide))*exp(-.9*deep);
        direct *= .4;
        crossed = diffuse*sunE()*round*.69/PI+tint*gone*sunE()*past*.8/PI;
    }
    var shine = fresnel*lobe(nh,nv,max(onto,1.e-3),rough)*beam*onto;
    // Ambient light. Reflections below the horizon see lit ground.
    var fill = irradiance(n);
    if soft>0. && o.extra.w!=0. {fill = mix(fill,irradiance(-n)*1.0,.35*soft);}
    if soak>0. {fill = mix(fill,irradiance(-n),.3);}
    let r = reflect(-v,n);
    let ab = splitSum(rough,nv);
    let horizon = sq(sat(1.+1.2*dot(r,ng)));
    let cavity = sat(pow(nv+m.ao,exp2(-16.*rough-1.))-1.+m.ao);
    let mirrored = mirroredLight(f.p,normalize(mix(r,n,rough*rough*.5)),rough)*horizon*cavity;
    var spec = mirrored*(f0*ab.x+ab.y)*(1.+f0*(1./max(.2,ab.x+ab.y)-1.));
    let roof = sceneCanopy(f.p,n);
    // The captured surroundings already hide the sky behind trees.
    let veil = mix(1.,roof,select(.7,.25,surrounded()));
    spec *= veil;
    // A card stands for a cluster of leaves that face every way, so it shines less than one leaf.
    if o.extra.w!=0. {
        spec *= .4;
        shine *= .55;
    }
    // Level water, ice and polish show the scene itself. Whole numbers carry the roughness.
    var mirror = 0.;
    if (flags&2048u)!=0u && !over {
        mirror = 1.+floor(sat(m.rough)*7.99)+min(.99,energy(f0*ab.x+ab.y));
        spec = vec3f(0.);
    }
    fill *= roof*openSky();
    // Ground runs far beyond what the capture stands for, so a disc of its light would show.
    if o.extra.w==0. && o.more.x<=0. && surrounded() {
        let near = 1.-smoothstep(7.,15.,distance(f.p,aroundFrom()));
        if near>0. {fill = mix(fill,enclosed(n),near);}
    }
    var ambient = diffuse*fill*m.ao*scene.sky.w;
    let coat = o.extra.z;
    if coat>0. {
        // Lacquer lies over the bumps of whatever is below it.
        let cn = normalize(mix(ng,n,.25));
        let cv = max(dot(cn,v),.02);
        let cf = (.04+.96*schlick(cv))*coat;
        let cr = reflect(-v,cn);
        let lacquer = sqrt(sqrt(sat(.0000391+curve)));
        let ch = sat(dot(cn,h));
        let onto2 = sat(dot(cn,l));
        let sheen = (.04+.96*schlick(vh))*coat*lobe(ch,cv,max(onto2,1.e-3),lacquer)*onto2*beam;
        let keep = 1.-cf;
        direct *= keep;
        crossed *= keep;
        ambient *= keep;
        shine = shine*keep+sheen;
        spec = spec*keep+mirroredLight(f.p,cr,lacquer)*veil*cf*sq(sat(1.+1.2*dot(cr,ng)));
    }
    for (var i=0u;i<u32(scene.counts.y);i++) {
        let lamp = scene.lamps[i];
        let delta = lamp.pos.xyz-f.p;
        let r2 = dot(delta,delta);
        let fall = max(0.,1.-r2/max(.001,lamp.pos.w*lamp.pos.w));
        let ld = normalize(delta);
        let lh = normalize(v+ld);
        let ln = sat(dot(n,ld));
        let power = sceneLinear(lamp.color.xyz)*lamp.color.w*fall*fall/(1.+r2);
        direct += power*diffuse*ln;
        shine += power*(f0+(1.-f0)*schlick(dot(v,lh)))*lobe(sat(dot(n,lh)),nv,max(ln,1.e-3),max(rough,.12))*ln;
    }
    let glow = base*o.material.z;
    let through = alpha;
    var rgb = (direct+ambient+crossed+glow)*through+shine+spec;
    // Glass keeps its reflections at any opacity.
    alpha = max(alpha,sat(energy(f0*ab.x+ab.y)+coat*.04));
    if !over {alpha = 1.;}
    if (flags&4u)==0u {rgb = mix(vec3f(0.),aerial(rgb/max(alpha,.001),f.p)*alpha,1.);}
    let share = energy(direct+shine)/max(energy(rgb),1.e-4);
    return Lit(vec4f(rgb*scene.ground.w,alpha),sat(share),mirror);
}

@vertex fn vs57(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Surface3 {return shape4(i,j);}
@vertex fn vs58(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Surface3 {return shape4(i,j);}
fn shape4(i:u32, j:u32) -> Surface3 {
    var s = shape3(i,j);
    let o = scene.items[j];
    if o.more.x>0. {s.color.a *= sat(length(geometry[i].n.xyz)*1.0005);}
    if o.more.y>0. {
        let p = swayed(o,s.p,scene.detail.z);
        let before = swayed(o,s.p+s.delta,view.last[0].z);
        s.delta = before-p;
        s.p = p;
        s.clip = project(p);
    }
    return s;
}
@fragment fn fs57(f:Surface3) -> Surface {
    let s = physical(f,f.clip.xy,false);
    // Alpha tells the composite how much of this light came from the sun.
    let share = select(1.+max(s.direct,.004),1.,view.data[5].y>.5);
    return Surface(vec4f(s.color.rgb,share),vec4f(f.delta,1.+s.mirror));
}
@fragment fn fs58(f:Surface3) -> Surface {
    let s = physical(f,f.clip.xy,true);
    return Surface(s.color,vec4f(f.delta*s.color.a,s.color.a));
}
