// An advancing front is sampled at slightly different times along the
// shoreline. Changing camera or seeking never changes the state of the water.
// Returns the phase of the solver's cycle, and how much of a second set.
fn arrival(x:f32, z:f32, time:f32) -> vec2f {
    let delta = .32*sin(z*.31+.018*x)+.95*sin(z*.093-1.47)+.045*z;
    let drift = textureSampleLevel(noise,tile,vec2f(x*.007,z*.0135)+vec2f(.0031,.0044)*time,4);
    let local = textureSampleLevel(noise,tile,vec2f(x*.016,z*.044)+vec2f(.034,.013)*time,2).b-.5;
    let phase = (time+delta+1.5*(drift.b-.5)+.7*local)/16.0+.5/512.0;
    // Crests are only tens of metres long. Where two sets meet, each fades
    // through the other and leaves an unbroken shoulder between them.
    return vec2f(phase,smoothstep(.36,.64,drift.w+.12*sin(z*.071+.9)));
}
fn shoal(x:f32, z:f32, time:f32) -> vec4f {
    let u = clamp((x+8.0)/40.96,.0005,.9995);
    let at = arrival(x,z,time);
    // Most places belong to one set alone.
    var s = vec4f(0);
    if at.y<.999 {s += (1.0-at.y)*heaped(textureSampleLevel(transect,tile,vec2f(u,at.x),0),x,z,at.x);}
    if at.y>.001 {s += at.y*heaped(textureSampleLevel(transect,tile,vec2f(u,at.x+.352),0),x,z,at.x+.352);}
    return s;
}
@compute @workgroup_size(8,8) fn cs4(@builtin(global_invocation_id) i:vec3u) {
    let uv = (vec2f(i.xy)+0.5)/vec2f(textureDimensions(destination));
    let z = (uv.y-0.5)*128.0;
    let x = uv.x*40.96-8.0;
    // Render a finite-width roller. A hydraulic jump is a discontinuity in
    // the solver. Broaden once here, keeping wet/dry limits at the swash.
    let interval = mix(.03,.125,smoothstep(-2.0,16.0,x));
    var hv = shoal(x,z,clock())*.24;
    for(var j=1; j<=4; j++) {
        let weight = array<f32,4>(0.203,0.117,0.048,0.012);
        hv += (shoal(x-interval*f32(j),z,clock())+shoal(x+interval*f32(j),z,clock()))*weight[j-1];
    }
    textureStore(destination,i.xy,hv);
}

// These two fields feed screen shading only. Keep edge cells for
// clamp-to-edge sampling outside the domain. Interior workgroups need
// one extra texel for filtering and the full width of the winding shore.
fn foamVisible(i:vec2u, neighbours:bool) -> bool {
    let n = textureDimensions(destination);
    if any(i==vec2u(0)) || any(i+1u==n) {return true;}
    let cell = vec2f(40.96,128)/vec2f(n);
    let center = (vec2f(i/8u*8u)+4.0)*cell-vec2f(8,64);
    let at = vec3f(center.x,0,center.y);
    var halfSize = vec3f(5.0*cell.x+2.1,8.0,5.0*cell.y);
    if neighbours {
        // Lacing also samples a slope one footprint away. Bound the
        // largest gap using the farthest possible point in this group.
        let range = distance(eye(),at)+length(halfSize);
        let gap = max(.012,8.0*range/max(1.0,view.viewport.y-8.0));
        halfSize += vec3f(gap,0,gap);
    }
    return intersects(at-halfSize,at+halfSize);
}

