// Shared ABI with sdk/input.blood and host/native/stage.h. Addresses are
// stable but every call into Blood can grow memory and invalidate JS views.
export const INPUT = 5392,
  WORDS = 6 << 20,
  TEXT = 1 << 20;
const decoder = new TextDecoder();
export function accepts(before, after) {
  return (
    after.length >= before.length &&
    JSON.stringify(before) === JSON.stringify(after.slice(0, before.length))
  );
}
export class Deck {
  // Physics commands (60 body, 61 simulation, 62 rail) pass through to
  // engine.simulate unchanged. BODY has a variable-length payload for
  // tethers and rail contacts. Each returned motion is still 11 floats.
  constructor(instance, manifest) {
    this.manifest = manifest;
    const e = (this.e = instance.exports);
    e.__wasm_call_ctors?.();
    function alloc(bytes) {
      const p = e.blood_alloc(bytes, 16) >>> 0;
      if (!p) throw Error("Deck allocation failed");
      return p;
    }
    this.size = Number(e.deck_size());
    this.state = alloc(this.size);
    // Outside Wasm so a memory growth during layout can't detach the backup.
    this.saved = new Uint8Array(this.size);
    this.input = alloc(INPUT);
    this.w = alloc(WORDS * 4);
    this.b = alloc(TEXT);
    this.out = alloc(8);
    this.time = 0;
    this.measures = new Map();
    this.meshes = new Set();
    this.bodies = new Float32Array(32 * 11);
    this.count = 0;
    e.deck_init(this.state);
  }
  bytes() {
    return new Uint8Array(this.e.memory.buffer, this.state, this.size);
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
  frame(dt, input, measure, canvasOnly = false) {
    const { e, input: i } = this;
    const saved = this.saved;
    saved.set(this.bytes());
    try {
      let result;
      for (let pass = 0; pass < 4; pass++) {
        if (pass) this.bytes().set(saved);
        const u = new Uint32Array(e.memory.buffer, i, INPUT / 4),
          f = new Float32Array(e.memory.buffer, i, INPUT / 4);
        u.fill(0);
        f.set([
          this.time + dt,
          dt,
          1920,
          1080,
          input.ptr[0],
          input.ptr[1],
          input.wheel,
          1,
        ]);
        u[8] = input.ptr[2];
        u[9] = input.ptr[3];
        u[10] = input.ptr[4];
        u.set(
          [input.keys, input.hits, input.held, input.letters, input.go || 0],
          11,
        );
        u[16] = input.preview ? 1 : 0;
        for (const [id, val] of input.events) {
          if (u[17] >= 24) break;
          const j = 20 + u[17]++ * 3;
          u[j] = id;
          f[j + 1] = val;
          u[j + 2] = 1;
        }
        for (const id of this.meshes) {
          if (u[18] === 256) break;
          u[92 + u[18]++] = id;
        }
        for (const [id, wh] of this.measures) {
          const j = 348 + u[19]++ * 3;
          u[j] = id;
          f.set(wh, j + 1);
        }
        u[994] = input.preview ? 0 : 1;
        u[995] = this.count;
        if (this.count) f.set(this.bodies.subarray(0, this.count * 11), 996);
        new Uint32Array(e.memory.buffer, this.out, 2).fill(0);
        e.deck_frame(this.state, i, this.w, WORDS, this.b, TEXT, this.out);
        const [nw, nb] = new Uint32Array(e.memory.buffer, this.out, 2);
        if (!nw || nw > WORDS || nb > TEXT)
          throw Error("Empty or oversized frame");
        const words = new Float32Array(e.memory.buffer, this.w, nw),
          text = new Uint8Array(e.memory.buffer, this.b, nb);
        const str = (a, j) =>
          decoder.decode(text.subarray(a[j], a[j] + a[j + 1]));
        const ops = [];
        let retry = false,
          firstPhysics = nw,
          endPhysics = nw;
        result = {
          words, text, str, ops,
          index: 0, total: 1,
          hasScene: false, needsEngine: false,
        };
        for (let j = 0; j < nw;) {
          const op = words[j],
            n = words[j + 1];
          if (!Number.isInteger(n) || n < 0 || j + 2 + n > nw)
            throw Error("Malformed drawing command");
          const start = j;
          j += 2 + n;
          if (op === 30) result.hasScene = true;
          if (op === 60 || (op >= 30 && op < 39)) result.needsEngine = true;
          const physics = op >= 60 && op <= 62;
          if (physics) {
            firstPhysics = Math.min(start, firstPhysics);
            endPhysics = j;
          }
          // Stage reads the raw stream. During playback avoid creating a
          // typed array and tuple for every model, mesh instance and light.
          // Validation and inspection still receive every command.
          if (
            canvasOnly &&
            (op === 31 || op === 32 || (op >= 36 && op <= 39) || physics)
          ) continue;
          const a = words.subarray(start + 2, j);
          if (op === 1) {
            result.index = a[0];
            result.total = a[1];
            result.key = str(a, 9);
            result.id = a[2];
            result.title = str(a, 3);
          }
          if (op === 2 && !this.measures.has(a[0])) {
            if (this.measures.size === 128) this.measures.clear();
            this.measures.set(a[0], measure(a, str));
            retry = true;
          }
          ops.push([op, a]);
        }
        // Bound the second Wasm transfer to the simulation commands, even
        // when graphics are interleaved between independent worlds.
        result.physics = words.subarray(firstPhysics, endPhysics);
        if (!retry) break;
      }
      this.time += dt;
      return result;
    } catch (error) {
      this.bytes().set(saved);
      throw error;
    }
  }
}
