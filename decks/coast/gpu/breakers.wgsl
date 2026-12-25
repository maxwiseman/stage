// The surf solver gives every point one height, so a wave can only step. Here
// the step rises, throws a sheet of water off its crest and falls into foam.
// Everything follows from the clock, so any moment can be drawn first.

// Where each of the three fronts is through the solver's 16 seconds, tracked
// by tools/coast/pack.py. R: metres from the shoreline. G: whether it exists.
@group(0) @binding(67) var fronts: texture_2d<f32>;
// The same for each strip of shore now. RGBA: front, presence, stage, unused.
@group(0) @binding(68) var lips: texture_2d<f32>;

fn front(k:u32, phase:f32) -> vec2f {
    return textureSampleLevel(fronts,tile,vec2f(phase,(f32(k)+.5)/3.0),0).xy;
}
// 0: the crest starts to lean over. 1: the sheet lands. Then it runs as foam.
// Neighbouring stretches break further out or closer in, so the curl peels.
fn stage(x:f32, z:f32, k:u32) -> f32 {
    let bar = textureSampleLevel(noise,tile,vec2f(z*.021+f32(k)*.37,.21+f32(k)*.29+.0011*clock()),2).b;
    return (6.4+11.0*smoothstep(.25,.75,bar)-x)/3.1;
}
// A crest stands taller and stays clear until its sheet lands.
fn heaped(water:vec4f, x:f32, z:f32, phase:f32) -> vec4f {
    var s = water;
    for (var k=0u;k<3u;k++) {
        let f = front(k,phase);
        let d = x-f.x;
        if f.y<.02 || d<-1.5 || d>9.0 {continue;}
        let at = stage(f.x,z,k);
        let rise = smoothstep(-1.2,.7,at)*(1.0-smoothstep(1.0,2.3,at));
        s.x += .24*rise*f.y*smoothstep(-.30,.35,d)*exp(-sq(max(0.0,d-.35)/1.5));
        let clear = 1.0-smoothstep(.75,1.15,at);
        s.z *= 1.0-clear*f.y*smoothstep(-1.4,-.4,d)*(1.0-smoothstep(4.0,9.0,d));
    }
    return s;
}

const REACH = 42.0;
fn strip(v:f32) -> f32 {let s = v*2.0-1.0; return REACH*s*(.36+.64*s*s);}
@compute @workgroup_size(8,8) fn cs41(@builtin(global_invocation_id) i:vec3u) {
    if i.y>=6u {return;}
    let z = strip(f32(i.x)/f32(textureDimensions(destination).x-1u));
    let k = i.y%3u;
    var x = 9.0;
    var f = vec2f(0);
    var share = 0.0;
    // A front's place depends on the phase, which depends a little on place.
    for (var j=0;j<5;j++) {
        let at = arrival(x,z,clock());
        f = front(k,select(at.x,at.x+.352,i.y>=3u));
        share = select(1.0-at.y,at.y,i.y>=3u);
        x = f.x;
    }
    textureStore(destination,i.xy,vec4f(x,f.y*smoothstep(.5,.85,share),stage(x,z,k),0));
}