// Foam left behind by fronts that have already passed. Look back along the
// path of the water instead of integrating, so any moment can be drawn first.
// R: remaining cover. G: how recently a front passed.
@group(0) @binding(59) var residue: texture_2d<f32>;
@compute @workgroup_size(8,8) fn cs37(@builtin(global_invocation_id) i:vec3u) {
    if !foamVisible(i.xy,false) {return;}
    let uv = (vec2f(i.xy)+0.5)/vec2f(textureDimensions(destination));
    let z = (uv.y-0.5)*128.0;
    let x = uv.x*40.96-8.0;
    var cover = 0.0;
    var recent = 0.0;
    var at = x;
    for (var j=0; j<24; j++) {
        let age = f32(j)*.34;
        // Even a completely white front at this age cannot increase
        // either maximum. All earlier ones have faded further.
        let kept = exp(-age*.33);
        let fresh = exp(-age*1.5);
        if cover>=kept && recent>=fresh {break;}
        let s = shoal(at,z,clock()-age);
        at -= clamp(s.y,-.6,.6)*.34*.55;
        cover = max(cover,sat(s.z*1.35)*kept);
        recent = max(recent,s.z*fresh);
    }
    // Depth and wetness ride along, so sand needs only this one texture.
    let now = textureSampleLevel(surf,linearClamp,uv,0);
    textureStore(destination,i.xy,vec4f(cover,recent,now.x,now.w));
}
// Foam is stretched by the water it lies on. Follow each point back to where
// it was when its pattern began, for two patterns that take turns, so neither
// is stretched for more than a few seconds. RG: metres moved across the shore.
const DRIFT = 3.6;
fn foamTurn() -> f32 {return 1.0-abs(2.0*fract(clock()/DRIFT)-1.0);}
@group(0) @binding(71) var drift: texture_2d<f32>;
// Only the velocity of shoal is needed along a streamline. The breaking
// fronts change its height and foam but leave this channel alone.
fn flowSpeed(x:f32,z:f32,time:f32) -> f32 {
    let u = clamp((x+8.0)/40.96,.0005,.9995);
    let at = arrival(x,z,time);
    var v = 0.0;
    if at.y<.999 {v += (1.0-at.y)*textureSampleLevel(transect,tile,vec2f(u,at.x),0).y;}
    if at.y>.001 {v += at.y*textureSampleLevel(transect,tile,vec2f(u,at.x+.352),0).y;}
    return v;
}
@compute @workgroup_size(8,8) fn cs44(@builtin(global_invocation_id) i:vec3u) {
    if !foamVisible(i.xy,true) {return;}
    let turn = foamTurn();
    let uv = (vec2f(i.xy)+0.5)/vec2f(textureDimensions(destination));
    let z = (uv.y-0.5)*128.0;
    let x = uv.x*40.96-8.0;
    var moved = vec2f(0);
    for (var k=0;k<2;k++) {
        if (k==0 && turn<=.36) || (k==1 && turn>=.64) {continue;}
        let step = fract(clock()/DRIFT+.5*f32(k))*DRIFT/9.0;
        var at = x;
        for (var j=0;j<9;j++) {at -= clamp(flowSpeed(at,z,clock()-(f32(j)+.5)*step),-1.4,1.4)*.6*step;}
        moved[k] = x-at;
    }
    textureStore(destination,i.xy,vec4f(moved,0,0));
}

// Bubbles from tools/coast/beach.py. R: threads between cells, G: heaps,
// B and A: clouds.
@group(0) @binding(70) var froth: texture_2d<f32>;
fn at(p:vec2f, size:f32, shift:f32, texel:f32) -> vec4f {
    return textureSampleLevel(froth,tile,p/size+shift,max(0.0,log2(texel*1024.0/size)));
}
// Broken water piles up in rounded heaps, from the size of a barrel to a
// fist. `rise` slides the pattern along a steep face, so it never smears.
fn heaps(xz:vec2f, rise:f32, texel:f32) -> f32 {
    let q = xz+vec2f(2.1*clock()+1.7*rise,.1*clock()+.35*rise);
    let a = at(q,6.1,0.0,texel);
    let b = at(q,2.3,.4,texel);
    let c = at(q,.8,.2,texel);
    let rough = .45+1.1*smoothstep(.35,.65,b.b);
    return .14*(a.g-.42)+.10*(a.b-.5)+rough*(.070*(b.g-.42)+.036*(c.g-.42)+.014*(at(q.yx,.31,.6,texel).g-.42));
}
// How far the order in which holes open lies below the foam's cover.
fn net(q:vec2f, cover:f32, texel:f32) -> f32 {
    let w = at(q,9.0,0.0,texel);
    let p = q+.30*(w.ba-.5);
    let a = at(p,7.4,0.0,texel);
    let b = at(p,2.9,.37,texel);
    let c = at(p,1.05,.71,texel);
    let d = at(vec2f(.83*q.x+.56*q.y,.83*q.y-.56*q.x),.47,.13,texel);
    let e = at(vec2f(.36*q.x-.93*q.y,.93*q.x+.36*q.y)+.02*vec2f(b.b,c.b),.19,.5,texel);
    return cover*1.12-(.52*a.r+.33*b.r+.15*c.r+.16*(w.b-.5)+.05*(b.a-.5)+.13*(d.r-.35)+.05*(e.r-.35)+.05*(d.a-.5));
}
fn lacing(xz:vec2f, cover:f32, texel:f32) -> f32 {
    if cover<.012 {return -1.0;}
    let moved = textureSampleLevel(drift,linearClamp,vec2f((coastal(xz)+8.0)/40.96,.5+xz.y/128.0),0).xy;
    let turn = foamTurn();
    if turn<=.36 {return net(xz-vec2f(moved.y,0)+vec2f(3.3,1.7),cover,texel);}
    let first = net(xz-vec2f(moved.x,0),cover,texel);
    if turn>=.64 {return first;}
    let second = net(xz-vec2f(moved.y,0)+vec2f(3.3,1.7),cover,texel);
    return mix(second,first,smoothstep(.36,.64,turn));
}
fn sampleResidue(p: vec2f) -> vec4f {
    return textureSampleLevel(residue,linearClamp,vec2f((coastal(p)+8.0)/40.96,0.5+p.y/128.0),0);
}

