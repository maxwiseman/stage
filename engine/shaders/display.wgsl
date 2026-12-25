@group(0) @binding(6) var depthBuffer: texture_depth_2d;
@group(0) @binding(23) var lens: texture_2d<f32>;
@group(0) @binding(33) var glare: texture_2d<f32>;
@group(0) @binding(57) var glareWide: texture_2d<f32>;
@group(0) @binding(58) var glareFar: texture_2d<f32>;
@group(0) @binding(60) var before: texture_2d<f32>;
@group(0) @binding(61) var film: texture_2d<f32>;

fn energy(c:vec3f) -> f32 {return dot(c,vec3f(0.2126,0.7152,0.0722));}
fn viewZ(depth:f32) -> f32 {return 1.0/((1.0-depth)/view.data[7].w+depth/view.data[8].x);}

@vertex fn vs17(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f { return screen(i); }
fn viewRay(px:vec2i, size:vec2f) -> vec3f {
    let xy = ((vec2f(px)+.5)/view.viewport.xy*2.0-1.0)*vec2f(1,-1)-view.data[9].zw;
    return vec3f((xy-vec2f(view.data[1].w,0))*size,1);
}
fn viewPos(pixel:vec2i, size:vec2f) -> vec3f {
    let px = clamp(pixel,vec2i(0),vec2i(view.viewport.xy)-1);
    return viewRay(px,size)*viewZ(textureLoad(depthBuffer,px,0));
}
// Favour the continuous side of a silhouette when finding the surface plane.
fn oblique(p:vec3f, pixel:vec2i, stepPx:vec2i, size:vec2f) -> vec3f {
    let a = viewPos(pixel+stepPx,size)-p;
    let b = p-viewPos(pixel-stepPx,size);
    return select(a,b,abs(b.z)<abs(a.z));
}
// Sky blocked by nearby surfaces. Turn the pattern each frame and let the
// temporal pass average it. Only a short physical distance counts, so an
// aircraft metres above the water leaves no false contact shadow.
fn contact(pixel:vec2i, z:f32) -> f32 {
    if z>90.0 {return 1.0;}
    let size = scale();
    let p = viewPos(pixel,size);
    let n = normalize(cross(oblique(p,pixel,vec2i(1,0),size),oblique(p,pixel,vec2i(0,1),size))+vec3f(0,0,-1.e-11));
    let meters = min(1.3,.30+.034*z);
    let radius = clamp(.5*meters*view.viewport.y/(size.y*z),3.0,64.0);
    let seed = fract(52.9829189*fract(dot(vec2f(pixel)+5.588238*(view.data[10].x%32.0),vec2f(.06711056,.00583715))));
    var blocked = 0.0;
    let count = select(select(12u,8u,view.viewport.w<1.5),5u,view.viewport.w<.5);
    for (var i=0u; i<count; i++) {
        let angle = (f32(i)+seed)*2.39996;
        let r = sqrt((f32(i)+fract(seed*7.31+.5))/f32(count));
        let d = viewPos(pixel+vec2i(round(vec2f(cos(angle),sin(angle))*r*radius)),size)-p;
        let d2 = dot(d,d);
        blocked += max(0.0,dot(n,d)*inverseSqrt(max(d2,1.e-7))-.09)*sat(1.0-d2/(meters*meters));
    }
    let open = sat(1.0-2.3*blocked/f32(count));
    return mix(open,1.0,smoothstep(50.0,90.0,z));
}

// The last centimetres of shadow, too small for a shadow map: walk through the
// depth picture towards the sun until something stands in the way.
fn grounded(pixel:vec2i, z:f32) -> f32 {
    if z>45.0 || (view.viewport.w<.5 && filmSize().y<900.0) {return 1.0;}
    let size = scale();
    let p = viewPos(pixel,size);
    let toSun = sun()*basis();
    let reach = min(.55,.07+.022*z);
    let seed = fract(52.9829189*fract(dot(vec2f(pixel)+5.588238*(view.data[10].x%32.0),vec2f(.06711056,.00583715))));
    let steps = select(10,5,view.viewport.w<.5);
    let bias = .004+.0016*z;
    let thick = .018+.0045*z;
    var shadow = 0.0;
    for (var i=0;i<steps;i++) {
        let t = (f32(i)+.35+.65*seed)/f32(steps);
        let q = p+toSun*reach*t;
        let xy = q.xy/(size*q.z)+vec2f(view.data[1].w,0)+view.data[9].zw;
        let at = vec2i((xy*vec2f(.5,-.5)+.5)*view.viewport.xy);
        if any(at<vec2i(0)) || any(at>=vec2i(view.viewport.xy)) || q.z<.05 {break;}
        let behind = q.z-viewZ(textureLoad(depthBuffer,at,0));
        // Fade in and out of the thickness interval. A hard test turns
        // gentle changes in the slope of a surface into bands of shadow.
        if behind>bias && behind<thick {
            let hit = smoothstep(bias,bias*1.35,behind)*(1.0-smoothstep(.80*thick,thick,behind));
            shadow = max(shadow,hit*(1.0-.8*smoothstep(.55,1.0,t)));
            if shadow>=1.0 {break;}
        }
    }
    return 1.0-.88*shadow*(1.0-smoothstep(35.0,45.0,z));
}

// How much of the air between here and the sun is lit. Walk across the
// picture towards the sun and count open sky. What is below the horizon
// says nothing about the air above it.
@group(0) @binding(66) var shafts: texture_2d<f32>;
@vertex fn vs40(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f { return screen(i); }
@fragment fn fs40(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let clip = project(eye()+sun()*2000.0);
    if clip.w<=0.0 {return vec4f(1);}
    let start = pos.xy*4.0/view.viewport.xy;
    var path = clip.xy/clip.w*vec2f(.5,-.5)+.5-start;
    let aspect = vec2f(view.viewport.x/view.viewport.y,1);
    path *= min(1.0,.55/max(.001,length(path*aspect)));
    let seed = fract(52.9829189*fract(dot(floor(pos.xy)+5.588238*(view.data[10].x%32.0),vec2f(.06711056,.00583715))));
    let frame = basis();
    let size = scale();
    var open = 0.0;
    var total = 0.0;
    for (var i=0;i<20;i++) {
        let t = (f32(i)+seed)/20.0;
        let q = start+path*t;
        if any(abs(q-.5)>vec2f(.5)) {break;}
        let xy = (q*2.0-1.0)*vec2f(1,-1)-vec2f(view.data[1].w,0);
        let up = (frame*vec3f(xy*size,1)).y;
        let w = (1.0-.6*t)*step(0.0,up);
        open += w*step(1.0,textureLoad(depthBuffer,vec2i(q*view.viewport.xy),0));
        total += w;
    }
    return vec4f(select(1.0,open/max(total,.001),total>.01));
}

// Join opaque surfaces and water. Alpha of the opaque layer marks solids, and
// above 1 holds the share of light that came straight from the sun. Nearby
// geometry only hides the sky, so leave that share alone.
@fragment fn fs17(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let pixel = vec2i(pos.xy);
    let water = textureLoad(sea,pixel,0);
    let depth = textureLoad(depthBuffer,pixel,0);
    let z = viewZ(depth);
    // Contact darkens solids. Where the sea covers them completely,
    // neither the opaque colour nor its screen-space shadows contribute.
    var light = water.rgb;
    if water.a<1.0 {
        let base = textureLoad(opaque,pixel,0);
        // Solids encode 1 + the fraction of their light from the sun.
        // Exactly 1 is a fully shaded surface. Treating it as wet sand
        // subtracts sunlight a second time along a curved silhouette.
        let direct = select(.62,base.a-1.0,base.a>=1.0);
        var shaded = mix(contact(pixel,z),1.0,direct*.86);
        if direct>0.0 && water.a<.99 {shaded -= direct*(1.0-grounded(pixel,z));}
        light += base.rgb*max(shaded,.03)*(1.0-water.a);
    }
    // Sun caught by the mist on the way here, less where something shades it.
    let empty = depth>=1.0;
    let ray = basis()*(viewRay(pixel,scale())*z);
    let d = select(ray,normalize(ray)*700.0,empty);
    let range = length(d);
    let toward = dot(d/range,sun());
    let phase = .0383/pow(1.5184-1.44*toward,1.5);
    // Low sun lights the spray far more than the haze accounts for.
    let scattered = sunE()*phase*(1.0-exp(-misty(d,range)))*mix(1.0,3.6,dusk());
    let lit = textureSampleLevel(shafts,linearClamp,pos.xy/view.viewport.xy,0).r;
    // The captured sky already holds this light, so only take it away there.
    // Water must meet the sky, or a bright line runs along the horizon.
    let far = max(select(smoothstep(150.0,900.0,range),1.0,empty),water.a);
    light = max(light*.7,light+mix(.55,1.3,far)*scattered*(lit-far));
    // Inverse depth supplies both the nearest-surface test and defocus.
    return vec4f(min(light,vec3f(48.0)),1.0/z);
}

// Temporal resolve. Find where this surface was in the last frame, keep what
// still agrees with its neighbourhood, and add one new sample per pixel.
@vertex fn vs34(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f { return screen(i); }
fn squash(c:vec3f) -> vec3f {return c/(1.0+energy(c));}
fn expand(c:vec3f) -> vec3f {return c/max(.004,1.0-energy(c));}
fn opponent(c:vec3f) -> vec3f {return vec3f(.25*c.r+.5*c.g+.25*c.b,.5*(c.r-c.b),-.25*c.r+.5*c.g-.25*c.b);}
fn additive(c:vec3f) -> vec3f {return vec3f(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}

// Only the aircraft carries motion vectors when the camera is locked.
// Include a neighbourhood around its bounds so silhouette pixels still
// follow the nearest surface, even when the aircraft is a few pixels wide.
fn stationary(at:vec2f) -> bool {
    if any(view.data[0]!=view.last[1]) || any(view.data[1]!=view.last[2]) ||
       any(view.data[7]!=view.last[8]) {return false;}
    if view.data[4].w<.5 || all(view.data[2].xyz==view.last[3].xyz) {return true;}
    // Reject pixels outside the projected aircraft box. The fuselage
    // is much thinner than the wingspan. A sphere covers most of the
    // water as the plane passes, even when the camera is locked.
    let frame = basis();
    let halfSize = vec3f(7.31,2.41,7.01);
    let center = view.data[2].xyz-vec3f(0,.5,0)-eye();
    let far = dot(frame[2],center)+dot(abs(frame[2]),halfSize);
    if far<=0.0 {return true;}
    let uv = (at/view.viewport.xy*2.0-1.0)*vec2f(1,-1);
    let xy = (uv-view.data[9].zw-vec2f(view.data[1].w,0))*scale();
    let x = frame[0]-xy.x*frame[2];
    let y = frame[1]-xy.y*frame[2];
    let margin = 2.1*scale()*far/view.viewport.xy;
    return abs(dot(x,center))>dot(abs(x),halfSize)+margin.x ||
           abs(dot(y,center))>dot(abs(y),halfSize)+margin.y;
}
// XY is the previous image position. Z marks motion with the aircraft.
fn traced(pixel:vec2i, z:f32, flight:f32) -> vec3f {
    let at = basis()*(viewRay(pixel,scale())*z)+eye();
    // Distant points turn with the camera but do not move with the plane.
    let craft = at-view.data[2].xyz;
    let onPlane = view.data[4].w>.5 && z<view.data[8].x && abs(craft.x)<7.3 && craft.y>-2.9 && craft.y<1.9 && abs(craft.z)<7.0;
    let point = select(at,at+(view.last[3].xyz-view.data[2].xyz)*flight,onPlane);
    let delta = view.last[2].xyz-view.last[1].xyz;
    let f = normalize(select(vec3f(0,0,-1),delta,dot(delta,delta)>1.e-9));
    let r = normalize(cross(f,view.last[8].xyz)+vec3f(1.e-9,0,0));
    let v = (point-view.last[1].xyz)*mat3x3f(r,cross(r,f),f);
    let size = vec2f(filmSize().x/filmSize().y,1)*tan(view.last[1].w*PI/360.0);
    let xy = v.xy/(size*max(v.z,.001))+vec2f(view.last[2].w,0);
    return vec3f(xy*vec2f(.5,-.5)+.5,select(0.0,1.0,onPlane));
}
fn sharpHistory(uv:vec2f) -> vec4f {
    let p = uv*filmSize();
    let base = floor(p-.5)+.5;
    let f = p-base;
    let w0 = f*(-.5+f*(1.0-.5*f));
    let w1 = 1.0+f*f*(-2.5+1.5*f);
    let w2 = f*(.5+f*(2.0-1.5*f));
    let w3 = f*f*(-.5+.5*f);
    let w12 = w1+w2;
    let t = 1.0/filmSize();
    let a = (base-1.0)*t;
    let b = (base+w2/w12)*t;
    let c = (base+2.0)*t;
    let sum = textureSampleLevel(before,linearClamp,vec2f(b.x,a.y),0)*w12.x*w0.y+
        textureSampleLevel(before,linearClamp,vec2f(a.x,b.y),0)*w0.x*w12.y+
        textureSampleLevel(before,linearClamp,b,0)*w12.x*w12.y+
        textureSampleLevel(before,linearClamp,vec2f(c.x,b.y),0)*w3.x*w12.y+
        textureSampleLevel(before,linearClamp,vec2f(b.x,c.y),0)*w12.x*w3.y;
    return sum/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y);
}
@fragment fn fs34(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    // Gather around the display pixel's position in this frame's jittered
    // shading grid. Accumulate high-frequency detail at display resolution,
    // so changing the budget never stretches a finished, low-res picture.
    let grid = view.viewport.xy;
    let ratio = grid/filmSize();
    let at = pos.xy*ratio;
    if view.data[9].y<.5 {
        if all(ratio==vec2f(1)) {return textureLoad(lens,vec2i(pos.xy),0);}
        return textureSampleLevel(lens,linearClamp,pos.xy/filmSize(),0);
    }
    let limit = vec2i(grid)-1;
    let offset = view.data[9].zw*vec2f(.5,-.5)*grid;
    let pixel = clamp(vec2i(floor(at+offset)),vec2i(0),limit);
    let phase = at+offset-vec2f(pixel)-.5;
    // Measure the reconstruction footprint in display pixels. Widen it
    // slightly for large ratios so a sample always reaches the pixel.
    let axis = vec3f(-1.0,0.0,1.0);
    let kernel = -2.1/max(ratio*ratio,vec2f(.36));
    let wx = exp(kernel.x*(axis-phase.x)*(axis-phase.x));
    let wy = exp(kernel.y*(axis-phase.y)*(axis-phase.y));
    var mean = vec3f(0);
    var square = vec3f(0);
    var sum = vec4f(0);
    var weight = 0.0;
    let stillPixel = stationary(at);
    var nearest = 0.0;
    var front = pixel;
    // At reconstruction scales the outside lobe of the Gaussian carries
    // little weight. Keep its four nearest taps for stationary pixels and
    // the full neighbourhood for motion, edges of the aircraft and cuts.
    // A small footprint underestimates variation around fine geometry.
    // Keep the full neighbourhood for grass, leaves and the shoreline.
    let compact = stillPixel && ratio.x<.85 && textureLoad(sea,pixel,0).a>=1.0;
    let lo = select(vec2i(-1),select(vec2i(-1),vec2i(0),phase>vec2f(0)),compact);
    let hi = select(vec2i(1),lo+1,compact);
    for (var y=lo.y; y<=hi.y; y++) { for (var x=lo.x; x<=hi.x; x++) {
        let q = clamp(pixel+vec2i(x,y),vec2i(0),limit);
        let s = textureLoad(lens,q,0);
        let c = opponent(squash(s.rgb));
        mean += c;
        square += c*c;
        let w = wx[x+1]*wy[y+1];
        sum += vec4f(c,s.a)*w;
        weight += w;
        // The color taps already contain depth. No second 3x3 depth gather.
        if !stillPixel && s.a>nearest {nearest = s.a; front = q;}
    } }
    let fresh = sum/weight;
    let area = select(9.0,4.0,compact);
    mean /= area;
    let spread = sqrt(max(vec3f(0),square/area-mean*mean));
    var motion = 0.0;
    var old = vec4f(0);
    var aircraft = false;
    if stillPixel {
        // The fresh kernel already undoes jitter. A second sub-pixel
        // displacement in history softens leaves and sand on a held shot.
        old = textureLoad(before,vec2i(pos.xy),0);
    } else {
        let previous = traced(front,1.0/max(.000001,nearest),1.0);
        aircraft = previous.z>0.0;
        let uv = previous.xy+(at-vec2f(front)-.5+offset)/grid;
        if any(abs(uv-.5)>vec2f(.5)) {return vec4f(expand(additive(fresh.rgb)),fresh.a);}
        old = max(vec4f(vec3f(0),-8.0),sharpHistory(uv));
        motion = length(uv*filmSize()-pos.xy);
    }
    let kept = opponent(squash(old.rgb));
    // Hold a still picture tightly. Trust history less as the scene moves.
    let still = 1.0-smoothstep(.0,1.5,motion+60.0*abs(view.viewport.z-view.last[0].z));
    let room = spread*mix(1.15,2.6,still)+select(.0015,.003,compact);
    let clipped = clamp(kept,mean-room,mean+room);
    let frames = min(view.data[10].x+1.0,mix(13.0,48.0,still));
    // A strut moves several pixels a frame. Remember every pixel whose
    // history followed the aircraft, including the edges of its footprint.
    // Immediately replace it with the revealed sea when the plane leaves.
    let revealed = old.a<0.0 && !aircraft;
    let color = mix(clipped,fresh.rgb,select(1.0/frames,1.0,revealed));
    return vec4f(max(vec3f(0),expand(additive(color))),select(fresh.a,-fresh.a,aircraft));
}

fn sampleFilm(uv:vec2f) -> vec4f {return textureSampleLevel(film,linearClamp,uv,0);}
// Light scattered in the lens. Keep every pixel's contribution, so bright
// cloud and foam bloom a little and the sun blooms a lot.
@vertex fn vs20(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f { return screen(i); }
@fragment fn fs20(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let texel = 1.0/view.viewport.xy;
    let uv = pos.xy*texel*4.0;
    let a = sampleFilm(uv+texel).rgb;
    let b = sampleFilm(uv-texel).rgb;
    let c = sampleFilm(uv+vec2f(texel.x,-texel.y)).rgb;
    let d = sampleFilm(uv+vec2f(-texel.x,texel.y)).rgb;
    let w = 1.0/(1.0+vec4f(energy(a),energy(b),energy(c),energy(d))*.25);
    return vec4f((a*w.x+b*w.y+c*w.z+d*w.w)/(w.x+w.y+w.z+w.w),1);
}
fn shrink(source:texture_2d<f32>, uv:vec2f) -> vec4f {
    let t = 1.0/vec2f(textureDimensions(source));
    var sum = vec4f(0);
    var weight = 0.0;
    for (var y=-2; y<=2; y++) { for (var x=-2; x<=2; x++) {
        let w = exp(-.28*f32(x*x+y*y));
        sum += w*textureSampleLevel(source,linearClamp,uv+vec2f(f32(x),f32(y))*t*1.7,0);
        weight += w;
    } }
    return sum/weight;
}
@vertex fn vs35(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f { return screen(i); }
@fragment fn fs35(@builtin(position) pos:vec4f) -> @location(0) vec4f {return shrink(glare,pos.xy*16.0/view.viewport.xy);}
@vertex fn vs36(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f { return screen(i); }
@fragment fn fs36(@builtin(position) pos:vec4f) -> @location(0) vec4f {return shrink(glareWide,pos.xy*64.0/view.viewport.xy);}

// AgX (Troy Sobotka), minimal fit by Benjamin Wrensch. Bright colours lose
// saturation the way film does, where a per-channel curve turns them neon.
fn develop(rgb:vec3f) -> vec3f {
    let inset = mat3x3f(.842479062253094,.0423282422610123,.0423756549057051,
                        .0784335999999992,.878468636469772,.0784336,
                        .0792237451477643,.0791661274605434,.879142973793104);
    let outset = mat3x3f(1.19687900512017,-.0528968517574562,-.0529716355144438,
                         -.0980208811401368,1.15190312990417,-.0980434501171241,
                         -.0990297440797205,-.0989611768448433,1.15107367264116);
    let v = inset*max(rgb,vec3f(1.e-7));
    let x = saturate((log2(v)+12.47393)/16.499999);
    let x2 = x*x;
    let x4 = x2*x2;
    var c = 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
    c = pow(max(c,vec3f(0)),vec3f(1.30));
    let luma = energy(c);
    // Shadows lean towards teal and highlights towards cream, with a little
    // less colour in both than in the middle.
    let vivid = 1.12-.35*sq(sat(luma*1.15-.15))-.30*sq(1.0-sat(luma*3.0));
    let tone = mix(vec3f(.965,1.005,1.035),vec3f(1.012,1.0,.975),smoothstep(.05,.7,luma));
    return saturate(outset*(luma+vivid*(c-luma))*tone*1.04);
}

// The sign of inverse depth records the moving footprint in history.
fn blurRadius(depth:f32) -> f32 {
    return min(5.5,abs((1.0-view.data[8].z*abs(depth))*view.data[8].y)*filmSize().y/2160.0);
}
// Integrate an aperture around defocused points.
fn focus(uv:vec2f, texel:vec2f) -> vec3f {
    let center = sampleFilm(uv);
    let radius = blurRadius(center.w);
    if radius>.8 && view.viewport.w>.5 {
        var sum = vec4f(center.rgb,1.0);
        for (var j=0u;j<16u;j++) {
            let r = sqrt((f32(j)+.5)/16.0);
            let at = vec2f(cos(f32(j)*2.39996),sin(f32(j)*2.39996))*r;
            let tap = sampleFilm(uv+at*texel*radius);
            let opacity = smoothstep(-.84,.32,blurRadius(tap.w)-r*radius);
            sum += vec4f(tap.rgb,1)*mix(.15,1.0,opacity);
        }
        return sum.rgb/sum.w;
    }
    // Undo the slight softness of the temporal filter.
    let around = squash(sampleFilm(uv+vec2f(texel.x,0)).rgb)+squash(sampleFilm(uv-vec2f(texel.x,0)).rgb)+
                 squash(sampleFilm(uv+vec2f(0,texel.y)).rgb)+squash(sampleFilm(uv-vec2f(0,texel.y)).rgb);
    let c = squash(center.rgb);
    return expand(clamp(c+(c-around*.25)*.55*(1.0-radius),c*.6,c*1.5));
}

// The shutter stays open for a fiftieth of a second, as in film. Follow the
// camera's own movement in full. The aircraft is panned, so it blurs less.
fn exposed(at:vec2f, uv:vec2f, texel:vec2f) -> vec3f {
    let sharp = focus(uv,texel);
    if view.data[9].y<.5 || view.viewport.w<.5 || stationary(at) {return sharp;}
    let pixel = vec2i(at);
    let depth = textureLoad(depthBuffer,pixel,0);
    let open = min(2.5,.020/max(.004,view.data[10].y));
    let jitter = view.data[9].zw*vec2f(.5,-.5);
    var path = (uv-(traced(pixel,viewZ(depth),.12).xy+jitter))*open;
    let length2 = length(path*view.viewport.xy);
    if length2<1.2 {return sharp;}
    path *= min(1.0,.055*view.viewport.x/length2);
    let count = clamp(i32(length2*.5),4,14);
    let shift = fract(52.9829189*fract(dot(at+5.588238*(view.data[10].x%32.0),vec2f(.06711056,.00583715))))-.5;
    let z = viewZ(depth);
    var sum = vec4f(sharp,1)*.5;
    for (var i=0;i<count;i++) {
        let q = uv+path*((f32(i)+.5+shift)/f32(count)-.5);
        if any(abs(q-.5)>vec2f(.5)) {continue;}
        // Leave out things in front that are not moving with this pixel.
        let other = viewZ(textureLoad(depthBuffer,vec2i(q*view.viewport.xy),0));
        let w = smoothstep(.55,.8,other/z);
        sum += vec4f(sampleFilm(q).rgb,1)*w;
    }
    return sum.rgb/sum.w;
}

@vertex fn vs8(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs8(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let texel = 1.0/filmSize();
    let uv = pos.xy*texel;
    let sharp = exposed(pos.xy*(view.viewport.xy/filmSize()),uv,texel);
    let scatter = .42*textureSampleLevel(glare,linearClamp,uv,0).rgb+
                  .33*textureSampleLevel(glareWide,linearClamp,uv,0).rgb+
                  .25*textureSampleLevel(glareFar,linearClamp,uv,0).rgb;
    let r = (uv-.5)*vec2f(filmSize().x/filmSize().y,1);
    let falloff = 1.0/sq(1.0+.17*dot(r,r));
    // Film halation: the brightest light scatters back through the red layer.
    let halo = scatter*mix(vec3f(1),vec3f(1.18,1.0,.86),.6);
    let color = develop(mix(sharp,halo,.075)*falloff);
    // Sensor noise, strongest in the midtones and smaller than a code value
    // in the highlights. It also dithers the sky.
    let seed = pos.xy+vec2f(17.13,9.71)*(view.data[10].x%61.0);
    let grain = hash(seed)+hash(seed+71.7)-1.0;
    return vec4f(color+grain*(.0045+.011*energy(color)*(1.0-energy(color))),1.0);
}
