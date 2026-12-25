import init, * as engine from "./engine.js";
import { Deck } from "./deck.js";
import { renderer, measure } from "./art.js";
import { mount, show as showControls, where } from "./controls.js";
const input = {
  keys: 0,
  hits: 0,
  letters: 0,
  held: 0,
  ptr: [0, 0, 0, 0, 0],
  wheel: 0,
  events: new Map(),
};
const canvas = document.querySelector("#art"),
  main = document.querySelector("main"),
  ui = document.querySelector("#ui"),
  notice = document.querySelector("output");
const art = renderer(showControls);
mount(ui, document.querySelector("#glass"), input.events, (by) => {
  input.hits |= by < 0 ? 1 : 2;
});
new ResizeObserver(() =>
  main.style.setProperty("--unit", main.clientWidth / 1920),
).observe(main);
let current,
  last = performance.now(),
  nextScene = 0,
  lastPlace = "",
  timer,
  running = false;
const keys = {
  ArrowLeft: 1,
  ArrowRight: 2,
  ArrowUp: 4,
  ArrowDown: 8,
  " ": 16,
  Enter: 32,
  Escape: 64,
  PageUp: 128,
  PageDown: 256,
  Tab: 512,
  Backspace: 1024,
  Delete: 1024,
};
const bits = (e) => [
  keys[e.key] ?? (/^[0-9]$/.test(e.key) ? 2048 << Number(e.key) : 0),
  /^[a-z]$/i.test(e.key) ? 1 << (e.key.toLowerCase().charCodeAt(0) - 97) : 0,
];
window.onkeydown = (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const [k, l] = bits(e);
  // Someone who has tabbed to a control works it from the keyboard. A click never leaves one holding the keys.
  if (ui.contains(e.target) && !(k & (keys.PageUp | keys.PageDown))) return;
  if (k && k !== 512 && k !== 64) e.preventDefault();
  input.keys |= k;
  input.held |= l;
  if (!e.repeat) {
    input.hits |= k;
    input.letters |= l;
  }
};
window.onkeyup = (e) => {
  const [k, l] = bits(e);
  input.keys &= ~k;
  input.held &= ~l;
};
window.onblur = () => {
  input.keys = input.held = input.ptr[2] = 0;
};
function point(e) {
  const r = canvas.getBoundingClientRect();
  input.ptr[0] = ((e.clientX - r.left) * 1920) / r.width;
  input.ptr[1] = ((e.clientY - r.top) * 1080) / r.height;
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  point(e);
  input.ptr[2] = input.ptr[3] = 1;
};
canvas.onpointermove = point;
canvas.onpointerup = canvas.onpointercancel = (e) => {
  point(e);
  input.ptr[2] = 0;
  input.ptr[4] = 1;
};
canvas.onwheel = (e) => (input.wheel += e.deltaY);

function report(error) {
  console.error(error);
  notice.textContent = String(error).slice(0, 400);
}
// Canvas-only talks should never have to download the 3D engine.
let initializing,
  ready = false;
