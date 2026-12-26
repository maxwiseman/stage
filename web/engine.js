// One Blood engine per player. It survives replacement of the deck module.
let e, worlds, poses, stream, binary;
export function engineBytes() {
  return (binary ??= fetch(new URL("engine.wasm", import.meta.url))
    .then((r) => {
      if (!r.ok) throw Error("Stage engine returned " + r.status);
      return r.arrayBuffer();
    })
    .catch((error) => {
      binary = null;
      throw error;
    }));
}
export default async function init({ module_or_path } = {}) {
  const bytes = module_or_path ?? (await engineBytes());
  const { instance } = await WebAssembly.instantiate(bytes, {});
  e = instance.exports;
  e.__wasm_call_ctors?.();
  const size = e.stage_worlds_size();
  worlds = alloc(e, size);
  poses = alloc(e, 32 * 11 * 4);
  new Uint8Array(e.memory.buffer, worlds, size).fill(0);
  stream = null;
}
function alloc(engine, size) {
  const ptr = engine.blood_alloc(size, 16) >>> 0;
  if (!ptr) throw Error("Stage engine allocation failed");
  return ptr;
}
// Physics and rendering use separate Wasm instances. Each owns its scratch
// buffers, which callers refill on growth. A pose record starts with a count.
export function reserve(engine, old, bytes) {
  if (old && old.capacity >= bytes) return old;
  const capacity = Math.max(1024, 2 ** Math.ceil(Math.log2(bytes || 1)));
  const ptr = alloc(engine, capacity);
  if (old) engine.blood_free(old.ptr, old.capacity);
  new Uint32Array(engine.memory.buffer, ptr, 1)[0] = 0;
  return { capacity, ptr };
}
export function simulate(dt, words, out) {
  stream = reserve(e, stream, Math.max(8192, words.length) * 4);
  new Float32Array(e.memory.buffer, stream.ptr, words.length).set(words);
  const count = e.stage_simulate(
    worlds,
    dt,
    stream.ptr,
    words.length,
    poses,
    Math.min(out.length, 352),
  );
  out.set(new Float32Array(e.memory.buffer, poses, count * 11));
  return count;
}
