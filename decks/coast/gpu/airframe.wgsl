struct Vertex { point: vec4f, normal: vec4f }
@group(0) @binding(20) var<storage,read> model: array<Vertex>;
@group(0) @binding(7) var reflectedObjects: texture_2d<f32>;

struct Airframe {
    @builtin(position) clip: vec4f,
    @location(0) pos: vec3f,
    @location(1) n: vec3f,
    @location(2) @interpolate(flat) material: u32,
}

fn aircraft(i: u32, mode: u32) -> Airframe {
    let vertex = model[i];
    let p = vertex.point.xyz;
    let n = vertex.normal.xyz;
    let id = u32(vertex.point.w);
    let world = p+view.data[11].xyz;
    var clip = project(world);
    if mode==1u {clip = project(world*vec3f(1,-1,1));}
    if mode==2u {clip = wingClip(p);}
    if view.data[13].x<0.5 {clip = vec4f(-2,-2,2,1);}
    return Airframe(clip,p,n,id);
}

@vertex fn vs12(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return aircraft(i,2u).clip;}
@fragment fn fs12() -> @location(0) f32 {return 1.0;}
@vertex fn vs13(@builtin(vertex_index) i:u32) -> Airframe {return aircraft(i,0u);}
@vertex fn vs14(@builtin(vertex_index) i:u32) -> Airframe {return aircraft(i,1u);}

fn aperture(uv: vec2f, radius: vec2f, corner: f32) -> f32 {
    let d = abs(uv)-radius+corner;
    return length(max(d,vec2f(0)))+min(max(d.x,d.y),0.0)-corner;
}

const VERMILION = vec3f(0.400,0.022,0.010);
const ENAMEL = vec3f(0.819,0.813,0.747);
const NAVY = vec3f(0.013,0.036,0.074);
const BLACK = vec3f(0.009,0.012,0.016);
const HONEY = vec3f(0.96,0.38,0.012);

// Distance to the nearest of a row of lines, and how much of a pixel a
// three-millimetre seam at that distance covers.
fn every(a:f32, step:f32) -> f32 {return (abs(fract(a/step+.5)-.5))*step;}
fn groove(d:f32, px:f32) -> f32 {
    let r = .0032+px*.6;
    return .0032/r*smoothstep(r*1.5,r*.4,abs(d));
}
fn windows(p:vec3f) -> f32 {
    let at = p.zy;
    return min(aperture(at-vec2f(0.197,-.414),vec2f(.401,.295),.072),
        min(aperture(at-vec2f(-.698,-.408),vec2f(.407,.297),.07),aperture(at-vec2f(-1.545,-.394),vec2f(.338,.239),.106)));
}
// Look through the glass. Follow the ray across a simple cabin: two rows of
// seats, a pilot, and out again wherever it meets another window.
fn cockpit(p:vec3f, n:vec3f, v:vec3f) -> vec3f {
    let d = -v;
    let low = vec3f(-.62,-1.35,-1.98);
    let high = vec3f(.62,-.09,.93);
    let inside = clamp(p,low+.001,high-.001);
    let slab = max((low-inside)/d,(high-inside)/d);
    let leave = min(slab.x,min(slab.y,slab.z));
    let end = inside+d*leave;
    var color = vec3f(.115,.105,.090)*irradiance(vec3f(0,1,0))*.30*(.4+.6*sat((end.y+1.35)*.9));
    let side = slab.x<=min(slab.y,slab.z) && windows(end)<0.0;
    let ahead = slab.z<=min(slab.x,slab.y) && d.z>0.0 && end.y>-.66;
    if side || ahead {color = reflection(d,.02)*vec3f(.80,.86,.84);}
    var nearest = leave;
    let center = array<vec3f,8>(vec3f(.27,-.40,.10),vec3f(.27,-.76,.06),vec3f(.27,-.74,-.16),vec3f(-.27,-.74,-.16),
        vec3f(.27,-.76,-1.06),vec3f(-.27,-.76,-1.06),vec3f(.27,-.47,-.17),vec3f(-.27,-.47,-.17));
    let radius = array<vec3f,8>(vec3f(.085,.125,.105),vec3f(.205,.27,.13),vec3f(.215,.33,.075),vec3f(.215,.33,.075),
        vec3f(.215,.32,.08),vec3f(.215,.32,.08),vec3f(.11,.09,.045),vec3f(.11,.09,.045));
    let tint = array<vec3f,8>(vec3f(.20,.12,.085),vec3f(.045,.065,.10),vec3f(.10,.062,.038),vec3f(.10,.062,.038),
        vec3f(.10,.062,.038),vec3f(.10,.062,.038),vec3f(.10,.062,.038),vec3f(.10,.062,.038));
    for (var j=0u;j<8u;j++) {
        let o = (inside-center[j])/radius[j];
        let e = d/radius[j];
        let b = dot(o,e);
        let a = dot(e,e);
        let k = b*b-a*(dot(o,o)-1.0);
        if k<=0.0 {continue;}
        let t = (-b-sqrt(k))/a;
        if t>0.0 && t<nearest {
            nearest = t;
            let m = normalize((o+e*t)/radius[j]);
            color = tint[j]*(irradiance(m)*.55+sunE()/PI*.16*sat(dot(m,sun())+.2));
        }
    }
    // Acrylic: old, slightly wavy, with a hard reflection of the sky.
    let bow = textureSampleLevel(noise,tile,p.zy*.6,2.5).xy-.5;
    let m = normalize(n+vec3f(0,bow.x,bow.y)*.06);
    let f = fresnel(sat(abs(dot(m,v))),.045);
    return color*(1.0-f)*vec3f(.86,.90,.88)+reflection(reflect(-v,m),.04)*f+sunE()*min(20.0,sunGlint(m,v,.10,.045))*airplaneLight(p+view.data[11].xyz,n);
}

