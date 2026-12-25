// One Blood engine per player. It survives replacement of the deck module.
let e, worlds, poses, stream, capacity, binary;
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
  worlds = alloc(size);
  poses = alloc(32 * 11 * 4);
  new Uint8Array(e.memory.buffer, worlds, size).fill(0);
  capacity = 0;
}
function alloc(size) {
  const ptr = e.blood_alloc(size, 16) >>> 0;
  if (!ptr) throw Error("Stage engine allocation failed");
  return ptr;
}
export function simulate(dt, words, out) {
  if (capacity < words.length || !capacity) {
    capacity = Math.max(8192, 2 ** Math.ceil(Math.log2(words.length || 1)));
    stream = alloc(capacity * 4);
  }
  new Float32Array(e.memory.buffer, stream, words.length).set(words);
  const count = e.stage_simulate(
    worlds,
    dt,
    stream,
    words.length,
    poses,
    Math.min(out.length, 352),
  );
  out.set(new Float32Array(e.memory.buffer, poses, count * 11));
  return count;
}
