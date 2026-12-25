// GPU contract test. Only compiled by the standalone probe.
@group(0) @binding(4) var field: texture_2d<f32>;
@group(0) @binding(5) var image: texture_2d<f32>;

@compute @workgroup_size(8,8)
fn cs1(@builtin(global_invocation_id) p: vec3u) {
    textureStore(destination, p.xy, vec4f(vec2f(p.xy)/63.0,view.viewport.z,1));
}

struct Corner {
    @builtin(position) position: vec4f,
    @location(0) @interpolate(flat) layer: u32,
}
@vertex fn vs2(@builtin(vertex_index) i:u32, @builtin(instance_index) layer:u32) -> Corner {
    let xy = array<vec2f,3>(vec2f(-0.85,-0.8),vec2f(0.85,-0.8),vec2f(0,0.9));
    let dx = select(-0.18,0.18,layer == 1u);
    return Corner(vec4f(xy[i]*0.9+vec2f(dx,0),0.25+0.5*f32(layer),1),layer);
}
@fragment fn fs2(c:Corner) -> @location(0) vec4f {
    let v = textureSampleLevel(field,linearClamp,c.position.xy/view.viewport.xy,0);
    return select(v, v.bgra, c.layer == 1u);
}
@vertex fn vs3(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {return screen(i);}
@fragment fn fs3(@builtin(position) p:vec4f) -> @location(0) vec4f {
    return textureSampleLevel(image,linearClamp,p.xy/view.viewport.xy,0);
}
