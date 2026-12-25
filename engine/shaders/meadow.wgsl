// Meadow grass for scenes lit by a captured sky. Four rings of blades grow
// coarser with distance. Each ring fills only the ground the camera can see,
// on a grid fixed to the world, so nothing slides as the camera moves.
@group(0) @binding(84) var bareFar: texture_2d<f32>;

@vertex fn vs64(@builtin(vertex_index) i:u32, @builtin(instance_index) j:u32) -> @builtin(position) vec4f {
    let o = scene.items[j];
    let p = basis3(o)*geometry[i].p.xyz+o.c.yzw;
    return vec4f((p.xz-scene.eye.xz)/BARE_REACH,.5,1.);
}
@fragment fn fs64() -> @location(0) f32 {return 1.;}
const BARE_REACH = 160.;

// How high the land is, drawn from above. The second channel says where.
@group(0) @binding(91) var landMap: texture_2d<f32>;
struct Land { @builtin(position) clip:vec4f, @location(0) y:f32 }
@vertex fn vs69(@builtin(vertex_index) i:u32, @builtin(instance_index) j:u32) -> Land {
    let o = scene.items[j];
    let p = basis3(o)*geometry[i].p.xyz+o.c.yzw;
    return Land(vec4f((p.xz-scene.eye.xz)/BARE_REACH,.5,1.),p.y);
}
@fragment fn fs69(f:Land) -> @location(0) vec4f {return vec4f(f.y,1.,0.,1.);}
fn landAt(p:vec2f) -> f32 {
    if scene.padding[2].w<=0. {return scene.lawn.x;}
    let q = ((p-scene.eye.xz)*vec2f(1.,-1.)/(2.*BARE_REACH)+.5)*1024.-.5;
    if any(q<vec2f(0.)) || any(q>=vec2f(1023.)) {return scene.lawn.x;}
    let i = vec2i(floor(q));
    let f = fract(q);
    let s = mix(mix(textureLoad(landMap,i,0).xy,textureLoad(landMap,i+vec2i(1,0),0).xy,f.x),
                mix(textureLoad(landMap,i+vec2i(0,1),0).xy,textureLoad(landMap,i+vec2i(1,1),0).xy,f.x),f.y);
    return select(scene.lawn.x,s.x/max(s.y,.001),s.y>.5);
}

fn bareAt(p:vec2f) -> f32 {
    let q = (p-scene.eye.xz)*vec2f(1.,-1.);
    if max(abs(q.x),abs(q.y))<17.8 {return textureLoad(bareGround,vec2i((q/36.+.5)*1024.),0).r;}
    if max(abs(q.x),abs(q.y))<BARE_REACH {return textureLoad(bareFar,vec2i((q/(2.*BARE_REACH)+.5)*1024.),0).r;}
    return 0.;
}

struct Patch { corner:array<vec2f,4>, low:f32, high:f32 }
// The visible ground as a quadrilateral. Rays that miss the ground stop at
// the limit. x runs along the axis closest to the view. Hills reach up to
// `high`, where the picture's lower edge meets them sooner.
fn groundSeen(limit:f32, swap:bool, eyeAt:vec2f, y:f32, high:f32) -> Patch {
    var out:Patch;
    let m = basis();
    var middle = vec2f(0);
    let shape = array<vec2f,4>(vec2f(-1,-1),vec2f(1,-1),vec2f(1,1),vec2f(-1,1));
    let ahead = normalize(m[2].xz+m[1].xz*.001+1.e-6);
    for (var k=0;k<4;k++) {
        let xy = shape[k]*vec2f(1.04,1.06)-vec2f(view.data[1].w,0);
        let d = m*vec3f(xy*scale(),1);
        var t = limit/max(.0001,length(d.xz));
        if d.y<0. {t = min(t,max(0.,eye().y-y)/-d.y);}
        var at = d.xz*t;
        if xy.y<0. && d.y<0. && high>y {
            // Keep the sides where low ground needs them, and start where high ground does.
            let nearer = d.xz*min(t,max(0.,eye().y-high)/-d.y);
            at += ahead*min(0.,dot(nearer-at,ahead));
        }
        if swap {at = at.yx;}
        out.corner[k] = at;
        middle += at*.25;
    }
    out.low = 1.e9;
    out.high = -1.e9;
    let origin = select(eyeAt,eyeAt.yx,swap);
    for (var k=0;k<4;k++) {
        let away = out.corner[k]-middle;
        out.corner[k] += away/max(.001,length(away))*.6+origin;
        out.low = min(out.low,out.corner[k].x);
        out.high = max(out.high,out.corner[k].x);
    }
    return out;
}
fn acrossAt(q:Patch, u:f32) -> vec2f {
    var hit = vec2f(1.e9,-1.e9);
    for (var k=0;k<4;k++) {
        let a = q.corner[k];
        let b = q.corner[(k+1)%4];
        if (a.x-u)*(b.x-u)>0. {continue;}
        let v = mix(a.y,b.y,select((u-a.x)/(b.x-a.x),0.,abs(b.x-a.x)<1.e-5));
        hit = vec2f(min(hit.x,v),max(hit.y,v));
    }
    return hit;
}

