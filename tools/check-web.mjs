// Run against the actual exported modules. No npm packages or browser globals.
import assert from "node:assert/strict";
import { player, field, meshes } from "./web-test.mjs";

const { manifest, accepts, make, input, advance, base, bytes } = await player(
  process.argv[2] ?? ".stage/web-inertia",
);
assert.equal(manifest.name, "inertia");
assert(
  accepts(manifest.layout, [
    ...manifest.layout,
    ["bool", "more;", 100000, null],
  ]),
);
assert(!accepts(manifest.layout, manifest.layout.slice(1)));
let deck = await make();
const val = (path) => field(deck, path);
const frame = (hits = 0, dt = 1 / 30) => advance(deck, hits, dt);
function control({ ops, str }, label) {
  const found = ops.find(([op, a]) => op === 50 && str(a, 9) === label);
  assert(found, "Missing control " + label);
  return found[1][0];
}
function checkHook() {
  let wraps = 0,
    left = false,
    right = false;
  let lastZ = val("hook.truck.z"),
    lastYaw = val("hook.duck.yaw");
  let previousDt = 1 / 30;
  for (let i = 0; i < 550; i++) {
    // Force a 50 ms frame across each road seam. Previously the reset
    // placed Duck inside the tailgate and ejected it backwards.
    const dt =
      lastZ > 47.4 ? 0.05 : wraps ? [1 / 30, 1 / 60, 1 / 120][i % 3] : 1 / 60;
    const result = frame(0, dt);
    assert.equal(deck.count, 6);
    const z = val("hook.truck.z"),
      yaw = val("hook.truck.yaw");
    const dx = val("hook.duck.x") - val("hook.truck.x");
    const dz = val("hook.duck.z") - z;
    const across = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    assert(
      Math.abs(across) < 0.62 && along > -1.82 && along < -0.48,
      "Truck and Duck are out of sync",
    );
    assert(Math.abs(val("hook.duck.y") - 0.98) < 0.01);
    left ||= across > 0.55;
    right ||= across < -0.55;
    const facing = val("hook.duck.yaw");
    assert(
      Math.abs(facing - lastYaw) < 4 * previousDt,
      "Duck snapped around at a rail",
    );
    if (z < lastZ) {
      wraps++;
      const [, step] = result.ops.find(([op]) => op === 61);
      assert.equal(step[2], 0, "The live world reset during a lap");
      assert.equal(step[7], -48);
      const v =
        val("hook.duck.vx") * Math.sin(yaw) +
        val("hook.duck.vz") * Math.cos(yaw);
      assert(Math.abs(v - 8.5) < 0.2, "Duck lost momentum at the seam");
    }
    lastZ = z;
    lastYaw = facing;
    previousDt = dt;
  }
  assert(wraps >= 2 && left && right);
}
function checkBrake(result) {
  input.events.set(control(result, "Brake"), 1);
  frame();
  let airborne = false,
    landed = false,
    bounced = false,
    speed = 9;
  for (let i = 0; i < 270; i++) {
    result = frame();
    if (val("stop.phase") === 2) break;
    const step = result.ops.find(([op]) => op === 61);
    assert(Math.abs(step[1][1] * 30 - 0.42) < 1e-5);
    const y = val("stop.duck.y"),
      vz = val("stop.duck.vz");
    if (val("stop.duck.off")) {
      airborne ||= y > 1;
      landed ||= y < 0.03;
      bounced ||= landed && y > 0.1;
      assert(vz < speed + 0.05, "Duck accelerated during landing");
    }
    speed = vz;
  }
  assert(airborne && landed && bounced);
  assert.equal(val("stop.phase"), 2);
  input.events.set(control(frame(), "Again"), 1);
  frame();
  assert.equal(deck.count, 0);
}
// Project the actual model transform through the emitted camera.
function project([x, y, z], cam) {
  const cross = ([a, b, c], [d, e, f]) => [
    b * f - c * e,
    c * d - a * f,
    a * e - b * d,
  ];
  const unit = (v) => v.map((x) => x / Math.hypot(...v));
  const eye = cam.slice(6, 9);
  const back = unit(eye.map((v, i) => v - cam[9 + i]));
  const right = unit(cross(cam.slice(12, 15), back));
  const up = cross(back, right);
  const dot = (axis) =>
    (x - eye[0]) * axis[0] + (y - eye[1]) * axis[1] + (z - eye[2]) * axis[2];
  const scale = cam[3] / (-2 * Math.tan(cam[15] / 2) * dot(back));
  return [
    cam[0] + (cam[2] * (1 - cam[16])) / 2 + dot(right) * scale,
    cam[1] + cam[3] / 2 - dot(up) * scale,
  ];
}
function checkTurn(result) {
  input.events.set(control(result, "Left"), 1);
  let previous,
    heading,
    departureSpeed,
    departureDirection,
    lastHeading,
    firstAirAngle,
    lastSpin = 0,
    samples = 0;
  for (let i = 0; i < 480; i++) {
    result = frame(0, 1 / 60);
    if (val("guess.done") > 0) break;
    const spin = val("guess.truck.spin");
    assert(Math.abs(spin - lastSpin) < 0.04, "Truck steering jumped");
    lastSpin = spin;
    const camera = result.ops.find(([op]) => op === 30)[1];
    const model = (path, part) =>
      result.ops.find(
        ([op, a]) =>
          op === 37 &&
          a[9] > 145 &&
          result.str(a, 19) === path &&
          result.str(a, 21) === part,
      )[1];
    const truck = model("models/truck.glb", "body");
    const rear = project(
      [
        truck[9] - 2.52 * truck[6],
        truck[10] + 0.52,
        truck[11] - 2.52 * truck[8],
      ],
      camera,
    );
    assert(rear[1] < camera[3] - 20, "Tailgate left the frame");
    if (val("guess.d") <= 14) continue;
    const vx = val("guess.duck.vx"),
      vz = val("guess.duck.vz");
    const yaw = val("guess.duck.yaw");
    // The flat footprint transmits torque even when the center slides.
    // In flight linear velocity and angular velocity are independent.
    if (val("guess.duck.off")) {
      heading ??= yaw;
      departureSpeed ??= yaw - lastHeading;
      departureDirection ??= Math.atan2(vx, vz);
      assert(Math.abs(Math.atan2(vx, vz) - departureDirection) < 0.001);
      assert(Math.abs(yaw - lastHeading - departureSpeed) < 0.003, "Airborne torque");
    } else {
      assert(Math.abs(yaw - val("guess.truck.yaw")) < 0.06, "No torque from the bed");
    }
    lastHeading = yaw;
    // Measure where the actual rubber duck moves, independently of the arrow.
    const duck = model("models/duck.glb", "rubber");
    const [x, y] = project([duck[9], duck[10] + 0.65, duck[11]], camera);
    const [, line] = result.ops.find(([op, a]) => op === 12 && a[4] === 10);
    const dx = line[2] - line[0],
      dy = line[3] - line[1];
    const len = Math.hypot(dx, dy),
      ux = dx / len,
      uy = dy / len;
    assert(Math.abs(len - 100) < 0.1, "Direction marker changed length");
    assert(
      Math.hypot(line[0] - 44 * ux - x, line[1] - 44 * uy - y) < 1,
      "Arrow left Duck",
    );
    if (heading !== undefined) {
      const angle = Math.atan2(-ux, -uy);
      firstAirAngle ??= angle;
      assert(Math.abs(angle - firstAirAngle) < 0.09, "Arrow swung in midair");
    }
    if (previous) {
      const sx = x - previous.x,
        sy = y - previous.y;
      assert(
        (sx * previous.ux + sy * previous.uy) / Math.hypot(sx, sy) > 0.9998,
        "Turn arrow diverged from travel",
      );
    }
    previous = { x, y, ux, uy };
    samples++;
  }
  assert(samples > 200 && heading !== undefined);
  assert(heading - departureDirection > 0.5, "Heading follows travel instead of contact");
  assert(lastHeading - heading > 0.2, "Lost angular momentum on takeoff");
}
function checkReplay(result) {
  assert(val("recording.ready") && val("alternate.ready"));
  function seek(time) {
    input.events.set(control(result, "Time"), time);
    frame();
    result = frame();
    const ducks = result.ops.filter(
      ([op, a]) =>
        op === 37 &&
        result.str(a, 19) === "models/duck.glb" &&
        result.str(a, 21) === "rubber" &&
        a[9] > 160,
    );
    assert.equal(ducks.length, 2);
    assert.deepEqual(ducks[0][1].slice(0, 12), ducks[1][1].slice(0, 12));
    // Only the overhead camera draws two dashed traces, one dash per 0.1 s.
    const lines = meshes(result, "trail line");
    assert.equal(lines.length, 2 * Math.ceil(time * 10));
    if (time === 1.95) {
      const mark = lines.at(-1);
      for (const i of [0, 2])
        assert(Math.abs(mark[10 + i] + mark[4 + i] / 2 - ducks[0][1][9 + i]) < 0.001,
          "Recorded trail left Duck");
    }
    return ducks[0][1].slice(0, 12);
  }
  // A wide footprint stays supported longer than a single point.
  const open = seek(1.95);
  assert(open[10] < 0.8);
  seek(0.5);
  seek(0);
  assert.deepEqual(seek(1.95), open);
  input.events.set(control(result, "Sides on the truck"), 1);
  frame();
  result = frame();
  const enclosed = seek(1.95);
  assert(Math.abs(enclosed[10] - 0.98) < 0.01 && enclosed[9] > open[9] + 1);
  input.events.set(control(result, "Sides on the truck"), 0);
  frame();
  result = frame();
  assert.equal(deck.count, 0, "Toggling sides restarted the recording");
  assert.deepEqual(seek(1.95), open);
}
// Pilot the same road with and without slowing for bends.
function road(distance) {
  let x = 40,
    z = 120,
    yaw = 0;
  for (const [width, degrees] of [
    [26, 0],
    [11, 80],
    [20, 0],
    [10, -100],
    [16, 0],
    [8, -90],
    [14, 0],
    [9, 110],
    [30, 0],
  ]) {
    const radius = Math.sign(degrees) * width;
    const length = radius ? (radius * degrees * Math.PI) / 180 : width;
    const d = Math.min(distance, length);
    if (radius) {
      const next = yaw + d / radius;
      x += radius * (Math.cos(yaw) - Math.cos(next));
      z += radius * (Math.sin(next) - Math.sin(yaw));
      yaw = next;
    } else {
      x += d * Math.sin(yaw);
      z += d * Math.cos(yaw);
    }
    if (distance < length) return { x, z, radius };
    distance -= length;
  }
  throw new Error("Past the end of the road");
}
function drive(careful) {
  for (let i = 0; i < 3600; i++) {
    const far = val("game.far"),
      yaw = val("game.truck.yaw");
    const q = road(far + 4.5);
    const side =
      (q.x - val("game.truck.x")) * Math.cos(yaw) -
      (q.z - val("game.truck.z")) * Math.sin(yaw);
    input.held = side > 0.25 ? 1 : side < -0.25 ? 8 : 0;
    if (careful && (road(far).radius || road(far + 8).radius))
      input.held |= 1 << 18;
    if (!input.held) input.held = 1 << 22;
    frame(0, 1 / 60);
    if (val("game.phase")) break;
  }
  input.held = 0;
  return val("game.phase");
}