fn livery(f: Airframe, mirror: bool) -> vec4f {
    let p = f.pos;
    let w = p+view.data[11].xyz;
    let v = normalize(eye()*select(vec3f(1),vec3f(1,-1,1),mirror)-w);
    var n = normalize(f.n);
    let x = abs(p.x);
    let id = f.material;
    var r = reflect(-v,n);
    var paint = ENAMEL;
    var metallic = 0.0;
    var rough = 0.303;
    var emitted = vec3f(0);
    var glass = false;
    let aa = clamp(max(fwidth(p.y),fwidth(p.z))*0.5,0.002,0.045);
    // Browsers reject derivatives after glass has returned, so take them first.
    let px = length(fwidth(p));
    let grime = textureSample(noise,tile,vec2f(p.z*.11,p.y*.9+p.x*.31));
    let speck = textureSample(noise,tile,p.zx*.63+p.yy*.41);
    switch id {
        case 0u: {
            let center = -.873-.119*p.z;
            let band = (p.y-center)/max(0.24,1.0+0.096*p.z);
            paint = mix(ENAMEL,VERMILION,smoothstep(-aa,aa,-band-0.015));
            if band>0.0 && band<0.091 {paint = NAVY;}
            if band>0.137 && band<0.162 {paint = HONEY;}
            if p.z< -3.96 && p.z> -4.22 {paint = NAVY;}
            let window = vec2f(p.z,p.y);
            let pilot = aperture(window-vec2f(0.197,-.414),vec2f(.401,.295),.072);
            let cabin = aperture(window-vec2f(-.698,-.408),vec2f(.407,.297),.07);
            let rear = aperture(window-vec2f(-1.545,-.394),vec2f(.338,.239),.106);
            let shield = aperture(vec2f(x,p.y+0.353),vec2f(.616,.306),.102);
            let edge = select(min(pilot,min(cabin,rear)),shield,p.z>.62);
            let pane = select(edge,max(edge,.025-x),p.z>.62);
            if pane<.035 && (x>.445 || p.z>.63) {
                paint = BLACK;
                glass = pane<0;
            }
            let door = aperture(window-vec2f(.171,-.687),vec2f(.43,.612),.114);
            if abs(door)<.008 && x>.57 {paint*=0.38;}
        }
        case 1u: {
            paint = VERMILION;
            if p.z<1.48 {paint=NAVY;}
            if p.z>2.34 {metallic=0.87; paint=vec3f(.77);}
        }
        case 3u: {paint=NAVY;}
        case 4u: {paint=BLACK*0.4; rough=0.8;}
        case 5u: {metallic=0.85; paint=vec3f(.48); rough=.33;}
        case 6u: {metallic=1; paint=vec3f(.88); rough=.17;}
        case 7u: {glass=true;}
        case 8u: {paint=BLACK; rough=0.57;}
        case 9u: {paint=HONEY;}
        case 10u: {paint=vec3f(0.018,0.47,0.043); emitted=paint*2;}
        case 11u: {paint=VERMILION; emitted=paint*2;}
        case 12u: {
            if x>5.96 || (x>5.53 && x<5.84) {paint=VERMILION;}
            if x>5.28 && x<5.44 {paint=NAVY;}
            if x>0.79 && abs(p.z+.518)<.019 {paint*=.25;}
            if abs(p.z-.965)<.085 && x<5.5 {paint=VERMILION;}
            if p.z<-.56 && abs(x-4.52)<.035 {paint=NAVY;}
        }
        case 13u: {
            let y = p.y-.086*max(0.0,p.z-.16)*max(0.0,p.z-.16);
            if y< -2.355 {paint=NAVY;}
            if y> -2.32 && y< -2.282 {paint=VERMILION;}
            if p.z>2.29 {paint=VERMILION;}
            if p.z< -3.69 {paint=BLACK;}
            rough=0.24;
        }
        case 14u: {
            paint = VERMILION;
            if p.y>0.79 && p.y<1.147 {paint=ENAMEL;}
            if p.y>0.541 && p.y<0.721 {paint=NAVY;}
            if abs(p.z+5.923+.181*p.y)<.017 {paint*=.4;}
        }
        default: {}
    }
    if glass {return vec4f(haze(cockpit(p,n,v)*mix(.45,1.0,airplaneLight(w,n)*.4+.6),w),1.5);}

    // Riveted sheet: seams at each frame, and skin that bows between them.
    let skin = id==0u || id==1u || id>=12u;
    var seam = 0.0;
    if id==0u {seam = max(groove(every(p.z+.17,.62),px),groove(every(p.y+.119*p.z+.60,.43),px)*step(p.z,.9));}
    if id==1u {seam = max(groove(p.z-1.92,px),groove(every(atan2(p.x,p.y+.93)*.684+.35,1.432),px));}
    if id==12u {seam = max(groove(every(x-.26,.56),px),max(groove(p.z-.50,px),groove(p.z+.14,px)));}
    if id==13u {seam = max(groove(every(p.z+.2,.58),px),groove(p.y+2.262-.02*p.z,px));}
    if id==14u {seam = groove(every(p.y-.17,.39),px);}
    let bow = textureSampleLevel(noise,tile,p.zx*.31+p.yy*vec2f(.27,.13),2.0).xy-.5;
    let rivets = groove(every(p.z*.9+p.x+p.y,.052),px*1.5)*smoothstep(.030,.012,max(px*6.0,0.0));
    n = normalize(n+vec3f(bow.x*.045,bow.y*.045,bow.x*.03)*f32(skin));
    if skin {
        paint = mix(paint,paint*.30,seam*.75)*(.93+.14*speck.b);
        paint *= 1.0-.10*rivets*groove(every(p.z+.12,.62),px+.004);
        // Sun and salt have chalked the enamel on upward faces.
        paint = mix(paint,vec3f(energy(paint))*1.1+.01,.03+.07*sat(n.y));
        rough = .40+.18*grime.b;
    }
    if id==0u || id==1u {
        // Exhaust soot streams back under the belly from the pipe.
        let aft = 1.45-p.z;
        let path = exp(-sq((p.x-.44+.04*aft)/(.12+.075*aft)))*smoothstep(-.80,-1.25,p.y+.1*p.z);
        paint = mix(paint,vec3f(.030,.026,.022),sat(path*smoothstep(0.0,.25,aft)*exp(-aft*.42)*(.45+.9*grime.w)));
    }
    if id==13u {
        // A tide mark, and salt dried in runs down the sides.
        let line = smoothstep(.06,.0,abs(p.y+2.43+.05*(speck.b-.5)));
        paint = mix(paint,vec3f(.17,.155,.115),line*.35*(.4+grime.b));
        paint = mix(paint,vec3f(.42),smoothstep(.62,.95,textureSampleLevel(noise,tile,vec2f(p.z*1.9,p.y*.13),0.0).b)*.16*smoothstep(-2.2,-2.4,p.y));
    }
    r = reflect(-v,n);
    let facing = sat(abs(dot(n,v)));
    let light = airplaneLight(w,n);
    let ambient = 1.0-0.52*sat(1.0-(abs(p.z)+0.27*x)*.86)*sat(.24-p.y);
    let indirect = irradiance(n)*ambient;
    let share = sunE()/PI*sat(dot(n,sun()))*light;
    let f0 = mix(vec3f(0.037),paint,metallic);
    let brdf = environmentBRDF(facing,rough);
    let base = paint*(indirect+share)*(1.0-metallic)+
        (f0*brdf.x+brdf.y)*reflection(r,rough)*ambient*mix(.25,1.0,metallic)+
        sunE()*light*min(12.0,sunGlint(n,v,rough,mix(.03,.74,metallic)))*mix(.4,1.0,metallic);
    // Clear lacquer over the paint: a second, sharp reflection that takes its
    // light from the layer below. Seams and grime break it up.
    let coat = select(0.0,1.0,skin || id==2u || id==3u)*(1.0-.8*seam)*(.78+.3*speck.w);
    let cf = fresnel(facing,.04)*sat(coat);
    let mirrored = reflection(r,.07)*ambient+sunE()*light*min(30.0,sunGlint(n,v,.13,.04)/max(cf,.04))*sat(coat);
    let result = emitted+base*(1.0-cf)+mirrored*cf;
    let part = energy(share)/max(1.e-4,energy(share+indirect));
    return vec4f(haze(result,w),1.0+sat(part));
}