// Wind sea in three repeating tiles. Every component follows the dispersion
// relation and derivatives are analytic. RGBA: height, slope, crest measure.
@group(0) @binding(22) var chop: texture_2d<f32>;
@group(0) @binding(55) var windSea: texture_2d<f32>;
@group(0) @binding(62) var ripple: texture_2d<f32>;
fn component(uv:vec2f, mode:vec4f, size:f32, j:u32) -> vec4f {
    let wave = mode.xy*(TAU/size);
    let k = length(wave);
    let angle = TAU*dot(mode.xy,uv)+mode.w*clock()+f32(j*j)*1.927+f32(j)*.61;
    let s = sin(angle);
    let ak = mode.z;
    return vec4f(ak/k*(s+.5*ak*(2.0*s*s-1.0)),ak*(1.0+2.0*ak*s)*cos(angle)*wave/k,ak*s);
}
@compute @workgroup_size(8,8) fn cs33(@builtin(global_invocation_id) i:vec3u) {
    let uv = (vec2f(i.xy)+.5)/vec2f(textureDimensions(destination));
    var state = vec4f(0);
    for (var j=0u;j<72u;j++) {state += component(uv,SWELL[j],SWELL_M,j);}
    textureStore(destination,i.xy,state);
}
@compute @workgroup_size(8,8) fn cs15(@builtin(global_invocation_id) i:vec3u) {
    let uv = (vec2f(i.xy)+.5)/vec2f(textureDimensions(destination));
    var state = vec4f(0);
    for (var j=0u;j<80u;j++) {state += component(uv,CHOP[j],CHOP_M,j);}
    textureStore(destination,i.xy,state);
}
@compute @workgroup_size(8,8) fn cs38(@builtin(global_invocation_id) i:vec3u) {
    let uv = (vec2f(i.xy)+.5)/vec2f(textureDimensions(destination));
    var state = vec4f(0);
    for (var j=0u;j<80u;j++) {state += component(uv,RIPPLE[j],RIPPLE_M,j);}
    textureStore(destination,i.xy,state);
}

// Read a tile again, turned and offset, to hide its period.
fn crossed(sea:texture_2d<f32>, at:vec2f, shift:vec2f) -> vec4f {
    let uv = vec2f(.8*at.x-.6*at.y,.6*at.x+.8*at.y);
    let s = textureSampleLevel(sea,tile,uv+shift,0);
    return vec4f(s.x,.8*s.y+.6*s.z,-.6*s.y+.8*s.z,s.w);
}
fn incoming(xz:vec2f) -> vec4f {
    return .86*textureSampleLevel(windSea,tile,xz/SWELL_M,0)+.42*crossed(windSea,xz/SWELL_M,vec2f(.273,.62));
}

// Oppositely signed line vortices and their images in the water surface.
// A = half-spread and H = height obey 1/A² + 1/H² = K and
// d(A/H-H/A)/dt = circulation*K/(4*pi). Exponential decay limits age.
// A finite core regularizes the tangential velocity at the boundary.
fn wash(xz:vec2f) -> f32 {
    let plane = view.data[11];
    let params = view.data[12];
    if xz.y>=plane.z || view.data[13].x<.5 {return 0.0;}
    let t = (plane.z-xz.y)/plane.w;
    let decay = exp(-0.18*t);
    let integrated = params.y*(1.0-decay)/0.18;
    let k = params.z;
    let a = 0.5*params.x;
    let s = a/plane.y-plane.y/a+integrated*k/(4.0*PI);
    let ratio = 0.5*(s+sqrt(s*s+4.0));
    let sep = sqrt((1.0+ratio*ratio)/k);
    let h = sep/ratio;
    let dx = xz.x-plane.x+t*params.w;
    let hh = h*h+sq(0.35+0.13*t);
    let u = params.y*h/PI*(1.0/(hh+sq(dx-sep))-1.0/(hh+sq(dx+sep)));
    return u*smoothstep(0.0,0.49,t)*decay*view.data[13].x;
}