// Exercise the player and real scene preparation without a browser. Only
// the device queue and the draw itself are replaced by counters.
async function checkSettling(camera) {
  const { StageGPU } = await import(new URL("gpu.js", base));
  const { Scene } = await import(new URL("scene.js", base));
  const { instance } = await WebAssembly.instantiate(await bytes("engine.wasm"), {});
  const e = instance.exports;
  e.__wasm_call_ctors?.();
  let uploads = 0, draws = 0;
  const gpu = Object.assign(Object.create(StageGPU.prototype), {
    e, index: 0, sameFrames: 0, canvas: {}, resources: {80: {buffer: {size: 1 << 20}}},
    device: {queue: {writeBuffer() { uploads++; }}},
    updateBudget: () => false,
    render(width, height) {
      Object.assign(this.canvas, {width, height});
      draws++;
    },
  });
  gpu.scene = Object.assign(Object.create(Scene.prototype), {
    gpu, device: gpu.device, parts: 0, length: 0,
  });
  const words = camera.slice(), text = new Uint8Array([65]);
  words[52] = 2;
  const draw = (cacheable = true) => {
    gpu.frame(16 * draws);
    gpu.view(words, text, 1, cacheable);
  };
  draw();
  draw();
  e.memory.grow(1);
  for (let i = 0; i < 64; i++) draw();
  assert.deepEqual([draws, uploads], [64, 2]);
  words[6]++;
  draw();
  draw();
  draw();
  assert.deepEqual([draws, uploads], [67, 4]);
  text[0]++;
  draw();
  draw();
  draw(false); // A changing panel may have identical placement commands.
  draw(false);
  draw();
  assert.deepEqual([draws, uploads], [72, 9]);
}