@fragment fn fs13(f: Airframe) -> Surface {return Surface(livery(f,false),vec4f((view.last[12].xyz-view.data[11].xyz)*1.,1.));}
@fragment fn fs14(f: Airframe) -> @location(0) vec4f {return vec4f(livery(f,true).rgb,travelled(f.pos+view.data[11].xyz,0.0));}

// Integrate the angular extent of the three blades over a short exposure.
// Alpha is the fraction of exposure time covered by a blade at that radius.
struct Rotor { @builtin(position) clip: vec4f, @location(0) xy: vec2f }
@vertex fn vs16(@builtin(vertex_index) i:u32) -> Rotor {
    let xy = (grid(i,1u,1u)*2.0-1.0)*1.189;
    let p = view.data[11].xyz+vec3f(xy.x,xy.y-.93,2.53);
    return Rotor(project(p),xy);
}
@fragment fn fs16(f:Rotor) -> Surface {
    let r = max(.08,length(f.xy));
    let width = mix(.16,.077,smoothstep(.44,1.18,r));
    let sweep = TAU*31.0/154.0;
    let a = atan2(f.xy.y,f.xy.x)-.05*r-clock()*TAU*31.0;
    let arc = abs(fract(a*3.0/TAU+.5)-.5)*TAU/3.0;
    let feather = .5*width/r+min(.24,fwidth(r));
    let swept = 1.0-smoothstep(sweep*.5-feather,sweep*.5+feather,arc);
    let alpha = min(.7,(.08+.92*swept)*width/(r*sweep))*
        (1.0-smoothstep(1.14,1.187,r))*view.data[13].x;
    let color = mix(vec3f(.013,.018,.02),HONEY,smoothstep(1.055,1.094,r));
    return Surface(vec4f(color*alpha,alpha),vec4f((view.last[12].xyz-view.data[11].xyz)*alpha,alpha));
}
