// Spray from the surf hangs just above the sea and thickens at dusk.
fn misty(d: vec3f, range: f32) -> f32 {
    let top = mix(11.0,8.5,probeIndex());
    let rise = select(d.y,.01,abs(d.y)<.01)/top;
    let layer = exp(-max(eye().y,0.0)/top)*(1.0-exp(-rise))/rise;
    return mix(.00042,.0021,probeIndex())*layer*max(0.0,range-18.0);
}
// Sun left over by the clouds drifting past overhead. Dusk has no clear edge.
// They pass over the sea, the headland and the island, and leave the beach in
// the sun, where the plants need it for their shadows.
fn clouds(p: vec3f) -> f32 {
    let local = p.xz+vec2f(3,0);
    if probeIndex()>.5 || dot(local,local)<=26.0*26.0 {return 1.0;}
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
    let through = exp(-range*vec3f(.000125,.00016,.00024)*(1.0+1.3*toward*probeIndex())-mist);
    return c*through+far*mix(1.72,1.0,probeIndex())*(1.0-through);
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
