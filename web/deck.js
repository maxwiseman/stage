import {
  ABI, INPUT, OUTPUT, MAX_WORDS, MAX_TEXT, MAX_STATE, LAYOUT_PASSES,
  MAX_BODIES, MOTION_WORDS, MAX_CTL, CTL_WORDS, MAX_MEASURE, MEASURE_WORDS,
  MAX_MESH, OP, Input, Out, Ctl, Measure, MIN_WORDS,
} from "./wire.js";

const decoder = new TextDecoder();
export function accepts(before, after) {
  return (
    after.length >= before.length &&
    JSON.stringify(before) === JSON.stringify(after.slice(0, before.length))
  );
}

export class Deck {
  constructor(instance, manifest) {
    if (manifest.abi !== ABI) throw Error("Incompatible Stage deck. Re-export with this player.");
    this.manifest = manifest;
    const e = (this.e = instance.exports);
    e.__wasm_call_ctors?.();
    function alloc(bytes) {
      const p = e.blood_alloc(bytes, 16) >>> 0;
      if (!p) throw Error("Deck allocation failed");
      return p;
    }
    this.size = Number(e.deck_size());
    if (!Number.isSafeInteger(this.size) || this.size <= 0 || this.size > MAX_STATE)
      throw Error("Invalid deck state size");
    this.state = alloc(this.size);
    // Only a committed frame replaces the view's state. Each measurement
    // trial starts with the same bytes, even across a Wasm memory growth.
    this.committed = new Uint8Array(this.size);
    this.input = alloc(INPUT);
    this.w = alloc(MAX_WORDS * 4);
    this.b = alloc(MAX_TEXT);
    this.out = alloc(OUTPUT);
    this.time = 0;
    this.measures = new Map();
    this.meshes = new Set();
    this.bodies = new Float32Array(MAX_BODIES * MOTION_WORDS);
    this.count = 0;
    e.deck_init(this.state);
    this.committed.set(this.memory());
  }
  memory() {
    return new Uint8Array(this.e.memory.buffer, this.state, this.size);
  }
  bytes() {
    return this.committed;
  }
  adopt(old) {
    if (!accepts(old.manifest.layout, this.manifest.layout)) return false;
    const used = old.manifest.layout.at(-1)?.[2] ?? 0;
    this.bytes().set(old.bytes().subarray(0, used));
    this.time = old.time;
    this.bodies.set(old.bodies);
    this.count = old.count;
    return true;
  }
  writeInput(dt, input, attempt) {
    const { e, input: i } = this;
    const u = new Uint32Array(e.memory.buffer, i, INPUT / 4),
      f = new Float32Array(e.memory.buffer, i, INPUT / 4);
    u.fill(0);
    f[Input.t] = this.time + dt;
    f[Input.dt] = dt;
    f[Input.w] = 1920;
    f[Input.h] = 1080;
    f[Input.scale] = 1;
    f[Input.px] = input.ptr[0];
    f[Input.py] = input.ptr[1];
    f[Input.wheel] = input.wheel ?? 0;
    u[Input.down] = input.ptr[2];
    u[Input.pressed] = input.ptr[3];
    u[Input.released] = input.ptr[4];
    u[Input.keys] = input.keys;
    u[Input.hits] = input.hits;
    u[Input.letters] = input.held;
    u[Input.letter_hits] = input.letters;
    u[Input.go] = input.go;
    u[Input.mode] = input.preview ? 1 : 0;
    u[Input.attempt] = attempt;
    for (const [id, val] of input.events) {
      if (u[Input.n_ctl] >= MAX_CTL) break;
      const j = Input.ctl + u[Input.n_ctl]++ * CTL_WORDS;
      u[j + Ctl.id] = id;
      f[j + Ctl.value] = val;
      u[j + Ctl.event] = 1;
    }
    for (const id of this.meshes) {
      if (u[Input.n_mesh] === MAX_MESH) break;
      u[Input.mesh + u[Input.n_mesh]++] = id;
    }
    for (const [id, [w, h]] of this.measures) {
      const j = Input.measure + u[Input.n_measure]++ * MEASURE_WORDS;
      u[j + Measure.id] = id;
      f[j + Measure.w] = w;
      f[j + Measure.h] = h;
    }
    if (!input.preview) {
      u[Input.physics] = 1;
      u[Input.n_body] = this.count;
      f.set(this.bodies.subarray(0, this.count * MOTION_WORDS), Input.bodies);
    }
  }
  frame(dt, input, measure, canvasOnly = false) {
    const { e } = this;
    for (let pass = 0; pass < LAYOUT_PASSES; pass++) {
      this.memory().set(this.committed);
      this.writeInput(dt, input, pass);
      new Uint8Array(e.memory.buffer, this.out, OUTPUT).fill(0);
      e.deck_frame(this.state, this.input, this.w, MAX_WORDS, this.b, MAX_TEXT, this.out);
      const out = new Uint32Array(e.memory.buffer, this.out, OUTPUT / 4);
      const nw = out[Out.words], nb = out[Out.text];
      if (!nw || nw > MAX_WORDS || nb > MAX_TEXT ||
          out[Out.physics_start] > out[Out.physics_end] || out[Out.physics_end] > nw)
        throw Error("Invalid Stage frame");
      const words = new Float32Array(e.memory.buffer, this.w, nw),
        text = new Uint8Array(e.memory.buffer, this.b, nb);
      const str = (a, j) => decoder.decode(text.subarray(a[j], a[j] + a[j + 1]));
      const physics = words.subarray(out[Out.physics_start], out[Out.physics_end]);
      const ops = [];
      const result = {
        words, text, str, ops, physics, index: 0, total: 1,
        simulate: !!out[Out.simulate],
        hasScene: !!out[Out.scene],
      };
      for (let j = 0; j < nw;) {
        const op = words[j], n = words[j + 1];
        if (!(MIN_WORDS[op] >= 0) || !Number.isInteger(n) || n < MIN_WORDS[op] || j + 2 + n > nw)
          throw Error("Malformed drawing command");
        const start = j;
        j += 2 + n;
        // The scene planner and solver read these directly from the stream.
        if (canvasOnly && (op === OP.MESH || op === OP.LIGHT ||
            (op >= OP.SCENE_END && op <= OP.PROCEDURAL) ||
            (op >= OP.BODY && op <= OP.RAIL))) continue;
        const a = words.subarray(start + 2, j);
        if (op === OP.META) {
          result.index = a[0];
          result.total = a[1];
          result.key = str(a, 9);
          result.id = a[2];
          result.title = str(a, 3);
        }
        if (op === OP.MEASURE && !this.measures.has(a[0])) {
          if (this.measures.size === MAX_MEASURE) this.measures.clear();
          this.measures.set(a[0], measure(a, str));
        }
        ops.push([op, a]);
      }
      if (out[Out.retry]) continue;
      this.committed.set(this.memory());
      this.time += dt;
      return result;
    }
    throw Error("Stage layout did not settle");
  }
}
