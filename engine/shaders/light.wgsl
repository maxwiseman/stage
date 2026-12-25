// All light comes from the captured sky. tools/coast/light.py separates it
// into a sun, prefiltered reflections and a diffuse probe, in one exposure.
@group(0) @binding(56) var lighting: texture_2d<f32>;
@group(0) @binding(12) var environment: texture_2d<f32>;

fn dusk() -> f32 { return view.data[6].y; }
fn sunE() -> vec3f { return textureLoad(lighting,vec2i(i32(dusk()),64),0).rgb; }
// Sun and sky together on level ground. Useful as a reference white.
fn groundE() -> vec3f { return textureLoad(lighting,vec2i(i32(dusk())+2,64),0).rgb; }

// Diffuse light arriving from the whole sphere, already divided by pi. The
// lower half carries light returned by the sand inland and the sea offshore.
fn irradiance(n: vec3f) -> vec3f {
    let u = atan2(n.x,-n.z)/TAU+.5;
    let v = clamp(acos(clamp(n.y,-1.0,1.0))/PI,.5/32.0,31.5/32.0);
    return textureSampleLevel(lighting,tile,vec2f(u,(v+dusk())*32.0/66.0),0).rgb;
}

fn skyUV(d: vec3f) -> vec2f {
    let angle = atan2(d.x,-d.z);
    return vec2f(view.data[9].x+(angle-view.data[5].z)/TAU, acos(clamp(d.y,0.0,1.0))*2.0/PI);
}
fn sampleSky(uv: vec2f, lod: f32) -> vec3f {
    // Day is the upper half of the texture and dusk the lower half.
    let edge = .5*exp2(ceil(lod))/512.0;
    let at = vec2f(uv.x,(clamp(uv.y,edge,1.0-edge)+dusk())*.5);
    return textureSampleLevel(environment,tile,at,lod).rgb;
}
// Level 0 is a mirror, level 6 is fully rough.
fn sky(d: vec3f, lod: f32) -> vec3f { return sampleSky(skyUV(d),lod); }
fn glossyLevel(rough: f32) -> f32 {
    return clamp(select(2.3+(rough-.22)*4.75,rough*10.5,rough<.22),0.0,6.0);
}
// Reflections that dip below the horizon see the ground instead.
fn reflection(r: vec3f, rough: f32) -> vec3f {
    // Return some of the sky lift in specular reflections. The diffuse
    // probe already includes the restored daylight on the ground.
    let tint = mix(vec3f(1.59,1.78,2.0),vec3f(1),dusk());
    let above = sky(vec3f(r.x,max(r.y,.004),r.z),glossyLevel(rough))*tint;
    let soft = .02+rough*.42;
    return mix(irradiance(r),above,smoothstep(-soft,soft,r.y));
}

// Catmull-Rom in five taps. Linear filtering draws diamonds in magnified cloud.
fn cubicSky(uv: vec2f) -> vec3f {
    let size = vec2f(2048,512);
    let p = uv*size-.5;
    let f = fract(p);
    let base = floor(p)+.5;
    let w0 = f*(-.5+f*(1.0-.5*f));
    let w1 = 1.0+f*f*(-2.5+1.5*f);
    let w2 = f*(.5+f*(2.0-1.5*f));
    let w3 = f*f*(-.5+.5*f);
    let w12 = w1+w2;
    let a = (base-1.0)/size;
    let b = (base+w2/w12)/size;
    let c = (base+2.0)/size;
    let total = w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y;
    return max(vec3f(0),(sampleSky(vec2f(b.x,a.y),0)*w12.x*w0.y+sampleSky(vec2f(a.x,b.y),0)*w0.x*w12.y+
        sampleSky(b,0)*w12.x*w12.y+sampleSky(vec2f(c.x,b.y),0)*w3.x*w12.y+
        sampleSky(vec2f(b.x,c.y),0)*w12.x*w3.y)/total);
}

fn atmosphere(ray: vec3f) -> vec3f {
    let uv = skyUV(ray);
    // Curl the finest cloud edges. The capture resolves about a tenth of a
    // degree, far softer than the lens in front of it.
    let coarse = textureSampleLevel(noise,tile,uv*vec2f(24,6),1);
    let fine = textureSampleLevel(noise,tile,uv*vec2f(76,19)+.3*coarse.xy,0);
    let curl = (coarse.zw-.5)*.0011+(fine.zw-.5)*.00062;
    let d = length(ray-sun());
    let disk = 1.0-smoothstep(.0044,.0052,d);
    let veil = exp(-26.0*d)*.55+exp(-90.0*d)*2.2;
    var skyColor = cubicSky(uv+curl*vec2f(1,4)*smoothstep(1.0,.94,uv.y));
    // The daylight probe had its sun restored separately from the panorama.
    // Bring the visible sky up to the sunlit shore's exposure. White clouds
    // need more gain than clear sky, which loses blue on the film shoulder.
    if dusk()<.5 {
        let clear = smoothstep(.05,.56,(skyColor.b-skyColor.r)/max(.02,skyColor.b));
        let vivid = mix(vec3f(energy(skyColor)),skyColor,1.15+clear*.43);
        let tint = vec3f(1,.99,1.08)+clear*vec3f(-.07,-.04,.53);
        skyColor = max(skyColor*.32,vivid)*mix(4.25,3.35,clear)*tint;
    }
    return skyColor+sunE()*(veil+disk*60.0);
}