struct Blade4 {
    @builtin(position) clip:vec4f, @location(0) p:vec3f, @location(1) n:vec3f,
    @location(2) albedo:vec3f, @location(3) shape:vec3f, @location(4) delta:vec3f,
}
fn noBlade() -> Blade4 {return Blade4(vec4f(0,0,2,1),vec3f(0),vec3f(0,1,0),vec3f(0),vec3f(0),vec3f(0));}

fn lean(at:vec2f, time:f32) -> vec2f {
    // A gust crosses the field, and every blade shivers a little.
    let wind = scene.padding[2].y*scene.padding[1].x;
    let wave = cloudNoise(at*.16-vec2f(time*.62,time*.21));
    return wind*(vec2f(.75,.28)*(wave*1.5-.35)+.10*vec2f(sin(time*3.1+at.x*2.3+at.y),cos(time*2.7+at.y*2.9)));
}

// How thickly grass grows here, from 0 in the bare patches to 1.
fn grownAt(at:vec2f, clump:f32) -> f32 {
    let gaps = scene.padding[1].w;
    if gaps<=0. {return 1.;}
    return smoothstep(gaps-.16,gaps+.10,.12+.80*cloudNoise(at*.31+17.)+.25*(clump-.5));
}
// Soil under grass is darker, and from afar or above the blades are too fine to
// cover it. Give the land what they would add up to.
fn overgrown(soil:vec3f, p:vec3f) -> vec3f {
    let at = p.xz+vec2f(0.,scene.detail.w);
    let clump = cloudNoise(at*1.15);
    let grown = grownAt(at,clump);
    let field = cloudNoise(at*.085+31.);
    let green = sceneLinear(vec3f(scene.lawn.zw,scene.counts.x))*mix(vec3f(.80,.92,.70),vec3f(1.22,1.08,1.05),clump);
    let turf = mix(green,sceneLinear(scene.padding[0].xyz),smoothstep(.50,.95,field*.75+.27)*.65)*(.34+.50*valueNoise(at*9.))*.72;
    let far = smoothstep(5.,34.,distance(p,scene.eye.xyz));
    return mix(soil*mix(1.,.42,grown),turf,grown*mix(.35,.85,far));
}

