// A wide aperture. Halve the finished picture, note how far each point is out
// of focus, then gather every disc that covers a pixel.
@group(0) @binding(108) var halfLens: texture_2d<f32>; // Light, signed radius in half pixels
@group(0) @binding(109) var bokeh: texture_2d<f32>; // Light, how much of it to use

fn wideOpen() -> bool {return view.data[8].y>6. && view.data[5].y<.5;}
// Negative in front of the focus. In display pixels.
fn discRadius(nearness:f32) -> f32 {
    let r = (1.-view.data[8].z*abs(nearness))*view.data[8].y*filmSize().y/2160.;
    let most = filmSize().y/18.;
    return clamp(r,-most,most);
}
@vertex fn vs84(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs84(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let limit = vec2i(filmSize())-1;
    let p = vec2i(pos.xy)*2;
    var sum = vec4f(0.);
    var weight = 0.;
    for (var i=0;i<4;i++) {
        let s = textureLoad(film,clamp(p+vec2i(i&1,i>>1u),vec2i(0),limit),0);
        // Single hot pixels would flicker as whole discs.
        let w = 1./(1.+.12*energy(s.rgb));
        sum += vec4f(s.rgb,discRadius(s.a)*.5)*w;
        weight += w;
    }
    return sum/weight;
}
@vertex fn vs85(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs85(@builtin(position) pos:vec4f) -> @location(0) vec4f {
    let size = vec2f(textureDimensions(halfLens));
    let uv = pos.xy/size;
    let here = textureLoad(halfLens,vec2i(pos.xy),0);
    let most = size.y/18.;
    // Reach as far as the largest disc that could cover this pixel.
    var reach = abs(here.a);
    for (var i=0;i<16;i++) {
        let r = most*(f32(i)+1.)/16.;
        let a = f32(i)*2.39996;
        let near = -textureSampleLevel(halfLens,linearClamp,uv+vec2f(cos(a),sin(a))*r/size,0.).a;
        if near>r*.8 {reach = max(reach,near);}
    }
    if reach<.4 {return vec4f(here.rgb,0.);}
    let count = select(96,56,view.viewport.w<1.5);
    let gap = max(.75,.9*reach/sqrt(f32(count)));
    var sum = here.rgb;
    var total = 1.;
    var front = 0.;
    for (var i=0;i<count;i++) {
        let r = reach*sqrt((f32(i)+.5)/f32(count));
        let a = f32(i)*2.39996+.6;
        let tap = textureSampleLevel(halfLens,linearClamp,uv+vec2f(cos(a),sin(a))*r/size,0.);
        // What lies behind must not bleed over a sharp edge in front of it.
        var disc = abs(tap.a);
        if tap.a>here.a {disc = min(disc,2.*abs(here.a));}
        let m = smoothstep(r-gap,r+gap,disc);
        sum += mix(sum/total,tap.rgb,m);
        total += 1.;
        if tap.a<here.a-.5 && tap.a<0. {front += m;}
    }
    return vec4f(sum/total,sat(2.2*front/f32(count)));
}
// Blend by how far out of focus this pixel is, and by what blurs over it.
fn openLens(uv:vec2f, sharp:vec3f, nearness:f32) -> vec3f {
    let t = .75/vec2f(textureDimensions(bokeh));
    let wide = .25*(textureSampleLevel(bokeh,linearClamp,uv+t,0.)+textureSampleLevel(bokeh,linearClamp,uv-t,0.)+
        textureSampleLevel(bokeh,linearClamp,uv+vec2f(t.x,-t.y),0.)+textureSampleLevel(bokeh,linearClamp,uv+vec2f(-t.x,t.y),0.));
    return mix(sharp,wide.rgb,max(wide.a,smoothstep(.5,2.4,abs(discRadius(nearness)))));
}
