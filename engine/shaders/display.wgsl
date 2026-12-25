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
// temporal pass average it. Only a short physical distance counts, so a
// distant surface leaves no false contact shadow.
fn contact(pixel:vec2i, z:f32) -> f32 {
    if z>90.0 {return 1.0;}
    let size = scale();
    let p = viewPos(pixel,size);
    let n = normalize(cross(oblique(p,pixel,vec2i(1,0),size),oblique(p,pixel,vec2i(0,1),size))+vec3f(0,0,-1.e-11));
    // Asking for more than a metre also asks for the broad shade under and between large things.
    let wide = view.data[3].x>1.;
    let meters = select(min(view.data[3].x,.30+.034*z),view.data[3].x,wide);
    let radius = clamp(.5*meters*view.viewport.y/(size.y*z),3.0,select(64.,.16*view.viewport.y,wide));
    let seed = fract(52.9829189*fract(dot(vec2f(pixel)+5.588238*(view.data[10].x%32.0),vec2f(.06711056,.00583715))));
    var blocked = 0.0;
    let count = select(select(12u,8u,view.viewport.w<1.5),5u,view.viewport.w<.5)+select(0u,4u,wide);
    for (var i=0u; i<count; i++) {
        let angle = (f32(i)+seed)*2.39996;
        let part = (f32(i)+fract(seed*7.31+.5))/f32(count);
        let r = select(sqrt(part),part,wide);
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

// What a level mirror shows. Follow the reflected ray through the depth picture;
// where it leaves the frame, fall back on the captured sky.
fn mirrored(pixel:vec2i, z:f32, rough:f32) -> vec3f {
    let d = normalize(basis()*viewRay(pixel,scale()));
    let start = eye()+basis()*(viewRay(pixel,scale())*z);
    let noise = fract(52.9829189*fract(dot(vec2f(pixel)+5.588238*(view.data[10].x%32.0),vec2f(.06711056,.00583715))));
    // Still water has a slight swell. Rough ice scatters the ray at random.
    let at = start.xz*2.6;
    let swell = vec2f(cloudNoise(at),cloudNoise(at+37.))-.5;
    let spread = vec2f(cos(noise*TAU),sin(noise*TAU))*sqrt(fract(noise*7.31))*rough*rough;
    var r = reflect(d,normalize(vec3f(swell.x*.022+spread.x,1.,swell.y*.022+spread.y)));
    r = normalize(vec3f(r.x,max(r.y,.004),r.z));
    let far = view.data[8].x;
    let size = view.viewport.xy;
    var before = 0.;
    var seen = vec2i(-1);
    for (var i=0;i<30;i++) {
        let s = z*.02*(pow(1.24,f32(i)+noise)-.95);
        let q = project(start+r*s);
        let uv = q.xy/q.w*vec2f(.5,-.5)+.5;
        if q.w<.05 || any(abs(uv-.5)>vec2f(.5)) {break;}
        let there = viewZ(textureLoad(depthBuffer,vec2i(uv*size),0));
        seen = vec2i(uv*size);
        if q.w>there+.002*z {
            if q.w-there<.25+.30*s {
                var a = before;
                var b = s;
                for (var k=0;k<5;k++) {
                    let mid = .5*(a+b);
                    let w = project(start+r*mid);
                    let px = vec2i((w.xy/w.w*vec2f(.5,-.5)+.5)*size);
                    if w.w>viewZ(textureLoad(depthBuffer,px,0)) {b = mid; seen = px;} else {a = mid;}
                }
                return textureLoad(opaque,seen,0).rgb;
            }
        }
        before = s;
    }
    let open = mirroredLight(start,r,rough)*scene.ground.w;
    if seen.x<0 {return open;}
    // The last place it was seen stands in for what is just outside the frame.
    let last = textureLoad(opaque,seen,0).rgb;
    return select(mix(last,open,.25),last,textureLoad(depthBuffer,seen,0)>=1.);
}

// Opaque geometry and optional premultiplied effects share depth. Lit
// shaders can encode 1 + their direct share in alpha on opaque backgrounds.
@fragment fn fs17(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let pixel = vec2i(pos.xy);
    let depth = textureLoad(depthBuffer,pixel,0);
    let z = viewZ(depth);
    var base = textureLoad(opaque,pixel,0);
    let level = textureLoad(displacement,pixel,0).w-2.;
    if level>=0. && depth<1. {base = vec4f(base.rgb+mirrored(pixel,z,floor(level)/8.)*fract(level),base.a);}
    var layer = vec4f(0);
    if view.data[6].x>.5 {layer = textureLoad(translucentLayer,pixel,0);}
    var shaded = 1.;
    if depth<1. && layer.a<1. && base.a<2.5 {
        let direct = select(.45,base.a-1.,base.a>1.);
        if view.data[3].y>0. && view.data[3].x>0. {
            shaded -= (1.-contact(pixel,z))*(1.-direct*.86)*view.data[3].y;
        }
        if view.data[3].z>.5 {shaded -= direct*(1.-grounded(pixel,z));}
    }
    var light = layer.rgb+base.rgb*max(shaded,.03)*(1.-layer.a);
    if view.data[2].z>0. {
        let ray = basis()*(viewRay(pixel,scale())*z);
        let d = select(ray,normalize(ray)*700.,depth>=1.);
        let range = max(.001,length(d));
        let phase = .0383/pow(max(.01,1.5184-1.44*dot(d/range,sun())),1.5);
        let rise = select(d.y,.01,abs(d.y)<.01)/10.;
        let haze = exp(-max(eye().y,0.)/10.)*(1.-exp(-rise))/rise;
        var radiance = vec3f(1.);
        if view.data[6].y>=0. {radiance = sunE();}
        let scattered = radiance*phase*(1.-exp(-view.data[3].w*haze*range))*view.data[2].z;
        let air = textureSampleLevel(shafts,linearClamp,pos.xy/view.viewport.xy,0);
        var lit = air.r;
        if air.a>1.5 {
            // Pool neighbouring rays without carrying any light between
            // frames. Reject different path lengths at foreground edges.
            let path = min(range,MIST);
            var total = 1.;
            for (var i=0u;i<4u;i++) {
                let offset = (vec2f(f32(i&1u),f32(i>>1u))-.5)*1.6;
                let tap = textureSampleLevel(shafts,linearClamp,(pos.xy+offset*4.)/view.viewport.xy,0.);
                let weight = 1.-smoothstep(.05,.25,abs(tap.g-path)/max(path,1.));
                lit += tap.r*weight;
                total += weight;
            }
            lit /= total;
            // Measured shafts. Broad scattering keeps them visible from the side.
            let share = 1.-exp(-view.data[3].w*haze*path);
            light += radiance*mix(phase,.0796,.3)*share*view.data[2].z*lit*(1.-layer.a);
        } else {
            let far = max(select(smoothstep(150.,900.,range),1.,depth>=1.),layer.a);
            light = max(light*.7,light+mix(.55,1.3,far)*scattered*(lit-far));
        }
    }
    return vec4f(min(light,vec3f(48)),select(1./z,base.a,view.data[5].y>.5));
}

// Temporal resolve. Find where this surface was in the last frame, keep what
// still agrees with its neighbourhood, and add one new sample per pixel.
@vertex fn vs34(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f { return screen(i); }
fn squash(c:vec3f) -> vec3f {return c/(1.0+energy(c));}
fn expand(c:vec3f) -> vec3f {return c/max(.004,1.0-energy(c));}
fn opponent(c:vec3f) -> vec3f {return vec3f(.25*c.r+.5*c.g+.25*c.b,.5*(c.r-c.b),-.25*c.r+.5*c.g-.25*c.b);}
fn additive(c:vec3f) -> vec3f {return vec3f(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}

// Reconstruct the current point, then project the previous position of
// this surface through the last unjittered camera.
fn traced(pixel:vec2i, z:f32) -> vec3f {
    let at = basis()*(viewRay(pixel,scale())*z)+eye();
    let point = at+textureLoad(displacement,pixel,0).xyz;
    let delta = view.last[2].xyz-view.last[1].xyz;
    let f = normalize(select(vec3f(0,0,-1),delta,dot(delta,delta)>1.e-9));
    let r = normalize(cross(f,view.last[8].xyz)+vec3f(1.e-9,0,0));
    let v = (point-view.last[1].xyz)*mat3x3f(r,cross(r,f),f);
    let size = vec2f(filmSize().x/filmSize().y,1)*tan(view.last[1].w*PI/360.0);
    let xy = v.xy/(size*max(v.z,.001))+vec2f(view.last[2].w,0);
    return vec3f(xy*vec2f(.5,-.5)+.5,1./max(v.z,.001));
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
    var nearest = 0.0;
    var farthest = 65504.0;
    var front = pixel;
    let clear = view.data[5].y>.5;
    for (var y=-1; y<=1; y++) { for (var x=-1; x<=1; x++) {
        let q = clamp(pixel+vec2i(x,y),vec2i(0),limit);
        let s = textureLoad(lens,q,0);
        let c = opponent(squash(s.rgb));
        mean += c;
        square += c*c;
        let w = wx[x+1]*wy[y+1];
        sum += vec4f(c,s.a)*w;
        weight += w;
        // The color taps already contain depth. No second 3x3 depth gather.
        farthest = min(farthest,s.a);
        if !clear && s.a>nearest {nearest = s.a; front = q;}
    } }
    var fresh = sum/weight;
    let area = 9.;
    mean /= area;
    let spread = sqrt(max(vec3f(0),square/area-mean*mean));
    if clear {nearest = 1./viewZ(textureLoad(depthBuffer,pixel,0));}
    let previous = traced(front,1./max(.000001,nearest));
    let uv = previous.xy+(at-vec2f(front)-.5+offset)/grid;
    let motion = length(uv*filmSize()-pos.xy);
    // With the shutter closed, use spatial reconstruction alone in motion.
    // Fade out history over the first half pixel to keep still edges stable.
    let moving = select(smoothstep(.05,.5,motion),0.,view.data[2].y>0.);
    // Give high-contrast edges a little more coverage from the same nine
    // taps when they lose temporal antialiasing. Keep depth untouched.
    if !clear {
        let edge = smoothstep(.035,.14,spread.x);
        fresh = vec4f(mix(fresh.rgb,mean,.22*edge*moving),fresh.a);
    }
    if moving>=1. || any(abs(uv-.5)>vec2f(.5)) {
        // Store the depth of the surface that supplied motion. Averaging
        // across a silhouette can make the last sliver of a wheel read as road.
        return vec4f(max(vec3f(0),expand(additive(fresh.rgb))),select(nearest,fresh.a,clear));
    }
    var old = textureLoad(before,vec2i(pos.xy),0);
    if motion>.015 {old = max(vec4f(0),sharpHistory(uv));}
    // A moving object can uncover a stationary pixel. Compare inverse depths
    // even at zero velocity. Allow the local depth range for sloping surfaces
    // and jittered edges, plus a small margin for half-float storage.
    if !clear {
        let tolerance = .003*previous.z+.000001;
        let back = previous.z*farthest/max(nearest,.000001);
        if old.a>previous.z+tolerance || old.a<back-tolerance {
            return vec4f(max(vec3f(0),expand(additive(fresh.rgb))),fresh.a);
        }
    }
    let kept = opponent(squash(old.rgb));
    // Hold a still picture tightly. Trust history less as the scene moves.
    let still = 1.0-smoothstep(.0,1.5,motion+60.0*abs(view.viewport.z-view.last[0].z));
    let room = spread*mix(1.15,2.6,still)+.0015;
    let clipped = clamp(kept,mean-room,mean+room);
    let frames = min(view.data[10].x+1.0,mix(13.0,48.0,still));
    // Moving shadows change the light without changing depth. Reject stale
    // light instead of dragging the clipped colour along behind the shadow.
    let changed = smoothstep(.002,.025,length(kept-clipped));
    let weightNow = mix(1./frames,1.,max(moving,changed));
    let color = mix(clipped,fresh.rgb,weightNow);
    let alpha = select(fresh.a,mix(clamp(old.a,fresh.a-.3,fresh.a+.3),fresh.a,weightNow),clear);
    return vec4f(max(vec3f(0),expand(additive(color))),alpha);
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

// A transparent view stores coverage in the fourth channel.
fn blurRadius(depth:f32) -> f32 {
    return min(5.5,abs((1.0-view.data[8].z*abs(depth))*view.data[8].y)*filmSize().y/2160.0);
}
// Integrate an aperture around defocused points.
fn focus(uv:vec2f, texel:vec2f) -> vec3f {
    let center = sampleFilm(uv);
    if view.data[8].y<=0. {return center.rgb;}
    var z = center.w;
    if view.data[5].y>.5 {z = 1./viewZ(textureLoad(depthBuffer,vec2i(uv*view.viewport.xy),0));}
    let radius = select(blurRadius(z),0.,wideOpen());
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
    let sharp = expand(clamp(c+(c-around*.25)*.55*(1.0-radius),c*.6,c*1.5));
    if wideOpen() {return openLens(uv,sharp,z);}
    return sharp;
}

// Velocity is converted into an exposure using the measured frame interval.
fn exposed(at:vec2f, uv:vec2f, texel:vec2f) -> vec3f {
    let sharp = focus(uv,texel);
    if view.data[9].y<.5 || view.data[2].y<=0. {return sharp;}
    let pixel = vec2i(at);
    let depth = textureLoad(depthBuffer,pixel,0);
    let open = min(2.5,view.data[2].y/max(.004,view.data[10].y));
    let jitter = view.data[9].zw*vec2f(.5,-.5);
    var path = ((vec2f(pixel)+.5)/view.viewport.xy-(traced(pixel,viewZ(depth)).xy+jitter))*open;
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

fn finishColor(pos:vec4f, scatter:vec3f) -> vec4f {
    let texel = 1./filmSize();
    let uv = pos.xy*texel;
    var alpha = 1.;
    if view.data[5].y>.5 {alpha = sat(sampleFilm(uv).a);}
    let sharp = exposed(uv*view.viewport.xy,uv,texel)/max(.001,alpha);
    let r = (uv-.5)*vec2f(filmSize().x/filmSize().y,1);
    let falloff = 1./sq(1.+view.data[5].x*dot(r,r));
    let halo = scatter*mix(vec3f(1),vec3f(1.18,1.,.86),.6*view.data[2].x);
    var color:vec3f;
    if view.data[2].x>.5 {
        color = develop(mix(sharp,halo,view.data[4].w)*falloff);
    } else {
        let rgb = (sharp+halo*view.data[4].w)*falloff;
        let mapped = min(rgb,vec3f(.8))+.2*(1.-exp(-max(rgb-.8,vec3f(0.))*5.));
        color = select(1.055*pow(max(mapped,vec3f(0)),vec3f(1./2.4))-.055,12.92*mapped,mapped<vec3f(.0031308));
    }
    if view.data[2].w>0. {
        let seed = pos.xy+vec2f(17.13,9.71)*(view.data[10].x%61.);
        let grain = hash(seed)+hash(seed+71.7)-1.;
        color += view.data[2].w*grain*(.0045+.011*energy(color)*(1.-energy(color)));
    }
    return vec4f(color*alpha,alpha);
}
@vertex fn vs55(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs55(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    return finishColor(pos,vec3f(0));
}
@vertex fn vs8(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs8(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let uv = pos.xy/filmSize();
    let scatter = .42*textureSampleLevel(glare,linearClamp,uv,0).rgb+
                  .33*textureSampleLevel(glareWide,linearClamp,uv,0).rgb+
                  .25*textureSampleLevel(glareFar,linearClamp,uv,0).rgb;
    return finishColor(pos,scatter);
}
