// Stage's shade function uses a small common math subset. The same source
// feeds Metal on desktop and GLSL ES on the web. Reject unsupported syntax
// at shader compile time, keeping errors out of the live command loop.
export function fragment(source) {
  const body = source
    .replace(/\bstatic\s+/g, "")
    .replace(/\bfloat([234])\b/g, "vec$1")
    .replace(
      /,\s*constant Frame\s*&f,\s*texture2d<float> a,\s*texture2d<float> b/,
      "",
    )
    .replace(/\b([ab])\.sample\(smp,\s*/g, "texture($1,")
    .replace(/\batan2\b/g, "atan")
    .replace(/\bM_PI_F\b/g, "3.14159265")
    .replace(/\b(in|pass|active|filter|sample|input|output)\b/g, "stage_$1")
    .replace(/\b(\d+)\b(?!\.)/g, (n, _digits, i, s) => {
      // GLSL ES requires floats in mixed arithmetic. Keep integer loops and subscripts.
      if (
        /[.\[]/.test(s[i - 1]) ||
        s[i + n.length] === "]" ||
        s.slice(s.lastIndexOf("\n", i) + 1, i).includes("for (int")
      )
        return n;
      return n + ".0";
    });
  return `#version 300 es
precision highp float;
struct Frame {vec2 size; float scale; float time; float p[16];};
uniform Frame f;
uniform sampler2D a,b;
in vec2 st;
out vec4 result;
float saturate(float x){return clamp(x,0.,1.);}
${body}
void main(){result=shade(st,st*f.size);}`;
}

export class Effects {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.gl = this.canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
    });
    if (!this.gl) throw Error("This effect requires WebGL 2");
    this.programs = new Map();
    this.textures = [this.gl.createTexture(), this.gl.createTexture()];
    const gl = this.gl;
    // Layers reach a shader premultiplied, as in the native players.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (const texture of this.textures) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
  }
  compile(source) {
    const gl = this.gl,
      p = gl.createProgram();
    for (const [type, code] of [
      [
        gl.VERTEX_SHADER,
        `#version 300 es
    out vec2 st;
    void main(){
      vec2 pos=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      st=vec2(pos.x,1.-pos.y);
      gl_Position=vec4(pos*2.-1.,0.,1.);
    }`,
      ],
      [gl.FRAGMENT_SHADER, fragment(source)],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(p));
    const loc = (name) => gl.getUniformLocation(p, name);
    const program = {
      p,
      size: loc("f.size"),
      scale: loc("f.scale"),
      time: loc("f.time"),
      params: loc("f.p[0]"),
      layers: [loc("a"), loc("b")],
    };
    this.programs.set(source, program);
    return program;
  }
  draw(c, a, source, layers) {
    const gl = this.gl,
      program = this.programs.get(source) ?? this.compile(source);
    const w = a[6],
      h = a[7],
      scale = Math.min(1, 1280 / w),
      width = Math.ceil(w * scale),
      height = Math.ceil(h * scale);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.useProgram(program.p);
    gl.uniform2f(program.size, w, h);
    gl.uniform1f(program.scale, scale);
    gl.uniform1f(program.time, a[12]);
    gl.uniform1fv(program.params, a.subarray(13));
    for (let i = 0; i < 2; i++) {
      const layer = layers.get(a[10 + i]);
      if (!layer || program.layers[i] === null) continue;
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[i]);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        layer,
      );
      gl.uniform1i(program.layers[i], i);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    c.drawImage(this.canvas, -w / 2, -h / 2, w, h);
  }
}