// Spray from the surf hangs just above the sea and thickens at dusk.
fn misty(d: vec3f, range: f32) -> f32 {
    let top = mix(11.0,8.5,dusk());
    let rise = select(d.y,.01,abs(d.y)<.01)/top;
    let layer = exp(-max(eye().y,0.0)/top)*(1.0-exp(-rise))/rise;
    return mix(.00042,.0021,dusk())*layer*max(0.0,range-18.0);
}
// Sun left over by the clouds drifting past overhead. Dusk has no clear edge.
// They pass over the sea, the headland and the island, and leave the beach in
// the sun, where the plants need it for their shadows.
fn clouds(p: vec3f) -> f32 {
    let local = p.xz+vec2f(3,0);
    if dusk()>.5 || dot(local,local)<=26.0*26.0 {return 1.0;}
    let over = p.xz-sun().xz/max(.2,sun().y)*p.y+vec2f(-6.5,-2.2)*clock();
    let a = textureSampleLevel(noise,tile,over/620.0+vec2f(.13,.42),1.0).b;
    let b = textureSampleLevel(noise,tile,over/171.0,1.0).b;
    let away = smoothstep(26.0,95.0,length(local));
    return 1.0-.66*smoothstep(.50,.64,a+.22*(b-.5))*away;
}

// Clean sea air. Blue leaves the ray first and is replaced by horizon light.
fn haze(c: vec3f, p: vec3f) -> vec3f {
    let d = p-eye();
    let range = length(d);
    let far = sky(normalize(vec3f(d.x,abs(d.y)*.3+.03*length(d.xz),d.z)),4.0);
    // Salt haze scatters forward, so land under the sun loses more contrast.
    let toward = sq(sat(dot(d/range,normalize(vec3f(sun().x,0,sun().z)))));
    let mist = misty(d,range);
    let through = exp(-range*vec3f(.000125,.00016,.00024)*(1.0+1.3*toward*dusk())-mist);
    return c*through+far*mix(1.72,1.0,dusk())*(1.0-through);
}

// Tilt a normal by a height in metres, whatever its mapping (Mikkelsen).
fn bump(p: vec3f, n: vec3f, height: f32) -> vec3f {
    let dx = dpdx(p);
    let dy = dpdy(p);
    let a = cross(dy,n);
    let b = cross(n,dx);
    let det = dot(dx,a);
    let slope = sign(det)*(dpdx(height)*a+dpdy(height)*b);
    return normalize(max(abs(det),1.e-12)*n-slope);
}
// Turns every frame, so the temporal pass averages noisy filters.
fn spin(p: vec3f) -> f32 {
    return fract(hash(p.xz*41.3+p.yy*17.1)+view.data[10].x%64.0*.618034);
}
fn fresnel(a: f32, f: f32) -> f32 { return f+(1.0-f)*pow(1.0-sat(a),5.0); }
// Analytic environment BRDF (Lazarov, Karis). Scale and bias for f0.
fn environmentBRDF(nv: f32, rough: f32) -> vec2f {
    let r = rough*vec4f(-1,-.0275,-.572,.022)+vec4f(1,.0425,1.04,-.04);
    let a = min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;
    return vec2f(-1.04,1.04)*a+r.zw;
}
// GGX with height-correlated masking. Multiply by sunE and visibility.
fn sunGlint(n: vec3f, v: vec3f, rough: f32, f0: f32) -> f32 {
    let h = normalize(v+sun());
    let nl = sat(dot(n,sun()));
    let nv = max(dot(n,v),0.001);
    let nh = sat(dot(n,h));
    let a = max(rough*rough,0.0015);
    let d = a*a / (PI*sq(1.0+(a*a-1.0)*nh*nh));
    let g = 0.5/max(nl*sqrt(a*a+(1.0-a*a)*nv*nv)+nv*sqrt(a*a+(1.0-a*a)*nl*nl),0.001);
    return nl*fresnel(dot(v,h),f0)*d*g;
}