// near and far bound the ring, in metres. s is the spacing of its blades.
fn meadowBlade(i:u32, j:u32, segments:u32, near:f32, far:f32, spacing:f32, width:f32, budget:f32) -> Blade4 {
    let drift = vec2f(0.,scene.detail.w);
    let eyeAt = scene.eye.xz+drift;
    let f = scene.forward.xyz;
    let swap = abs(f.z)>abs(f.x);
    let tall = scene.lawn.y;
    let q = groundSeen(far*1.1,swap,eyeAt,scene.lawn.x+tall,scene.lawn.x+tall+scene.padding[2].w);
    let here = select(eyeAt,eyeAt.yx,swap);
    let u0 = max(q.low,here.x-far);
    let u1 = min(q.high,here.x+far);
    if u1<=u0 {return noBlade();}
    var widest = 0.;
    for (var k=0;k<4;k++) {
        let row = acrossAt(q,clamp(q.corner[k].x,u0,u1));
        widest = max(widest,row.y-row.x);
    }
    widest = max(widest,max(acrossAt(q,u0+.001).y-acrossAt(q,u0+.001).x,acrossAt(q,u1-.001).y-acrossAt(q,u1-.001).x));
    widest = min(widest,2.*far);
    // A very wide view would run out of blades. Thin the whole ring in steps.
    var s = spacing/sqrt(max(.2,scene.padding[0].w));
    let load = widest*(u1-u0)/(s*s*budget);
    s *= exp2(.5*max(0.,ceil(2.*log2(max(load,1.e-4)))*.5));
    let columns = u32(ceil(widest/s))+2u;
    let row = j/columns;
    let u = floor(u0/s)+f32(row);
    if u*s>u1 {return noBlade();}
    let span = acrossAt(q,clamp((u+.5)*s,q.low+.001,q.high-.001));
    let v = floor(max(span.x,here.y-far)/s)+f32(j%columns);
    if v*s>span.y {return noBlade();}
    let cell = select(vec2f(u,v),vec2f(v,u),swap);
    // From afar a blade is one triangle, so three of them share each square.
    let one = segments==1u;
    let which = select(vec2f(0.),f32(i/3u)*vec2f(.137,.419),one);
    let seed = hash(cell+.5+which);
    let seed2 = hash(cell.yx*1.37+19.1+which);
    let seed3 = hash(cell*.73+vec2f(71.3,5.9)+which);
    let at = (cell+vec2f(seed,seed2))*s;
    let pos = at-drift;
    let ground = landAt(pos);
    let gone = distance(vec3f(pos.x,ground,pos.y),scene.eye.xyz);
    let ragged = 1.+.42*(seed3-.5);
    if gone<near*ragged || gone>=far*ragged {return noBlade();}
    if bareAt(pos)>.5 {return noBlade();}
    // Grass is lower and thinner where something else begins.
    let step = .16+.22*seed;
    let crowd = .25*(bareAt(pos+vec2f(step,0))+bareAt(pos-vec2f(step,0))+bareAt(pos+vec2f(0,step))+bareAt(pos-vec2f(0,step)));
    if crowd*1.15>seed3+.50 {return noBlade();}
    let clump = cloudNoise(at*1.15);
    let field = cloudNoise(at*.085+31.);
    let gaps = scene.padding[1].w;
    let grown = grownAt(at,clump);
    if gaps>0. && seed3*.9+.05>grown {return noBlade();}
    var h = tall*(.42+.58*seed)*(.45+1.1*clump)*(.72+.56*field)*(1.-.62*crowd)*select(1.,.45+.55*grown,gaps>0.);
    let flower = scene.padding[1].y;
    let bloom = segments>2u && hash(cell*1.91+3.7)<flower*.045*smoothstep(.42,.66,cloudNoise(at*.33+11.));
    let stem = segments>2u && !bloom && seed2>1.-.10*scene.padding[1].z;
    if bloom {h = tall*(.75+.5*seed);}
    if stem {h *= 1.55;}
    h *= 1.-smoothstep(far*.8,far,gone)*select(0.,1.,far>100.);
    // Shape: a bent ribbon that leans with its clump and the wind.
    let spinAngle = TAU*seed3;
    let clumpAngle = TAU*2.*valueNoise(at*.7+5.);
    let curl = mix(vec2f(cos(spinAngle),sin(spinAngle)),vec2f(cos(clumpAngle),sin(clumpAngle)),.45);
    let limp = (.16+.50*seed2)*select(1.,.25,stem || bloom)*mix(.35,1.,min(1.,h/max(.01,tall)));
    let toEye = normalize(scene.eye.xz-pos+1.e-4);
    let edgeOn = vec2f(-curl.y,curl.x);
    let face = vec2f(-toEye.y,toEye.x);
    var side2 = normalize(mix(edgeOn,face*sign(dot(edgeOn,face)+1.e-4),clamp(.35+gone*.03,0.,.9)));
    let tri = i/3u;
    let corner = i%3u;
    var level = tri/2u;
    var right = false;
    if tri==segments*2u {
        right = corner==1u;
        if corner==2u {level += 1u;}
    } else if (tri&1u)==0u {
        right = corner==1u;
        if corner==2u {level += 1u;}
    } else {
        right = corner!=2u;
        if corner>0u {level += 1u;}
    }
    if one {
        right = corner==1u;
        level = select(0u,2u,corner==2u);
    }
    let t = f32(level)/f32(segments+1u);
    var w = width*(.7+.6*seed)*(1.-t*t*.92)*select(.55+.45*smoothstep(0.,.25,t),1.,one);
    if level==segments+1u {w = 0.;}
    if stem {w = width*(.28+1.1*smoothstep(.62,.8,t)*(1.-smoothstep(.9,1.,t)));}
    let head = bloom && t>.8;
    if bloom {w = width*.32;}
    let across = select(-1.,1.,right);
    let now = lean(at,scene.detail.z);
    let old = lean(at,view.last[0].z);
    let bent = curl*limp;
    let sideways = vec3f(side2.x,0.,side2.y)*w*across;
    let rise = h*(t-.18*t*t*dot(bent+now,bent+now));
    var p = vec3f(pos.x,ground+rise,pos.y)+vec3f(bent.x+now.x,0.,bent.y+now.y)*h*t*t+sideways;
    let swing = (old-now)*h*t*t;
    let slopeXZ = 2.*t*(bent+now);
    let along = normalize(vec3f(slopeXZ.x,1.,slopeXZ.y));
    var n = normalize(cross(vec3f(side2.x,0.,side2.y),along));
    if dot(n,scene.eye.xyz-p)<0. {n = -n;}
    n = normalize(n+vec3f(side2.x,0.,side2.y)*across*.55);
    // Colour. Patches of the field dry out together, and tips go first.
    let green = sceneLinear(vec3f(scene.lawn.zw,scene.counts.x));
    let straw = sceneLinear(scene.padding[0].xyz);
    var dry = smoothstep(.50,.95,field*.75+seed2*.55)*.65+.22*smoothstep(.6,1.,t)*seed;
    if stem {dry = .92;}
    var albedo = mix(green*mix(vec3f(.80,.92,.70),vec3f(1.22,1.08,1.05),clump)*(.72+.56*seed3),straw*(.75+.5*seed3),sat(dry));
    albedo *= mix(vec3f(.72,.78,.60),vec3f(1.10,1.10,1.),t);
    if head {
        // Buttercups and daisies, a few of each per square metre.
        let kind = hash(floor(at*.45)+9.);
        albedo = select(select(vec3f(.80,.56,.03),vec3f(.80,.80,.76),kind>.42),vec3f(.42,.22,.62),kind>.86);
        let petal = array<vec3f,3>(vec3f(-1,0,0),vec3f(1,0,0),vec3f(0,0,1.7));
        let size = select(.026,.017,segments>4u)*(.7+.6*seed);
        let turn = select(0.,PI,(tri&1u)==1u)+spinAngle;
        let pc = petal[corner]*size;
        let c = vec2f(cos(turn),sin(turn));
        p = vec3f(pos.x,ground+h*.86,pos.y)+vec3f(bent.x+now.x,0.,bent.y+now.y)*h*.75
            +vec3f(c.x*pc.x-c.y*(pc.z-.5*size),.35*pc.z,c.y*pc.x+c.x*(pc.z-.5*size));
        n = normalize(vec3f(c.y*-.3,1.,c.x*-.3));
    }
    return Blade4(project(p),p,n,albedo,vec3f(t,min(1.,h/max(.01,tall)),(1.-.85*crowd)*select(1.,.25+.75*grown,gaps>0.)),vec3f(swing.x,0.,swing.y));
}
@vertex fn vs56(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Blade4 {return meadowBlade(i,j,5u,0.,7.,.026,.0032,120000.);}
@vertex fn vs65(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Blade4 {return meadowBlade(i,j,3u,7.,20.,.052,.0095,120000.);}
@vertex fn vs66(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Blade4 {return meadowBlade(i,j,1u,20.,60.,.135,.0125,160000.);}
@vertex fn vs67(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Blade4 {return meadowBlade(i,j,1u,60.,190.,.42,.038,160000.);}

fn quickShadow(p:vec3f, turn:f32) -> f32 {
    // One dithered tap from the best map that covers the point.
    let reach = scene.focus.w;
    let q = sceneLight(p);
    let side = f32(textureDimensions(sceneShadow).x);
    let offset = vec2f(cos(turn*TAU),sin(turn*TAU))*sqrt(fract(turn*7.13))*2.2/side;
    let far = max(abs(q.x),abs(q.y));
    if q.z>0. && q.z<1. {
        if view.data[5].w>.5 && far<.32 {
            return textureSampleCompareLevel(nearShadow,compareLight,q.xy*vec2f(1.5,-1.5)+.5+offset,q.z-.0001);
        }
        if far<.97 {return textureSampleCompareLevel(sceneShadow,compareLight,q.xy*vec2f(.5,-.5)+.5+offset,q.z-.0002);}
    }
    if scene.padding[2].x>.5 {
        let k = farLight(p);
        if max(abs(k.x),abs(k.y))<.98 && k.z>0. && k.z<1. {
            return textureSampleCompareLevel(shadowFar,compareLight,k.xy*vec2f(.5,-.5)+.5+offset,k.z-.0004);
        }
    }
    return 1.;
}
// What keeps the sun off a place also hides part of its sky. A few wide taps
// tell a clearing from the floor of a wood.
fn canopy(p:vec3f, turn:f32) -> f32 {
    let amount = scene.padding[2].z;
    if amount<=0. {return 1.;}
    var open = 0.;
    for (var i=0;i<4;i++) {
        let angle = TAU*(turn+f32(i)*.25);
        let r = 4.5*sqrt((f32(i)+fract(turn*5.17+f32(i)*.61))/4.);
        open += quickShadow(p+vec3f(cos(angle)*r,1.2,sin(angle)*r),fract(turn+f32(i)*.37));
    }
    return mix(1.,open*.25,amount);
}

// Mist between the eye and what it sees, lit wherever the sun gets through.
// Alpha marks a measured share, where the screen-space pass writes one.
const MIST = 110.;
@vertex fn vs68(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs68(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let pixel = min(vec2i(pos.xy*4.),vec2i(view.viewport.xy)-1);
    let ray = basis()*viewRay(pixel,scale());
    let stretch = length(ray);
    let z = min(viewZ(textureLoad(depthBuffer,pixel,0)),MIST/stretch);
    let turn = dither(pos.xy);
    let count = select(14,24,view.viewport.w>1.5);
    var lit = 0.;
    var total = 0.;
    for (var i=0;i<count;i++) {
        // Closer steps first, each weighted by the length it stands for.
        let a = (f32(i)+turn)/f32(count);
        let p = eye()+ray*z*a*a;
        let w = a*exp(-max(p.y,0.)/9.);
        lit += w*quickShadow(p,fract(turn+f32(i)*.618));
        total += w;
    }
    return vec4f(lit/max(total,1.e-4),0.,0.,2.);
}
fn grass4(f:Blade4) -> Surface {
    let turn = dither(f.clip.xy);
    let v = normalize(scene.eye.xyz-f.p);
    let l = sun();
    let n = normalize(f.n);
    let t = f.shape.x;
    // Neighbours hide the roots from both the sun and the sky, where there are any.
    let depth = (1.-t*f.shape.y)*f.shape.z;
    let sunlit = quickShadow(f.p+vec3f(0,.02,0),turn)*mix(1.,.22,smoothstep(.15,.98,depth));
    let open = mix(1.,.30,smoothstep(.10,1.,depth))*canopy(f.p,turn);
    let nl = dot(n,l);
    let beam = sunE()*sunlit;
    let bright = f.albedo;
    var rgb = bright*beam*max(nl,0.)/PI;
    rgb += pow(bright,vec3f(.80))*vec3f(1.02,1.05,.55)*beam*max(-nl,0.)*.62/PI;
    rgb += bright*mix(irradiance(n),irradiance(UP),.6)*open;
    let h = normalize(v+l);
    let nv = max(.05,abs(dot(n,v)));
    rgb += (.04+.96*schlick(dot(v,h)))*lobe(abs(dot(n,h)),nv,max(abs(nl),.02),.42)*beam*abs(nl)*.7;
    rgb += sky(reflect(-v,normalize(n+UP*.6)),5.)*.04*(1.+5.*schlick(nv))*open*open;
    return Surface(vec4f(aerial(rgb,f.p)*scene.ground.w,1.35),vec4f(f.delta,1.));
}
@fragment fn fs56(f:Blade4) -> Surface {return grass4(f);}
@fragment fn fs65(f:Blade4) -> Surface {return grass4(f);}
@fragment fn fs66(f:Blade4) -> Surface {return grass4(f);}
@fragment fn fs67(f:Blade4) -> Surface {return grass4(f);}

// What stands around the subject, seen from just above the ground and laid out
// flat: straight up in the middle, 126 degrees from it at the edge. Vertices go
// through the projection, so one pass over the scene draws the whole view.
// Alpha is 0 where the open sky shows.
@group(0) @binding(92) var aroundSharp: texture_2d<f32>;
@group(0) @binding(94) var aroundSoft: texture_2d<f32>;
@group(0) @binding(95) var aroundBlur: texture_2d<f32>;
const AROUND = 2.2;
fn aroundFrom() -> vec3f {return scene.focus.xyz+vec3f(0.,1.3,0.);}
fn aroundAt(d:vec3f) -> vec2f {
    return d.xz/max(length(d.xz),1.e-5)*acos(clamp(d.y,-1.,1.))/AROUND;
}
struct Round {
    @builtin(position) clip:vec4f, @location(0) p:vec3f, @location(1) n:vec3f,
    @location(2) color:vec4f, @location(3) uv:vec2f, @location(4) @interpolate(flat) index:u32,
}
@vertex fn vs70(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Round {
    let o = scene.items[j];
    let v = geometry[i];
    let m = basis3(o);
    let p = m*v.p.xyz+o.c.yzw;
    let ray = p-aroundFrom();
    let far = length(ray);
    let adj = mat3x3f(cross(m[1],m[2]),cross(m[2],m[0]),cross(m[0],m[1]));
    return Round(vec4f(aroundAt(ray/max(far,1.e-4)),sat(far/400.),1.),p,normalize(adj*v.n.xyz),o.tint*v.color,vec2f(v.p.w,v.n.w),j);
}
@fragment fn fs70(f:Round) -> @location(0) vec4f {
    let o = scene.items[f.index];
    let flags = u32(o.material.w);
    let mapped = o.more.x>0.;
    let texel = textureSample(baseMap,baseFilter,select(f.uv,f.p.xz/max(o.more.x,.01),mapped));
    if !mapped && texel.a<o.extra.w {discard;}
    let ray = f.p-aroundFrom();
    let far = length(ray);
    // The subject does not reflect itself. The ground it stands on stays.
    if far<3.7 && ray.y>-1.15 {discard;}
    // A triangle around the edge of the map would smear across all of it.
    let size = vec2f(textureDimensions(aroundSoft))*4.;
    let at = (aroundAt(ray/far)*vec2f(.5,-.5)+.5)*size;
    if distance(at,f.clip.xy)>.025*size.x {discard;}
    var base = f.color.rgb*texel.rgb;
    if (flags&2u)!=0u {return vec4f(base*(1.+o.material.z),1.);}
    if (flags&128u)!=0u {base = overgrown(base,f.p);}
    var n = normalize(f.n);
    if dot(n,ray)>0. {n = -n;}
    let nl = dot(n,sun());
    let beam = sunE()*quickShadow(f.p+n*.04,.5)*(max(nl,0.)+o.extra.y*.8*max(-nl,0.))/PI;
    let rgb = base*(beam+irradiance(n)*canopy(f.p,.5)*scene.sky.w*min(1.,view.data[6].w)+o.material.z);
    let d = far*scene.horizon.w;
    return vec4f(mix(haze(ray),rgb,exp(-d*sqrt(d))),1.);
}
@vertex fn vs71(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs71(@builtin(position) pos:vec4f) -> @location(0) vec4f {return softened(aroundSharp,pos.xy);}
@vertex fn vs72(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs72(@builtin(position) pos:vec4f) -> @location(0) vec4f {return softened(aroundSoft,pos.xy);}
fn softened(map:texture_2d<f32>, pixel:vec2f) -> vec4f {
    let texel = 1./vec2f(textureDimensions(map));
    var sum = vec4f(0.);
    var total = 0.;
    for (var i=-2;i<=2;i++) {
        for (var j=-2;j<=2;j++) {
            let w = exp(-.32*f32(i*i+j*j));
            sum += w*min(textureSampleLevel(map,linearClamp,(pixel*4.+vec2f(f32(i),f32(j))*2.)*texel,0.),vec4f(24.));
            total += w;
        }
    }
    return sum/total;
}
// How much of the open sky is left where the surroundings leave room for it.
fn openSky() -> f32 {return select(1.,min(1.,view.data[6].w),surrounded());}
fn surrounded() -> bool {return textureDimensions(aroundSharp).x>1u;}
// Premultiplied light from the surroundings along r. What is close shifts as the
// point moves, as if everything stood twelve metres away. The shift dies out on
// the way there, or the edge of that ball would show on the ground.
fn around(p:vec3f, r:vec3f, rough:f32) -> vec4f {
    let off = p-aroundFrom();
    let q = off*(1.-smoothstep(5.,12.,length(off)));
    let b = dot(q,r);
    let d = normalize(q+r*(sqrt(max(0.,b*b-dot(q,q)+144.))-b));
    var at = aroundAt(d);
    at = at/max(1.,length(at)*1.02)*vec2f(.5,-.5)+.5;
    let k = clamp(log2(max(rough,.01)/.05)*.72,0.,2.);
    let soft = textureSampleLevel(aroundSoft,linearClamp,at,0.);
    if k<1. {return mix(textureSampleLevel(aroundSharp,linearClamp,at,0.),soft,k);}
    return mix(soft,textureSampleLevel(aroundBlur,linearClamp,at,0.),k-1.);
}
fn mirroredLight(p:vec3f, r:vec3f, rough:f32) -> vec3f {
    let open = reflection(r,rough);
    if !surrounded() {return open;}
    let near = around(p,r,rough);
    return near.rgb+open*openSky()*(1.-near.a);
}
// Light from every side: what the trees and the ground send back, and the sky
// where it shows between them. One texel for each direction a surface can face.
@group(0) @binding(96) var aroundGlow: texture_2d<f32>;
@vertex fn vs73(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs73(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let xy = (pos.xy/16.*2.-1.)*vec2f(1.,-1.);
    let far = min(length(xy),1.)*PI;
    let flat = xy/max(length(xy),1.e-4)*sin(far);
    let n = vec3f(flat.x,cos(far),flat.y);
    let t = normalize(cross(n,select(UP,vec3f(1.,0.,0.),abs(n.y)>.9)));
    let b = cross(n,t);
    var sum = vec3f(0.);
    for (var i=0;i<72;i++) {
        let u = (f32(i)+.5)/72.;
        let turn = f32(i)*2.39996;
        let d = (t*cos(turn)+b*sin(turn))*sqrt(u)+n*sqrt(1.-u);
        let near = around(aroundFrom(),d,1.);
        sum += near.rgb+reflection(d,.8)*openSky()*(1.-near.a);
    }
    return vec4f(sum/72.,1.);
}
fn enclosed(n:vec3f) -> vec3f {
    let at = n.xz/max(length(n.xz),1.e-5)*acos(clamp(n.y,-1.,1.))/PI;
    return textureSampleLevel(aroundGlow,linearClamp,at*vec2f(.5,-.5)+.5,0.).rgb;
}