fn tumbled(q:vec2f, texel:f32) -> f32 {
    return .095*(at(q,2.3,.4,texel).g-.42)+.045*(at(q,.8,.2,texel).g-.42)+.018*(at(q.yx,.31,.6,texel).g-.42);
}
struct Lip {
    @builtin(position) clip:vec4f, @location(0) p:vec3f, @location(1) n:vec3f,
    // Along the sheet, stage, distance along the shore, thickness.
    @location(2) state:vec4f,
}
const FALL = 9.81;
fn lip(i:u32, id:u32) -> Lip {
    // One 12 x 16 patch per strip. Collapse the last cell onto the
    // final sample so neighbouring strips share their endpoint.
    let samples = u32(view.data[13].z);
    let strips = samples/16u;
    let row = id/strips;
    let column = min(samples-1u,(id%strips)*16u+i/13u);
    let uv = vec2f(f32(i%13u)/12.0,f32(column)/f32(samples-1u));
    let f = textureLoad(lips,vec2u(column,row),0);
    let z = strip(uv.y);
    let crest = vec2f(f.x+.34+shore(z),z);
    // Nothing leans over here. Fold the strip into a point under the sand.
    if f.y<=.3 || f.z<=-.05 || f.x<=2.0 {
        let p = vec3f(crest.x,-3.0,z);
        return Lip(project(p),p,UP,vec4f(0));
    }
    let top = waves(crest).x;
    let high = clamp(top-waves(crest-vec2f(1.25,0)).x,0.0,1.4);
    // Fingers of water run ahead of the rest, more of them once it has broken.
    let broken = smoothstep(.8,1.5,f.z);
    let wide = textureSampleLevel(noise,tile,vec2f(z*.11+f32(row)*.3,.02*clock()+.4),1).b;
    let narrow = textureSampleLevel(noise,tile,vec2f(z*.47,.05*clock()+f32(row)*.21),1).r;
    let ragged = mix(.80+.40*wide,.25+.9*wide+.6*(narrow-.2),broken);
    let grown = smoothstep(-.05,1.0,f.z)*(1.0-smoothstep(1.05,1.9,f.z))*smoothstep(.22,.42,high)*smoothstep(.3,.9,f.y)*smoothstep(2.0,4.5,f.x);
    let flight = sqrt(2.0*(high+.04)/FALL)*1.04*grown*ragged;
    // Water leaves the crest faster than the wave moves and then only falls.
    let along = 1.55;
    let up = .42;
    let root = 1.0-min(1.0,uv.x*4.0);
    let age = max(0.0,uv.x-.25)/.75*flight;
    let back = crest+vec2f(root*.55*min(1.0,flight*6.0),0);
    var p = vec3f(crest.x-along*age,top+up*age-.5*FALL*age*age,z);
    if root>0.0 {p = vec3f(back.x,waves(back).x+.004-.03*root,z);}
    // Where nothing breaks the whole strip folds up under the surface.
    p.y -= .06*(1.0-smoothstep(.02,.08,flight));
    let speed = up-FALL*age;
    return Lip(project(p),p,normalize(vec3f(speed,along,.22*(narrow-.5))),vec4f(uv.x,f.z,z,flight));
}
@vertex fn vs42(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> Lip {return lip(i,id);}
@vertex fn vs43(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> Shade {return shade(lip(i,id).p,0u);}
@fragment fn fs43(f:Shade) -> @location(0) f32 {
    if astray(f.clip,f.tile) {discard;}
    return 1.0;
}
@fragment fn fs42(f:Lip) -> @location(0) vec4f {
    let p = f.p;
    let t = clock();
    let far = sat(length(fwidth(p))*1.7);
    let a = textureSample(lace,ground,vec2f(f.state.z/3.3,f.state.x*.22-.13*t));
    let b = textureSample(lace,ground,vec2f(f.state.z/1.1+.3,f.state.x*.55-.21*t));
    let wet = textureSample(ripple,tile,vec2f(f.state.z*.9,f.state.x*.5-.3*t)/RIPPLE_M);
    if f.state.w<.03 {discard;}
    let v = normalize(eye()-p);
    let lacy = textureSample(lace,ground,vec2f(f.state.z*1.27,f.state.x*2.6-.35*t)*1.9+.37*a.a);
    let broken = smoothstep(.80,1.25,f.state.y);
    // The same rounded heaps as the foam it falls into.
    let along = vec2f(f.state.z,f.state.x*1.1-.5*t);
    let texel = max(.0015,length(fwidth(p))*.8);
    let gap = max(.012,texel);
    let lump = tumbled(along,texel);
    let lean = clamp((vec2f(tumbled(along+vec2f(gap,0),texel),tumbled(along+vec2f(0,gap),texel))-lump)/gap,vec2f(-1.6),vec2f(1.6));
    let bumps = vec3f(a.b-.5,0,b.b-.5)*.5-vec3f(lean.y,0,lean.x);
    let outer = normalize(f.n+vec3f(0,.55*wet.y,.9*wet.z)+bumps*max(broken,.25));
    // The crest is almost edge-on. Only turn the normal where the eye really
    // sees into the curl, or the crest picks up the colour of the sand below.
    let faces = dot(outer,v);
    let n = select(normalize(outer+v*max(0.0,.06-faces)),-outer,faces<-.30);
    let light = visibility(p,n);
    let run = sat((f.state.x-.25)/.75);
    // The falling edge tears into drops first. After landing it is all froth.
    let torn = max(smoothstep(.62,1.0,run)*.85,broken*1.03);
    let white = breakup(.6*a.g+.4*b.g,max(torn,.14),far);
    let nv = sat(dot(n,v));
    let mirror = reflection(reflect(-v,n),.12);
    let shine = .02+.98*pow(1.0-nv,5.0);
    // Thin water passes most light, and greens it a little on the way.
    let behind = pow(sat(dot(-v,normalize(sun()-vec3f(0,sun().y*.55,0)))),2.5);
    let body = irradiance(-n)*vec3f(.10,.20,.17)+irradiance(n)*vec3f(.03,.07,.06)+sunE()*vec3f(.020,.088,.066)*(.16+1.1*behind)*mix(light,1.0,.35);
    let spec = min(sunGlint(n,v,.13,.02),7.0)*light;
    let water = mix(body,mirror,shine)+sunE()*mix(1.0,.42,probeIndex())*spec;
    let nl = dot(n,sun());
    let wrap = sat(.24+.76*nl)*mix(light,1.0,.16)+.35*behind;
    let foam = (irradiance(normalize(n+vec3f(0,.6,0)))+sunE()/PI*wrap)*vec3f(.68,.71,.715)*mix(1.0,sat(.52+lump*5.0)*(.55+.45*smoothstep(.05,.7,b.b)),.72*(1.0-.6*far));
    // Nothing is left at the very tip, so the mesh never shows its edge.
    let rim = 1.0-smoothstep(.80,.98,run+.34*a.b+.16*lacy.r);
    let start = smoothstep(.0,.22,f.state.x);
    let alpha = mix(.70+.30*shine,1.0,white)*rim*start*smoothstep(.03,.09,f.state.w);
    return vec4f(haze(mix(water,foam,white),p),1)*alpha;
}
