// Run an exported deck and its real Stage engine without creating a GPU.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

// Match stage.wire.id so tests use stable slide, control and body keys.
export function id(key) {
  let h = 1469598103934665603n;
  for (const b of new TextEncoder().encode(key))
    h = BigInt.asUintN(48, (h ^ BigInt(b)) * 16777n);
  return Number(BigInt.asUintN(24, (h >> 20n) ^ h)) || 1;
}

// Copy matched instance transforms before the deck reuses its frame buffer.
export function meshes(result, key) {
  const mesh = id(key);
  return result.ops
    .filter(([op, a]) => op === 31 && a[0] === mesh)
    .map(([, a]) => a.slice());
}

export async function player(folder) {
  const base = pathToFileURL(resolve(folder) + "/");
  const { Deck, accepts } = await import(new URL("deck.js", base));
  const engine = await import(new URL("engine.js", base));
  const bytes = (name) => readFile(new URL(name, base));
  await engine.default({ module_or_path: await bytes("engine.wasm") });
  const manifest = JSON.parse(await bytes("deck.json"));
  const code = await WebAssembly.compile(await bytes(manifest.wasm));
  const make = async () =>
    new Deck(await WebAssembly.instantiate(code, {}), manifest);
  const input = { ptr: [0, 0, 0, 0, 0], events: new Map() };
  function advance(deck, hits, dt) {
    const result = deck.frame(dt, { ...input, hits }, (a) => [100, a[1]]);
    engine.canvasPlan(result.words);
    input.events.clear();
    for (const [op, a] of result.ops)
      if (op === 33) {
        deck.meshes.add(a[0]);
      }
    if (result.simulate) deck.count = engine.simulate(dt, result.physics, deck.bodies);
    return result;
  }
  return { manifest, accepts, make, input, advance, base, bytes };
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
