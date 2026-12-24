// Run an exported deck and its real Avian engine without creating a GPU.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

export async function player(folder) {
  const base = pathToFileURL(resolve(folder) + "/");
  const { Deck, accepts } = await import(new URL("deck.js", base));
  const engine = await import(new URL("engine.js", base));
  const bytes = (name) => readFile(new URL(name, base));
  await engine.default({ module_or_path: await bytes("engine_bg.wasm") });
  const manifest = JSON.parse(await bytes("deck.json"));
  for (const [path, file] of Object.entries(manifest.assets)) {
    if (file.endsWith(".glb")) engine.model(path, await bytes(file));
  }
  const code = await WebAssembly.compile(await bytes(manifest.wasm));
  const make = async () =>
    new Deck(await WebAssembly.instantiate(code, {}), manifest);
  const input = { ptr: [0, 0, 0, 0, 0], events: new Map() };
  function advance(deck, hits, dt) {
    const result = deck.frame(dt, { ...input, hits }, (a) => [100, a[1]]);
    input.events.clear();
    for (const [op, a] of result.ops)
      if (op === 33) {
        engine.mesh(a);
        deck.meshes.add(a[0]);
      }
    deck.count = engine.simulate(dt, result.physics, deck.bodies);
    return result;
  }
  return { manifest, accepts, make, input, advance };
}

// Read scalar fields using the same C layout that guards hot reload.
// These decks' nested structs have 4-byte alignment and may end in bools.
export function field(deck, path) {
  let fields = deck.manifest.layout,
    offset = 0;
  for (const name of path.split(".")) {
    const [type, , end, nested] = fields.find(
      (field) => field[1] === name + ";",
    );
    if (nested) {
      offset += end - Math.ceil(nested.at(-1)[2] / 4) * 4;
      fields = nested;
      continue;
    }
    const bytes = deck.bytes();
    const view = new DataView(
      bytes.buffer,
      bytes.byteOffset + offset,
      bytes.byteLength - offset,
    );
    if (type === "bool") return !!view.getUint8(end - 1);
    if (type === "uint32_t") return view.getUint32(end - 4, true);
    assert.equal(type, "float");
    return view.getFloat32(end - 4, true);
  }
  throw Error("Expected scalar: " + path);
}
