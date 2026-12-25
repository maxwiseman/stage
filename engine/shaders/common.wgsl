// `last` is the same block from the previous frame of this view.
struct View { viewport: vec4f, data: array<vec4f,15>, last: array<vec4f,16> }
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var linearClamp: sampler;
@group(0) @binding(2) var destination: texture_storage_2d<rgba16float, write>;

// Final history and display size. The viewport is the shading grid.
fn filmSize() -> vec2f {return view.data[10].zw;}

fn screen(i: u32) -> vec4f {
    let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
    return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}
