// Water torn off the breakers. Each drop is worked out from its own birth, so
// pausing, scrubbing and replaying always show the same splash.
struct Drop {
    @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) p: vec3f,
    @location(2) @interpolate(flat) kind: vec4f,
}
@vertex fn vs39(@builtin(vertex_index) i:u32, @builtin(instance_index) id:u32) -> Drop {
    let none = Drop(vec4f(-2,-2,2,1),vec2f(0),vec3f(0),vec4f(0));
    let mist = id%5u==0u;
    let life = select(.62,1.15,mist)*(.6+.8*hash(vec2f(f32(id),4.7)));
    let turn = clock()/life+hash(vec2f(f32(id),9.1));
    let seed = vec2f(f32(id)*.731,floor(turn)%977.0);
    let age = fract(turn)*life;
    let born = clock()-age;
    let z = (hash(seed+1.3)-.5)*84.0;
    // Look for the lip of a roller among a few places along the slope.
    var x = 0.0;
    var best = vec4f(0);
    let first = 2.0+hash(seed+5.1)*4.6;
    for (var j=0u;j<5u;j++) {
        let at = first+f32(j)*4.6;
        let s = shoal(at,z,born);
        if s.z>best.z {best = s; x = at;}
    }
    // Only a tall, overturning front throws water.
    let force = smoothstep(.42,.85,best.z)*smoothstep(.22,.75,best.x);
    if hash(seed+7.7)>force {return none;}
    let r = vec3f(hash(seed+2.9),hash(seed+3.8),hash(seed+6.4));
    let burst = .35+.65*hash(floor(vec2f(z*1.3,seed.y))+3.3);
    let v = vec3f(-1.0-1.9*r.x,(1.0+3.1*r.y*r.y)*burst,(r.z-.5)*1.5)*mix(.55,1.0,force)*select(vec3f(1),vec3f(1,.32,1),mist);
    let drag = select(.7,2.6,mist);
    let slowed = (1.0-exp(-drag*age))/drag;
    var p = vec3f(x+shore(z),best.x-.065*x+.02+.10*r.z,z)+v*slowed;
    p.y -= select(.5*9.81,.42,mist)*age*age;
    p.x -= .5*age*select(.0,1.0,mist);
    let toEye = eye()-p;
    let range = length(toEye);
    let natural = select(.0035+.011*pow(r.z,3.0),(.16+.34*r.x)*(.5+1.5*age),mist);
    // Below a pixel, a drop keeps its size on screen and loses opacity.
    let pixel = .62*range*scale().y/view.viewport.y;
    // A lens never focuses on a bead right in front of it. Keep them small.
    let radius = max(select(min(natural,.0016*range),natural,mist),pixel);
    let shrink = pow(min(1.0,natural/radius),1.5);
    let corner = grid(i,1u,1u)*2.0-1.0;
    let forward = toEye/range;
    let side = normalize(cross(UP,forward));
    let up = cross(forward,side);
    // Drops smear along their path during the exposure.
    let velocity = v*exp(-drag*age)-vec3f(0,select(9.81,.84,mist)*age,0);
    let streak = vec2f(dot(velocity,side),dot(velocity,up))*select(.006,.0,mist);
    let flat = corner*radius+streak*corner.y*.5;
    let q = p+side*flat.x+up*flat.y;
    let u = age/life;
    let alpha = select(.85*shrink,.075*force*smoothstep(0.0,.12,u),mist)*(1.0-u*u);
    return Drop(project(q),corner,q,vec4f(alpha,select(0.0,1.0,mist),r.x,force));
}
@fragment fn fs39(f:Drop) -> @location(0) vec4f {
    let r2 = dot(f.uv,f.uv);
    if r2>1.0 {discard;}
    let v = normalize(eye()-f.p);
    let ahead = pow(sat(dot(-v,sun())),5.0);
    if f.kind.y>.5 {
        let cloud = textureSampleLevel(lace,tile,f.uv*.09+f.kind.z*7.0,3).b;
        let alpha = f.kind.x*sq(1.0-r2)*(.35+1.3*cloud);
        let lit = irradiance(UP)*.8+sunE()/PI*(.45+.8*ahead);
        return vec4f(haze(lit*.8,f.p),1)*alpha;
    }
    // A falling bead shows the scene behind it upside down, and one hard glint.
    let n = vec3f(f.uv,sqrt(max(0.0,1.0-r2)));
    let through = irradiance(normalize(-v*.5+vec3f(0,-f.uv.y,0)));
    let rim = irradiance(UP)*(.25+.9*r2);
    let glint = smoothstep(.55,.95,dot(n,normalize(vec3f(.35,.6,.7))));
    let c = through*.55+rim*.5+sunE()/PI*(glint*1.8+1.6*ahead+.12);
    return vec4f(haze(c,f.p),1)*f.kind.x*smoothstep(1.0,.72,r2);
}
