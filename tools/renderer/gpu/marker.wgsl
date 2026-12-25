// Triangle behind the map. Its left tip stays visible between the two panels.
@vertex fn vs4(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
    let p = array<vec2f,3>(vec2f(-.3,-.45),vec2f(2.4,0.),vec2f(-.3,.45));
    return project(vec3f(p[i],-1.));
}
@fragment fn fs4() -> Surface {
    return stationarySurface(vec4f(view.data[11].rgb,1.));
}
