// Solid glass, gel and water. The finished picture behind them is copied with
// its depth, and each pixel follows its ray in through the front, out through
// the back and on into that picture.
@group(0) @binding(104) var behind: texture_2d<f32>; // Light, one over depth
@group(0) @binding(105) var backFace: texture_2d<f32>; // Normal, depth, object
@group(0) @binding(107) var behindSoft: texture_2d<f32>;

@vertex fn vs83(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs83(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let pixel = vec2i(pos.xy);
    let depth = textureLoad(depthBuffer,pixel,0);
    let z = viewZ(depth);
    let base = textureLoad(opaque,pixel,0);
    var shaded = 1.;
    if depth<1. && view.data[3].y>0. && view.data[3].x>0. {
        let direct = select(.45,base.a-1.,base.a>1.);
        shaded -= (1.-contact(pixel,z))*(1.-direct*.86)*view.data[3].y;
    }
    return vec4f(min(base.rgb*max(shaded,.03),vec3f(48.)),1./z);
}
@vertex fn vs86(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs86(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let size = ceil(view.viewport.xy/8.);
    if pos.x>=size.x {
        // Keep the weighted sum through bilinear filtering. A sharp bead
        // contributes neither colour nor weight to the background behind it.
        let center = (pos.xy-vec2f(size.x,0.))/size;
        let limit = vec2i(view.viewport.xy)-1;
        let reach = min(24.,view.data[8].y*.5);
        var light = vec4f(0.);
        for (var i=0;i<64;i++) {
            let r = reach*sqrt((f32(i)+.5)/64.);
            let a = f32(i)*2.39996;
            let q = center+vec2f(cos(a),sin(a))*r/1080.*view.viewport.y/view.viewport.xy;
            let tap = textureLoad(behind,clamp(vec2i(q*view.viewport.xy),vec2i(0),limit),0);
            let radius = abs(discRadius(tap.a))*1080./filmSize().y;
            light += vec4f(tap.rgb,1.)*smoothstep(r*.5,r*1.2,radius);
        }
        return light;
    }
    let uv = pos.xy/size;
    let t = 8./view.viewport.xy;
    var sum = vec4f(0.);
    for (var y=-2;y<=2;y++) { for (var x=-2;x<=2;x++) {
        let w = exp(-.3*f32(x*x+y*y));
        sum += w*vec4f(textureSampleLevel(behind,linearClamp,uv+vec2f(f32(x),f32(y))*t,0.).rgb,1.);
    } }
    return vec4f(sum.rgb/sum.w,1.);
}

fn folded(n:vec3f) -> vec2f {
    let p = n.xy/(abs(n.x)+abs(n.y)+abs(n.z));
    return select(p,(1.-abs(p.yx))*select(vec2f(-1.),vec2f(1.),p>=vec2f(0.)),n.z<0.);
}
fn unfolded(p:vec2f) -> vec3f {
    let z = 1.-abs(p.x)-abs(p.y);
    return normalize(vec3f(select(p,(1.-abs(p.yx))*select(vec2f(-1.),vec2f(1.),p>=vec2f(0.)),z<0.),z));
}
// Where a ray first leaves a solid again. That is the nearest face turned away.
@vertex fn vs82(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Surface3 {return shape3(i,j);}
@fragment fn fs82(f:Surface3) -> @location(0) vec4f {
    let n = normalize(f.n);
    if dot(n,scene.eye.xyz-f.p)>0. {discard;}
    let z = dot(f.p-scene.eye.xyz,scene.forward.xyz);
    return vec4f(folded(n),z,f32(f.index%2048u));
}

fn pixelOf(p:vec3f) -> vec3f {
    let q = project(p);
    return vec3f((q.xy/max(q.w,.0001)*vec2f(.5,-.5)+.5)*view.viewport.xy,q.w);
}
fn inFrame(p:vec3f) -> bool {return p.z>.01 && all(p.xy>=vec2f(0.)) && all(p.xy<view.viewport.xy);}
fn seenThrough(uv:vec2f, rough:f32) -> vec3f {
    let sharp = textureSampleLevel(behind,linearClamp,uv,0.);
    // Clamp within each tile so filtering never crosses the seam.
    let size = ceil(view.viewport.xy/8.);
    let p = clamp(uv*size,vec2f(.5),size-.5)/vec2f(textureDimensions(behindSoft));
    var light = sharp.rgb;
    if wideOpen() {
        let radius = abs(discRadius(sharp.a))*1080./filmSize().y;
        if radius>1. {
            let bg = textureSampleLevel(behindSoft,linearClamp,p+vec2f(.5,0.),0.);
            if bg.a>.001 {light = mix(light,bg.rgb/bg.a,smoothstep(1.,5.,radius));}
        }
    }
    let frost = smoothstep(.06,.45,rough);
    if frost<=0. {return light;}
    return mix(light,textureSampleLevel(behindSoft,linearClamp,p,0.).rgb,frost);
}
// Follow a ray that has left the glass until the picture hides it.
fn onward(start:vec3f, r:vec3f, first:f32, rough:f32, turn:f32) -> vec3f {
    var s = first*(.5+turn);
    var last = 0.;
    for (var i=0;i<22;i++) {
        let q = pixelOf(start+r*s);
        if !inFrame(q) {break;}
        if q.z>1./max(textureLoad(behind,vec2i(q.xy),0).a,1.e-6) {
            var a = last;
            var b = s;
            var seen = q.xy;
            for (var k=0;k<7;k++) {
                let mid = .5*(a+b);
                let w = pixelOf(start+r*mid);
                if inFrame(w) && w.z>1./max(textureLoad(behind,vec2i(w.xy),0).a,1.e-6) {b = mid; seen = w.xy;} else {a = mid;}
            }
            return seenThrough(seen/view.viewport.xy,rough);
        }
        last = s;
        s *= 1.42;
    }
    // Nothing in the way. Take what lies far off in that direction.
    let open = mirroredLight(start,r,rough)*scene.ground.w;
    let q = pixelOf(start+r*5.e3);
    if !inFrame(q) {return open;}
    let uv = q.xy/view.viewport.xy;
    let edge = min(uv,1.-uv);
    return mix(open,seenThrough(uv,rough),smoothstep(0.,.06,min(edge.x,edge.y)));
}

@vertex fn vs81(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32) -> Surface3 {return shape4(i,j);}
@fragment fn fs81(f:Surface3) -> Surface {
    let o = scene.items[f.index];
    let dp1 = dpdx(f.p);
    let dp2 = dpdy(f.p);
    let duv1 = dpdx(f.uv);
    let duv2 = dpdy(f.uv);
    let turn = dither(f.clip.xy);
    let v = normalize(scene.eye.xyz-f.p);
    let ng = normalize(f.n);
    let m = skin3(f,o,ng,dp1,dp2,duv1,duv2,1.,turn);
    if dot(ng,v)<=0. {discard;}
    var n = m.n;
    let away = dot(n,v);
    if away<.02 {n = normalize(n+v*(.02-away));}
    let nv = max(dot(n,v),.02);
    let bend = max(1.001,o.inside.y);
    let id = f32(f.index%2048u);
    // In through the front.
    let into = refract(-v,n,1./bend);
    let limit = vec2i(view.viewport.xy)-1;
    let far = textureLoad(backFace,clamp(vec2i(f.clip.xy),vec2i(0),limit),0);
    let z = dot(f.p-scene.eye.xyz,scene.forward.xyz);
    let slant = max(.05,dot(-v,scene.forward.xyz));
    // Another solid behind this one hides the true back. Take it for a ball.
    let size = min(length(basis3(o)[0]),min(length(basis3(o)[1]),length(basis3(o)[2])));
    let known = far.w==id && far.z>z;
    var long = select(2.*size*dot(-into,n),(far.z-z)/slant,known);
    var out = normalize(into*2.*dot(-into,n)+n);
    if known {
        out = unfolded(far.xy);
        // Look again where the bent ray comes out.
        for (var k=0;k<2;k++) {
            let q = pixelOf(f.p+into*long);
            if !inFrame(q) {break;}
            let b = textureLoad(backFace,vec2i(q.xy),0);
            if b.w!=id || b.z<=z {break;}
            out = unfolded(b.xy);
            long = clamp(long*(b.z-z)/max(.0001,q.z-z),0.,long*3.);
        }
    }
    // Something solid may lie inside, like a stone in jelly.
    var hit = -1.;
    for (var k=0;k<7;k++) {
        let s = long*(f32(k)+turn)/7.;
        let q = pixelOf(f.p+into*s);
        if !inFrame(q) {break;}
        if q.z>1./max(textureLoad(behind,vec2i(q.xy),0).a,1.e-6) {hit = s; break;}
    }
    var light:vec3f;
    let exit = f.p+into*long;
    if hit>=0. {
        long = hit;
        light = seenThrough(pixelOf(f.p+into*hit).xy/view.viewport.xy,m.rough);
    } else {
        var onwards = refract(into,-out,bend);
        if dot(onwards,onwards)<.5 {onwards = reflect(into,-out);}
        light = onward(exit,normalize(onwards),max(.02*z,.02),m.rough,turn);
        // The sun itself, seen through the glass.
        light += sunE()*pow(sat(dot(onwards,sun())),mix(1800.,60.,m.rough))*mix(6.,.4,m.rough)*daylight(exit,-out)*scene.ground.w;
    }
    let path = long/o.inside.x;
    light *= pow(clamp(m.base,vec3f(.0005),vec3f(1.)),vec3f(path));
    // Cloudy material catches light of its own along the way.
    let l = sun();
    let vis = daylight(f.p,n);
    if o.inside.z>0. {
        let caught = 1.-exp(-long/o.inside.z);
        let fill = (.5*irradiance(n)+.5*irradiance(-n))*scene.sky.w;
        let beam = sunE()*(.35+.65*vis)*(.6+.4*dot(n,l))*(.35+.65*sq(sat(.5-.5*dot(v,l))))/PI;
        light = mix(light,sqrt(max(m.base,vec3f(0.)))*(fill+beam)*scene.ground.w,caught);
    }
    let f0 = sq((bend-1.)/(bend+1.));
    let fresnel = f0+(1.-f0)*schlick(nv);
    let r = reflect(-v,n);
    let curve = min(.18,.5*(dot(dpdx(f.n),dpdx(f.n))+dot(dpdy(f.n),dpdy(f.n))));
    let rough = sqrt(sqrt(sat(sq(sq(m.rough))+curve)));
    let h = normalize(v+l);
    let onto = sat(dot(n,l));
    var shine = mirroredLight(f.p,r,rough)*fresnel;
    shine += (f0+(1.-f0)*schlick(sat(dot(v,h))))*lobe(sat(dot(n,h)),nv,max(onto,1.e-3),max(rough,.035))*onto*sunE()*vis;
    shine += m.base*o.material.z;
    for (var i=0u;i<u32(scene.counts.y);i++) {
        let lamp = scene.lamps[i];
        let delta = lamp.pos.xyz-f.p;
        let r2 = dot(delta,delta);
        let fall = max(0.,1.-r2/max(.001,lamp.pos.w*lamp.pos.w));
        let ld = normalize(delta);
        let lh = normalize(v+ld);
        let ln = sat(dot(n,ld));
        shine += sceneLinear(lamp.color.xyz)*lamp.color.w*fall*fall/(1.+r2)*fresnel*lobe(sat(dot(n,lh)),nv,max(ln,1.e-3),max(rough,.12))*ln;
    }
    let rgb = light*(1.-fresnel)+aerial(shine,f.p)*scene.ground.w;
    // More than 2.5 tells the composite that nothing is left to shade.
    return Surface(vec4f(min(rgb,vec3f(48.)),select(3.,1.,view.data[5].y>.5)),vec4f(f.delta,1.));
}

// Sunlight inside flesh, wax and leaves: how much material it has crossed on
// its way here, taken from the depth picture the sun has of the scene.
fn sceneLightDistance(p:vec3f, spread:f32, turn:f32) -> f32 {
    let reach = scene.focus.w;
    let wide = sceneLight(p,1.);
    let zoom = select(1.,3.,view.data[5].w>.5 && max(abs(wide.x),abs(wide.y))<.31);
    // Each cascade snaps its own projection to its texel grid.
    let q = select(wide,sceneLight(p,3.),zoom>1.);
    if max(abs(q.x),abs(q.y))>.97 || q.z<=0. || q.z>=1. {return 1.e4;}
    let uv = q.xy*vec2f(.5,-.5)+.5;
    let side = f32(textureDimensions(sceneShadow).x);
    var sum = 0.;
    for (var i=0u;i<6u;i++) {
        let r = sqrt((f32(i)+turn)/6.)*spread*zoom*.5/reach;
        let angle = f32(i)*2.39996+turn*TAU;
        let at = clamp(vec2i((uv+vec2f(cos(angle),sin(angle))*r)*side),vec2i(0),vec2i(i32(side)-1));
        var d = 0.;
        if zoom>1. {d = textureLoad(nearShadow,at,0);} else {d = textureLoad(sceneShadow,at,0);}
        sum += max(0.,q.z-d);
    }
    return sum/6.*reach*8.;
}