fn waves(xz:vec2f) -> vec4f {
    let x = coastal(xz);
    let field = sampleSurf(xz);
    let open = max(abs(xz.y)*0.58,x);
    let w = smoothstep(21.0,32.0,open);
    // Swell flattens as it feels the bottom on either side of the cove.
    let swell = incoming(xz).x*smoothstep(-1.0,15.0,x);
    let short = textureSampleLevel(chop,tile,xz/CHOP_M,0);
    let depth = mix(field.x,max(0.0,x*0.065+swell),w);
    var y = mix(field.x-x*0.065,swell,w);
    y += smoothstep(0.02,0.6,depth)*short.x;
    y -= 0.06*(1.0-smoothstep(0.0,0.016,depth));
    // Air lifts the roller into lumps that travel with the front.
    let roller = smoothstep(.18,.85,field.z)*(1.0-w)*smoothstep(.02,.35,depth);
    if roller>.01 {y += roller*(heaps(xz,field.x,.045)+.03);}
    // Suppress geometry frequencies beyond the resolution of the grid,
    // while keeping their filtered reflection in the pixel shader.
    let radius = length(xz);
    let filtered = mix(y,swell,smoothstep(53.0,109.0,radius)*smoothstep(.0,7.0,x));
    let subpixel = smoothstep(139.0,386.0,radius)*smoothstep(.0,7.0,x);
    return vec4f(filtered*(1.0-subpixel),depth,field.y,roller);
}
struct OceanPoint {
    @builtin(position) clip: vec4f, @location(0) world: vec3f, @location(1) flow: vec3f
}
fn seaXZ(uv:vec2f) -> vec2f {
    let z = uv.y*2.0-1.0;
    let x = -8.0+44.0*uv.x+15.0*pow(uv.x,5.0)/(1.005-uv.x);
    let ahead = basis()[2].xz;
    let middle = clamp(eye().z+ahead.y/max(.05,length(ahead))*7.0,-40.0,40.0);
    return vec2f(x,middle*(1.0-sq(sq(z)))+z*(15.0+42.0*z*z+20.0*pow(abs(z),4.0)/(1.00667-abs(z))));
}
@vertex fn vs7(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> OceanPoint {
    if hiddenPatch(id,true) {return OceanPoint(vec4f(-2,-2,2,1),vec3f(0),vec3f(0));}
    let uv = patchUV(i,id,u32(view.data[13].y)*3u,u32(view.data[13].z)*3u);
    var xz = seaXZ(uv);
    xz.x += bend(xz.y);
    let wave = waves(xz);
    let p = vec3f(xz.x,wave.x,xz.y);
    return OceanPoint(project(p),p,wave.yzw);
}

@vertex fn vs19(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32) -> Shade {
    let uv = patchUV(i,id,u32(view.data[13].y)/2u,u32(view.data[13].z)/2u);
    let xz = (uv-.5)*vec2f(27,32)+vec2f(5.5,0);
    return shade(vec3f(xz.x,waves(xz).x,xz.y),0u);
}
@fragment fn fs19(f:Shade) -> @location(0) f32 {
    if astray(f.clip,f.tile) {discard;}
    return 1.0;
}

@group(0) @binding(32) var lace: texture_2d<f32>;

// Beckmann slope distribution for unresolved capillaries. The resolved
// part of the wave spectrum drives the normal. Wider pixels integrate
// more slope variance. Include masking at both light and view angles.
fn sunlight(n:vec3f,v:vec3f,m2:f32) -> f32 {
    let l = sun();
    let h = normalize(v+l);
    let nl = max(0.0,dot(n,l));
    let nv = max(0.01,dot(n,v));
    let nh2 = max(.002,sq(sat(dot(n,h))));
    let d = exp((nh2-1.0)/(nh2*m2))/(PI*m2*nh2*nh2);
    let g = .5/max(nl*sqrt(m2+(1.0-m2)*nv*nv)+nv*sqrt(m2+(1.0-m2)*nl*nl),.001);
    return nl*fresnel(dot(v,h),.0204)*d*g;
}

// Cover c hides exactly that fraction of the surface. Widen the edge with
// the pixel, so distant lace fades to an even grey instead of sparkling.
fn breakup(order:f32, cover:f32, blur:f32) -> f32 {
    let soft = .05+.5*blur;
    return smoothstep(-soft,soft,cover*(1.0+2.0*soft)-soft-order);
}

// One pixel of water holds many slopes, so an object's image is smeared
// towards the eye. Average it over that spread, or it turns to speckles.
fn smeared(p:vec3f, v:vec3f, n:vec3f, reach:f32, pool:f32, spread:f32, most:f32) -> vec4f {
    let along = normalize(vec3f(v.x,0,v.z)+vec3f(1e-5,0,0));
    // Resolve the reflection in camera space. Its origin, incident ray
    // and tangent plane are shared by the entire footprint.
    let frame = basis();
    let flip = vec3f(1,-1,1);
    let origin = ((p-v*reach)*flip+UP*(2.0*pool)-eye())*frame;
    let normal = (n*flip)*frame;
    let axis = (along*flip)*frame;
    let inv = vec2f(.5,-.5)/scale();
    let center = (vec2f(view.data[1].w,0)+view.data[9].zw)*vec2f(.5,-.5);
    var sum = vec4f(0);
    var total = 0.0;
    for (var k=-2;k<=2;k++) {
        let lean = f32(k)*.62;
        let shift = lean*spread;
        let h = n+along*shift;
        let hit = origin+(normal+axis*shift)*(2.0*reach*dot(v,h)/dot(h,h));
        let uv = (hit.xy*inv+hit.z*center)/max(.01,hit.z)+.5;
        let seen = textureSampleLevel(reflectedObjects,linearClamp,uv,0);
        // Anything further off than `most` belongs to something behind.
        let inside = step(max(abs(uv.x-.5),abs(uv.y-.5)),.5)*step(seen.a,most);
        let w = exp(-.5*lean*lean);
        sum += vec4f(seen.rgb,min(seen.a,1.0))*w*inside;
        total += w;
    }
    return sum/total;
}
// The mirrored pass stores how far light travelled, so a ray can be matched
// with the object it meets: a pebble at arm's length or an island. Waves bend
// the ray, and the image breaks up more the further away its object is.
// `spread` is how much the slope varies inside this pixel.
fn mirroredObject(p:vec3f, v:vec3f, n:vec3f, spread:f32) -> vec4f {
    let bent = normalize(mix(UP,n,.72));
    let ray = reflect(-v,bent);
    let range = length(eye()-p);
    let size = vec2f(textureDimensions(reflectedObjects));
    let flying = view.data[13].x>.5;
    let poolHeight = select(0.0,max(0.0,p.y),p.y>0.0 && elevation(p.xz)>-.30);
    // A ray is a straight line in homogeneous clip space. Project the
    // origin and direction once, not once for every possible distance.
    let frame = basis();
    let origin = (p*vec3f(1,-1,1)-eye())*frame;
    let direction = (ray*vec3f(1,-1,1))*frame;
    let lift = (UP*frame)*(2.0*poolHeight);
    let offset = vec2f(view.data[1].w,0)+view.data[9].zw;
    let invScale = 1.0/scale();
    var reach = .12;
    for (var j=0;j<7;j++) {
        if j==6 {reach = 95.0;}
        // Stones on the beach were mirrored in the water lying around them.
        let pool = select(0.0,poolHeight,reach<3.0);
        let hit = origin+direction*reach+select(vec3f(0),lift,reach<3.0);
        let uv = (hit.xy*invScale+offset*hit.z)/max(.01,hit.z)*vec2f(.5,-.5)+.5;
        if max(abs(uv.x-.5),abs(uv.y-.5))<.5 {
            let a = textureLoad(reflectedObjects,vec2i(uv*size),0).a;
            let found = (a-1.0)*64.0-range;
            if a>1.0 && (abs(found-reach)<.75*reach+.05 || (found>60.0 && reach>60.0)) {
                let seen = smeared(p,v,bent,max(.02,found),pool,spread,1e3);
                // The middle ray decides, so fade before it starts to miss.
                return seen*sat((seen.a-.38)*1.7)/max(.38,seen.a);
            }
        }
        reach *= 2.9;
    }
    if !flying {return vec4f(0);}
    // Nothing in the way. The edge of the aircraft may still cover part of
    // the pixel.
    let plane = max(1.0,dot(view.data[11].xyz-p,ray));
    let near = length(p+ray*plane-view.data[11].xyz);
    if near>9.0 {return vec4f(0);}
    return smeared(p,v,bent,plane,0.0,spread,1.0+(range+plane+9.0)/64.0);
}
fn travelled(p:vec3f, pool:f32) -> f32 {
    return 1.0+length(vec3f(eye().x,2.0*pool-eye().y,eye().z)-p)/64.0;
}
@fragment fn fs7(in:OceanPoint) -> @location(0) vec4f {
    let p = in.world;
    let toEye = eye()-p;
    let range = length(toEye);
    let v = toEye/range;
    let xz = p.xz;
    let t = clock();
    let x = coastal(xz);
    let depth = max(in.flow.x,0.0);
    let edge = smoothstep(0.0,.20,depth);
    let footprint = min(length(fwidth(xz)),range*8.0/view.viewport.y);
    let coverage = 1.0-smoothstep(20.0,32.0,max(x,abs(xz.y)*0.58));

    // Resolve each tile only while its waves are wider than a pixel. The
    // slope variance that is left out goes into roughness instead.
    let losses = vec3f(smoothstep(1.4,11.0,footprint),smoothstep(.22,1.9,footprint),smoothstep(.03,.30,footprint));
    let patches = textureSampleLevel(noise,tile,xz/210.0+vec2f(.004,.001)*t,3);
    let breeze = .45+1.1*patches.b;
    let gust = wash(xz);
    let shear = sat(abs(gust)*.44)*smoothstep(0.0,.38,depth);
    let swell = incoming(xz);
    let short = textureSampleLevel(chop,tile,xz/CHOP_M,0);
    let fine = textureSampleLevel(ripple,tile,xz/RIPPLE_M,0)+
        .7*crossed(ripple,xz/(RIPPLE_M*.43),vec2f(.31,.17)-vec2f(.09*gust,0)*t*.02);
    var fx = 0.0;
    var fz = 0.0;
    var front = vec2f(0);
    if coverage>0.0 {
        fx = sampleSurf(xz+vec2f(.17,0)).x-sampleSurf(xz-vec2f(.17,0)).x;
        fz = sampleSurf(xz+vec2f(0,.34)).x-sampleSurf(xz-vec2f(0,.34)).x;
        front = vec2f(fx/.34-.065,fz/.68+.065*(shore(xz.y+.34)-shore(xz.y-.34))/.68);
    }
    let large = mix(swell.yz*(1.0-.92*losses.x)*smoothstep(-1.0,15.0,x),front,coverage);
    let slope = large+edge*(short.yz*(1.0-losses.y)+fine.yz*(1.0-losses.z)*(breeze+1.9*shear)*mix(.75,1.0,1.0-coverage));
    let unresolved = .0005+.0075*losses.x*(1.0-coverage)+.012*losses.y+.021*losses.z*breeze*breeze+.030*shear;
    let sigma = sqrt(unresolved*.5);

    // At a low angle only the slopes that face the eye are visible, so the
    // average reflection comes from higher in the sky than a mirror's.
    let level = normalize(vec3f(-slope.x,1,-slope.y));
    let facing = sat(dot(level,v));
    let n0 = normalize(level+vec3f(v.x,0,v.z)*sigma*1.15*(1.0-facing));
    let n = normalize(n0+v*max(0.0,.02-dot(n0,v)));
    let nv = max(.004,dot(n,v));
    // Mean Fresnel over a rough sea (Bruneton, Neyret and Holzschuch).
    let f = .02+.98*pow(1.0-nv,5.0*exp(-2.69*sigma))/(1.0+22.7*pow(sigma,1.5));
    let ray = reflect(-v,n);
    let rough = sqrt(sqrt(unresolved));
    var mirrored = reflection(ray,rough);
    // A ray that dips below the horizon meets another wave, not black.
    mirrored = mix(mirrored,irradiance(UP)*.42,.55*sat(-ray.y*3.0));

    let bulk = normalize(vec3f(-large.x,1,-large.y));
    let light = visibility(p,bulk);
    let object = mirroredObject(p,v,n,min(.055,.35*sigma+.16*length(fwidth(slope))));
    mirrored = mirrored*(1.0-object.a)+object.rgb;

    // Light that enters the water comes back out tinted by what it met:
    // clear water offshore, then a shelf, then sand and air in the surf.
    let state = sampleSurf(xz);
    let left = sampleResidue(xz);
    let churned = sat(left.x*1.2+left.y)*coverage;
    let shelf = 1.0-smoothstep(1.1,4.2,depth+.9*(patches.w-.5));
    let stirred = (1.0-smoothstep(.12,1.25,depth))*coverage;
    var tint = mix(vec3f(.0065,.0245,.0345),vec3f(.0175,.0500,.0505),shelf);
    tint = mix(tint,vec3f(.0740,.0985,.0900),sat(stirred*.62+churned*.50));
    let arriving = irradiance(UP)+sunE()*sun().y/PI*mix(light,1.0,.38+.42*edge);
    // Sun through the thin upper part of a wave, brightest looking towards it.
    let height = smoothstep(.22,.85,depth)*sat((p.y+.02)*2.3)*coverage+sat(p.y*.55)*(1.0-coverage)*(1.0-losses.x);
    let steep = sat(length(front)*2.1)*coverage+.10;
    let through = pow(sat(dot(-v,normalize(sun()-vec3f(0,sun().y*.55,0)))),2.5);
    let glow = vec3f(.020,.088,.066)*sunE()*height*steep*(.10+1.25*through)*light;
    let volume = arriving*tint+glow;

    // Project a refracted ray onto the locally sloping bed. Alpha in the
    // opaque buffer marks sky and solid objects that cannot act as sand.
    var below = volume;
    if depth<4.6 {
        let bent = refract(-v,n,1.0/1.333);
        let travel = depth/max(.27,-bent.y-.065*bent.x);
        let bottom = project(p+bent*travel);
        // Rays that leave the screen read the bed just inside its edge instead.
        let seen = bottom.xy/max(.01,bottom.w)*vec2f(.5,-.5)+.5;
        let sample = textureSampleLevel(opaque,linearClamp,1.0-abs(1.0-abs(seen)),0);
        let bed = mix(sample.rgb,arriving*vec3f(.165,.130,.085),sat(sample.a));
        let clear = exp(-mix(vec3f(.80,.26,.23),vec3f(2.6,1.9,2.05),sat(churned+.4*stirred))*travel);
        // Ripples focus the sun into a net of bright lines on the bed.
        let net = 1.0-sat(abs(short.w+.30*fine.w)*4.5);
        let caustic = 1.0+(.80*net*net-.26)*(1.0-losses.y)*smoothstep(.03,.4,depth)*light*sat(sun().y*2.2);
        below = mix(volume,bed*vec3f(.90,.95,.94)*max(.5,caustic),clear*(1.0-smoothstep(2.2,4.6,depth)));
    }
    let spec = sunlight(n0,v,max(.0011,unresolved+.0016));
    let color = mix(below,mirrored,f*mix(.25,1.0,smoothstep(0.0,.03,depth)))+light*sunE()*mix(1.0,.42,probeIndex())*spec/(1.0+.02*spec);

    // Two textures of foam. One rides the front, the other lies on the water
    // and is stretched as the back of the wave slides away.
    let blur = sat(footprint*1.7);
    let ride = (xz+vec2f(2.1*t,.1*t))/vec2f(4.1,5.3);
    let lie = (xz+vec2f(.33*t-state.y*.42,.07*t))/vec2f(8.6,6.4)+.012*short.yz;
    let a = textureSample(lace,ground,ride);
    // Evaluate derivatives before branching. Large stretches of open water
    // have no bubbles and need none of their material or lighting samples.
    let lieX = dpdx(lie);
    let lieY = dpdy(lie);
    let rideX = dpdx(ride);
    let rideY = dpdy(ride);
    let fineUV = ride*4.3+.37*a.a;
    let fineX = dpdx(fineUV);
    let fineY = dpdy(fineUV);
    let fizzUV = (xz+vec2f(1.5*t,0))*1.7;
    let fizzX = dpdx(fizzUV);
    let fizzY = dpdy(fizzUV);
    let breaking = smoothstep(.10,.62,state.z)*coverage;
    let rim = (1.0-smoothstep(.006,.055,depth))*smoothstep(.001,.006,depth)*(.35+.65*sat(left.x*2.0));
    let caps = smoothstep(.205,.36,swell.w+.6*short.w+.05*(patches.w-.5))*(1.0-coverage)*.8;
    // The last of the swash drains into lace instead of ending in a sheet.
    let trail = sat(left.x*coverage*mix(.74,.92,smoothstep(.01,.16,depth))+caps*.5);
    if depth<=0.0 {return vec4f(0);}
    let milk = sat(.16*trail+.22*breaking)*edge;
    let mixed = mix(color,arriving*vec3f(.25,.30,.285),milk*(1.0-f));
    let plain = smoothstep(.0,.020,depth);
    if trail==0.0 && breaking==0.0 && caps==0.0 && rim==0.0 {
        return vec4f(haze(mixed,p),1)*plain;
    }
    let b = textureSampleGrad(lace,ground,lie,lieX,lieY);
    let c = textureSampleGrad(lace,ground,lie.yx*3.7+.21,lieX.yx*3.7,lieY.yx*3.7);
    let texel = max(.0015,footprint*.8);
    // Fresh foam covers everything. Within seconds it opens into a net.
    let settled = .70*pow(trail,.92)+.22*smoothstep(.75,1.0,trail);
    let order = lacing(xz,settled,texel);
    let old = smoothstep(-.012-.12*blur,.075+.25*blur,order)*mix(.58,.985,smoothstep(.02,.30,order));
    let fresh = breakup(.62*a.g+.38*c.g,max(breaking*1.02,caps),blur);
    let film = breakup(.5*c.g+.5*b.g,rim*.9,blur)*.8;
    let white = sat(max(max(old,fresh),film));
    if white==0.0 {return vec4f(haze(mixed,p),1)*plain;}

    // Foam is a pile of bubbles: lumps the size of a hand, froth the size of a
    // coin, and pits where it has started to drain. Each has its own shade.
    let thick = sat(max(fresh*(.35+.8*breaking),old*.45));
    let foamy = textureSampleGrad(lace,ground,fineUV,fineX,fineY);
    let fizz = textureSampleGrad(noise,ground,fizzUV,fizzX,fizzY);
    let near = 1.0-smoothstep(.004,.03,footprint);
    let tap = vec2f(.012,.012)/vec2f(4.1,5.3);
    let lump = vec2f(textureSampleGrad(lace,ground,ride+vec2f(tap.x,0),rideX,rideY).b,
                     textureSampleGrad(lace,ground,ride+vec2f(0,tap.y),rideX,rideY).b)-a.b;
    let small = vec2f(textureSampleGrad(lace,ground,fineUV+vec2f(tap.x*.4*4.3,0),fineX,fineY).b,
                      textureSampleGrad(lace,ground,fineUV+vec2f(0,tap.y*.4*4.3),fineX,fineY).b)-foamy.b;
    // The same heaps as in the mesh, finer than it can follow.
    let gap = max(.012,footprint);
    var heap = 0.0;
    var piled = vec2f(0);
    if breaking>0.0 {
        heap = heaps(xz,depth,texel);
        piled = vec2f(heaps(xz+vec2f(gap,0),depth+fx/.34*gap,texel),
                      heaps(xz+vec2f(0,gap),depth+fz/.68*gap,texel))-heap;
    }
    // Lace has a little thickness too, highest along its threads.
    let thread = clamp(vec2f(lacing(xz+vec2f(gap,0),settled,texel),lacing(xz+vec2f(0,gap),settled,texel))-order,vec2f(-.6),vec2f(.6));
    let relief = clamp(lump*mix(3.0,.6,blur)+small*mix(3.0,.0,blur),vec2f(-1.0),vec2f(1.0))*(.3+.4*breaking)+
        clamp(piled/gap,vec2f(-1.8),vec2f(1.8))*breaking+clamp(thread/gap*.010,vec2f(-.7),vec2f(.7))*(1.0-breaking)+(fizz.xy-.5)*.6*near;
    let foamN = normalize(bulk+vec3f(-relief.x-.5*slope.x,0,-relief.y-.5*slope.y));
    let pits = (.35+.65*smoothstep(.0,.75,a.b))*(.55+.45*smoothstep(.05,.7,foamy.b))*(1.0-.25*near*fizz.b)*mix(1.0,sat(.50+heap*4.6),breaking);
    let hollow = mix(1.0,pits,.45+.55*breaking);
    let nl = dot(foamN,sun());
    // Light scatters far inside froth, so its shaded side still glows and its
    // thin crest lights up with the sun behind it.
    let wrap = sat(.24+.76*nl)*mix(light,1.0,.16)+.42*through*sat(height*1.3)*(1.0-sat(nl));
    let foam = (irradiance(normalize(foamN+vec3f(0,.6,0)))*mix(hollow,1.0,.15)+sunE()/PI*wrap*mix(hollow,1.0,.12)+glow*.5)*mix(vec3f(.46,.51,.51),vec3f(.70,.73,.735),thick);
    // The sheet thins to nothing over the wet sand. Foam keeps its body.
    let body = max(smoothstep(.0,.020,depth),smoothstep(.0,.0025,depth-.011*(1.0-white*c.g))*step(.5,white));
    return vec4f(haze(mix(mixed,foam,white),p),1)*body;
}
