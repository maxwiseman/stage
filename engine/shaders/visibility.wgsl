// One bit of visibility per patch. Test the entire box, not just its
// corners, so a close camera or a large patch cannot open a hole.
@group(0) @binding(77) var patchesInView: texture_2d<f32>;

fn hiddenPatch(id:u32, water:bool) -> bool {
    let cols = textureDimensions(patchesInView).x;
    let at = vec2u(id%cols,id/cols+select(0u,cols,water));
    return textureLoad(patchesInView,at,0).r<.5;
}
fn insidePlane(center:vec3f, halfSize:vec3f, axis:vec3f) -> bool {
    return dot(center,axis)+dot(halfSize,abs(axis))>=-.01;
}
fn intersects(low:vec3f, high:vec3f) -> bool {
    let frame = basis();
    let aspect = scale();
    let shift = vec2f(view.data[1].w,0)+view.data[9].zw;
    let center = (low+high)*.5-eye();
    let radius = (high-low)*.5;
    let right = frame[0]/aspect.x+frame[2]*shift.x;
    let up = frame[1]/aspect.y+frame[2]*shift.y;
    return insidePlane(center,radius,frame[2]+right) && insidePlane(center,radius,frame[2]-right)
        && insidePlane(center,radius,frame[2]+up) && insidePlane(center,radius,frame[2]-up);
}

@compute @workgroup_size(8,8) fn cs45(@builtin(global_invocation_id) i:vec3u) {
    let size = textureDimensions(destination);
    if any(i.xy>=size) {return;}
    let n = size.x;
    var visible = false;
    if i.y<n {
        let a = groundXZ(vec2f(i.xy)/f32(n)*2.0-1.0);
        let b = groundXZ(vec2f(i.xy+1u)/f32(n)*2.0-1.0);
        // Bound the shoreline by +/-2 m around the bend, and the
        // banks, footprints and tide litter by their full height range.
        let minX = a.x-2.0;
        let maxX = b.x+2.0-min(bend(a.y),bend(b.y));
        visible = intersects(vec3f(a.x,-.065*maxX-.65,a.y),vec3f(b.x,-.065*minX+3.3,b.y));
    } else {
        let cell = i.xy-vec2u(0,n);
        let a = seaXZ(vec2f(cell)/vec2f(f32(n),f32(2u*n)));
        let b = seaXZ(vec2f(cell+1u)/vec2f(f32(n),f32(2u*n)));
        // The sea bends inland toward both ends. The sum of every swell
        // and chop amplitude is under seven metres, even in phase.
        visible = intersects(vec3f(a.x+min(bend(a.y),bend(b.y)),-8,a.y),vec3f(b.x,8,b.y));
    }
    textureStore(destination,i.xy,vec4f(select(0.0,1.0,visible)));
}