function ensureEngine() {
  return (initializing ??= init()
    .then(() => {
      ready = true;
    })
    .catch((error) => {
      initializing = null;
      throw error;
    }));
}
function show(active, result, dt, resetPhysics = false) {
  const { deck, images } = active,
    { index, total, title } = result;
  art.draw(deck, result, images, active.gpu);
  if (resetPhysics && ready)
    engine.simulate(0, new Float32Array(), deck.bodies);
  // Empty frames retire even a recording that returned no samples.
  if (ready) {
    deck.count = engine.simulate(dt, result.physics, deck.bodies);
  }
  const spot = index + " / " + total;
  if (lastPlace !== spot) {
    lastPlace = spot;
    where(index, total, true);
    clearTimeout(timer);
    timer = setTimeout(() => where(index, total, false), 1800);
  }
  const pageTitle = (title || deck.manifest.name) + " · Stage";
  if (document.title !== pageTitle) document.title = pageTitle;
}
async function tick(now) {
  const active = current;
  // A fast display can ask for 120+ full scenes a second. Limit GPU
  // 3D scenes to 60, preserving elapsed time and pending input.
  // Other slides continue to follow the browser's refresh rate.
  if (active?.gpu?.index) {
    if (now + 1 < nextScene) {
      requestAnimationFrame(tick);
      return;
    }
    nextScene =
      Math.max(now - 1000 / 120, Math.min(now, nextScene || now)) + 1000 / 60;
  } else nextScene = 0;
  const dt = Math.min(0.05, Math.max(0, (now - last) * 0.001));
  last = now;
  try {
    const result = active.deck.frame(dt, input, measure, true);
    input.events.clear();
    input.hits = input.letters = input.wheel = input.ptr[3] = input.ptr[4] = 0;
    if (!ready && result.needsEngine) {
      notice.textContent = "Loading Stage…";
      await ensureEngine();
      notice.textContent = "";
    }
    if (result.hasScene && !active.gpu)
      active.gpu = await sceneDevice(active.deck.manifest, true);
    if (current === active) show(active, result, dt);
  } catch (error) {
    running = false;
    report(error);
    return;
  }
  requestAnimationFrame(tick);
}
async function download(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw Error(url + " returned " + r.status);
  return r;
}
async function sceneDevice(manifest, force = false) {
  const models = Object.values(manifest.assets).find((path) =>
    path.endsWith(".sgm"),
  );
  const packURL = manifest.pack;
  if (!models && !packURL && !force) return null;
  const key = JSON.stringify([models, packURL, manifest.shader]);
  if (current?.gpu && !current.gpu.lost && current.gpu.key === key)
    return current.gpu;
  if (!navigator.gpu)
    throw Error(
      "3D needs WebGPU on HTTPS or localhost in a hardware-accelerated browser.",
    );
  const surface = document.createElement("canvas");
  surface.id = "environment";
  const [{ StageGPU }, { Scene }, wasm, code, pack, assets] = await Promise.all(
    [
      import("./gpu.js"),
      import("./scene.js"),
      engine.engineBytes(),
      download(manifest.shader).then((r) => r.text()),
      packURL && download(packURL).then((r) => r.arrayBuffer()),
      models && download(models).then((r) => r.arrayBuffer()),
    ],
  );
  const gpu = await StageGPU.create(surface, wasm, code, report);
  try {
    gpu.key = key;
    if (pack) await gpu.load(pack);
    gpu.scene = new Scene(gpu);
    if (assets) await gpu.scene.load(assets);
    gpu.device.lost.then((info) => {
      gpu.lost = true;
      if (info.reason !== "destroyed" && current?.gpu === gpu)
        load(current.deck.manifest).catch(report);
    });
    return gpu;
  } catch (err) {
    gpu.destroy();
    throw err;
  }
}
async function load(manifest) {
  const images = Object.create(null),
    models = new Set();
  const previous = current?.deck.manifest.assets;
  const changed =
    !previous ||
    Object.keys(previous).length !== Object.keys(manifest.assets).length ||
    Object.entries(manifest.assets).some(
      ([path, url]) => previous[path] !== url,
    );
  const [{ instance, module }] = await Promise.all([
    download(manifest.wasm)
      .then((r) => r.arrayBuffer())
      .then((bytes) => WebAssembly.instantiate(bytes, {})),
    ...Object.entries(manifest.assets).map(async ([path, url]) => {
      if (url.endsWith(".sgm")) {
        models.add(path);
        return;
      }
      if (previous?.[path] === url) {
        images[path] = current.images[path];
        return;
      }
      const img = new Image();
      img.src = url;
      await img.decode();
      images[path] = img;
    }),
  ]);
  const gpu = await sceneDevice(
    manifest,
    !!current?.gpu && !current.deck.manifest.pack,
  );
  try {
    await adopt(manifest, instance, module, images, models, changed, gpu);
  } catch (error) {
    if (gpu && gpu !== current?.gpu) gpu.destroy();
    throw error;
  }
}
async function adopt(manifest, instance, module, images, models, changed, gpu) {
  if (current) {
    // An inserted slide can compile and still trap when first drawn. Walk
    // previews in a separate instance, without submitting physics or GPU work.
    // Yield between slides so the presentation continues during validation.
    const probe = new Deck(new WebAssembly.Instance(module, {}), manifest);
    const inspect = { ptr: [0, 0, 0, 0, 0], preview: true, events: new Map() };
    const seen = new Set();
    for (;;) {
      const trial = probe.frame(1 / 60, inspect, measure);
      if (!trial.id || seen.has(trial.id))
        throw Error("Missing or duplicate slide key: " + trial.key);
      seen.add(trial.id);
      art.validate(trial, images, models, gpu);
      if (trial.index + 1 >= trial.total) break;
      inspect.hits = keys.ArrowRight;
      await new Promise(requestAnimationFrame);
    }
  }
  if (models.size && !ready) await ensureEngine();
  // Adopt at the swap boundary. Downloads and compilation leave the live
  // instance running, so take the latest state after every async operation.
  const deck = new Deck(instance, manifest),
    candidate = { deck, images, models, gpu };
  const keep = current && deck.adopt(current.deck);
  if (gpu && gpu === current?.gpu) deck.meshes = new Set(current.deck.meshes);
  const preview = {
    ...input,
    ptr: [0, 0, 0, 0, 0],
    events: new Map(),
    hits: 0,
    letters: 0,
  };
  const saved = deck.bytes().slice();
  let first = deck.frame(0, preview, measure);
  if (!ready && first.needsEngine) {
    await ensureEngine();
    deck.bytes().set(saved);
    if (keep) deck.adopt(current.deck);
    first = deck.frame(0, preview, measure);
  }
  if (first.hasScene && !gpu)
    candidate.gpu = gpu = await sceneDevice(manifest, true);
  art.validate(first, images, models, gpu);
  try {
    if (changed || current?.gpu !== gpu) art.reset();
    show(candidate, first, 0, !keep);
  } catch (error) {
    art.reset();
    throw error;
  }
  if (current?.gpu && current.gpu !== gpu) current.gpu.destroy();
  current = candidate;
  notice.textContent = "";
  if (!running) {
    running = true;
    last = performance.now();
    requestAnimationFrame(tick);
  }
}
let revision;
async function follow() {
  let live = true;
  try {
    const m = await (await download("deck.json")).json();
    live = m.live;
    if (m.revision !== revision) {
      // Don't keep compiling a rejected module on every poll. A new save
      // publishes a fresh revision even if the last one failed validation.
      revision = m.revision;
      await load(m);
    }
  } catch (error) {
    if (!current) report(error);
    else console.warn("Stage kept the previous deck", error);
  } finally {
    if (live) setTimeout(follow, 600);
  }
}
follow();