let result = frame();
await checkSettling(result.ops.find(([op]) => op === 30)[1]);
// Playback skips per-instance JS views but must still submit all geometry,
// mesh uploads and physics. Compare independent first frames byte for byte.
const playback = await make();
const compact = playback.frame(1 / 30, input, (a) => [100, a[1]], true);
assert(compact.hasScene && compact.needsEngine);
assert.deepEqual(compact.words, result.words);
assert.deepEqual(compact.text, result.text);
assert.deepEqual(
  compact.ops,
  result.ops.filter(([op]) => ![31, 32, 36, 37, 38, 60, 61, 62].includes(op)),
);
assert(
  compact.physics.length > 0 && compact.physics.length < compact.words.length,
);
assert.deepEqual(compact.physics, result.physics);
const keys = new Set();
let split = false;
for (let i = 0; i < result.total; i++) {
  if (i) result = frame(2);
  for (let j = 0; j < 105; j++) {
    if (result.key === "above") {
      const steps = result.ops.filter(([op]) => op === 61);
      // At most six recorded targets, plus a possible departing world.
      assert(steps.length <= 7, "Recorded the full turn in one frame");
    }
    result = frame();
  }
  assert.equal(result.index, i);
  keys.add(result.key);
  split ||= result.ops.filter(([op]) => op === 30).length === 2;
  if (result.key === "hook") checkHook();
  if (result.key === "stop") checkBrake(result);
  if (result.key === "guess") checkTurn(result);
  if (result.key === "above") checkReplay(result);
  if (result.key === "space") {
    const z = val("drift_pos.z");
    for (let j = 0; j < 30; j++) frame();
    assert(Math.abs(val("drift_pos.z") - z - 0.38) < 0.001);
    assert.equal(val("drift_pos.y"), 0);
  }
  if (result.key === "game") {
    assert.equal(drive(false), 1);
    for (let j = 0; j < 110; j++) frame();
    assert.equal(drive(true), 2);
  }
  if (result.key === "belt") {
    assert(val("belt.lean") > 0.05);
    for (let j = 0; j < 30; j++) frame();
    assert(Math.abs(val("belt.lean")) < 0.01);
  }
  if (result.key !== "push") continue;
  input.events.set(control(result, "How heavy the gold duck is"), 8);
  frame();
  input.events.set(control(result, "Push"), 1);
  for (let j = 0; j < 6; j++) frame();
  assert.equal(deck.count, 3);
  // Replace only the Blood instance in the middle of the push.
  const next = await make();
  assert(next.adopt(deck));
  assert.deepEqual(next.bytes(), deck.bytes());
  deck = next;
  for (let j = 0; j < 5; j++) result = frame();
  assert.equal(result.key, "push");
  const speed = [6, 17, 28].map((i) => deck.bodies[i]).sort((a, b) => b - a);
  assert(
    speed[0] > 4.2 && speed[0] < 4.6 && speed[1] > 0.35 && speed[1] < 0.6,
    JSON.stringify(speed),
  );
  input.events.set(control(result, "Again"), 1);
  frame();
  assert.equal(deck.count, 0);
}
assert(split);
for (const key of ["hook", "push", "belt"]) assert(keys.has(key));
console.log(
  "WebAssembly passed:",
  [...keys].join(", "),
  "· road loops · braking · heading · arrow · scrub · rails · masses · driving · reload · reset",
);
