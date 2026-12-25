// Run after exporting all decks with ./stage export decks/<name> --web.
import assert from "node:assert/strict";
import { player, field, id, meshes } from "./web-test.mjs";

function near(actual, expected, tolerance = 0.01) {
  assert(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected} ± ${tolerance}`);
}

async function run(name, hz = 30) {
  const { make, input, advance } = await player(".stage/web-" + name);
  const deck = await make();
  const frame = () => advance(deck, 0, 1 / hz);
  const val = (path) => field(deck, path);
  function wait(seconds) {
    for (let i = 0; i < Math.round(seconds * hz); i++) frame();
  }
  function go(key) {
    input.go = id(key);
    assert.equal(frame().key, key);
    input.go = 0;
    wait(1.9);
  }
  function use(key, value = 1) {
    input.events.set(id(key), value);
    frame();
  }
  function drag(x, y, to = x, frames = 1) {
    input.ptr = [x, y, 1, 1, 0];
    frame();
    input.ptr = [to, y, 1, 0, 0];
    for (let i = 0; i < frames; i++) frame();
    input.ptr = [to, y, 0, 0, 1];
    frame();
    input.ptr = [0, 0, 0, 0, 0];
  }
  function pose(key) {
    for (let i = 0; i < deck.count * 11; i += 11)
      if (deck.bodies[i] === id(key)) return deck.bodies.slice(i + 1, i + 11);
    assert.fail(`No pose for ${name} / ${key}`);
  }
  frame();
  return { frame, go, wait, use, drag, pose, val };
}

// Model transforms use column-major basis vectors. Compare the rendered
// orientation with the *previous* pose, which the script sees this frame.
function model(result, name) {
  const match = result.ops.find(([op, a]) => op === 37 && result.str(a, 21) === name);
  assert(match, "Missing model " + name);
  return match[1];
}

const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const yaw = body => 2 * Math.atan2(body[7], body[9]);
const angleXY = body => 2 * Math.atan2(body[8], body[9]);

async function circular(hz) {
  const { frame, go, wait, use, pose, val } = await run("circular", hz);
  for (const key of ["start", "who", "cost", "recap"]) {
    go(key);
    const shaft = "circular/" + key;
    const rotation = pose(shaft).slice(6);
    wait(0.2);
    assert.notDeepEqual(pose(shaft).slice(6), rotation);
  }
  go("compare");
  for (const [i, radius, speed] of [[0, 4, 4], [1, 4, 8], [2, 2, 4]]) {
    const [x, , z, vx, , vz] = pose("compare/" + i);
    near(Math.hypot(x, z), radius);
    near(Math.hypot(vx, vz), speed);
    near(x * vx + z * vz, 0);
  }
  go("pulls");
  let topSpeed = Infinity, bottomSpeed = 0;
  for (let i = 0; i < 4 * hz; i++) {
    const [x, y, , vx, vy] = pose("pulls/cart");
    near(Math.hypot(x, y - 2.5), 2.464);
    topSpeed = Math.min(topSpeed, Math.hypot(vx, vy));
    bottomSpeed = Math.max(bottomSpeed, Math.hypot(vx, vy));
    for (const [key, r] of [["plane", 2.2], ["car", 3], ["moon", 3.2]]) {
      const [x, , z] = pose("pulls/" + key);
      near(Math.hypot(x, z), r);
    }
    frame();
  }
  assert(bottomSpeed > 11 && topSpeed < 7);
  go("period");
  const start = val("period.angle");
  wait(1);
  near(val("period.angle") - start, 2 * Math.PI / 10);
  go("turn");
  use("lap", 1.3);
  wait(0.2);
  near(val("turn.angle"), 1.3);
  assert.equal(meshes(frame(), "trail dot").length, 1, "Scrub joined two runs");
  use("turn-play");
  wait(1);
  near(val("turn.angle"), 2.8);
  const dots = meshes(frame(), "trail dot");
  assert.equal(dots.length, 6);
  for (let i = 1; i < dots.length; i++) {
    const a = dots[i - 1], b = dots[i];
    // One fifth of a second along the circle at 6 m/s.
    near(Math.hypot(a[10] - b[10], a[12] - b[12]), 8 * Math.sin(0.15));
    assert(a[16] < b[16], "Trail should brighten towards the car");
  }
  use("turn-play");
  wait(0.4);
  assert.deepEqual(meshes(frame(), "trail dot"), dots, "Trail moved while paused");
  use("turn-play");
  wait(2);
  assert.equal(meshes(frame(), "trail dot").length, 11);
  go("snap");
  const tethered = pose("plane");
  near(Math.hypot(tethered[0], tethered[2]), 3);
  near(Math.hypot(tethered[3], tethered[5]), 5);
  use("vote-2");
  wait(2.5);
  const [x, y, z, vx, vy, vz] = pose("plane");
  assert(x > 0);
  near(y, 1.6);
  near(z, 3);
  near(vx, 5);
  near(vy, 0);
  near(vz, 0);
  use("snap-again");
  wait(0.25);
  const restarted = pose("plane");
  near(Math.hypot(restarted[0], restarted[2]), 3);
  go("grip");
  for (const [rpm, riding] of [[13, 3], [14, 2], [15, 2], [16, 1], [21, 1], [22, 0]]) {
    use("reload");
    use("spin", rpm);
    if (rpm === 14) {
      let sliding = 0, airborne = 0;
      for (let j = 0; j < 6 * hz; j++) {
        const bag = pose("grip/2");
        const transform = model(frame(), "case-coral");
        near(wrap(Math.atan2(-transform[0], -transform[2]) - yaw(bag)), 0, 0.001);
        const turn = wrap(yaw(pose("grip/2")) - yaw(bag));
        if (Math.hypot(bag[0], bag[2]) > 2.62 && bag[1] > 0.76) sliding += turn;
        if (bag[1] < 0.75 && bag[1] > 0.25) airborne += turn;
      }
      assert(sliding > 0.9 && airborne > 0.25, "Bag lost its spin at release");
      const stopped = yaw(pose("grip/2"));
      wait(0.25);
      near(wrap(yaw(pose("grip/2")) - stopped), 0);
    } else wait(6);
    for (let i = 0; i < 3; i++) {
      const [x, y, z] = pose("grip/" + i);
      near(y, i < riding ? 0.77 : 0.17);
      if (i < riding) near(Math.hypot(x, z), 1 + i * 0.8);
      else assert(Math.hypot(x, z) > 3.24);
    }
  }
  go("loop");
  for (const height of [4, 5, 6, 6.5, 8]) {
    use("high", height);
    use("release");
    if (height === 5) {
      // Follow the default run through separation, before the next impact.
      for (let i = 0; i < 4 * hz && val("ride.state") === 1; i++) frame();
      assert.equal(val("ride.state"), 2);
      const initial = pose("loop/cart");
      let spin = 0;
      for (let i = 0; i < Math.floor(0.4 * hz); i++) {
        const cart = pose("loop/cart");
        const transform = model(frame(), "cart");
        const next = pose("loop/cart");
        near(wrap(Math.atan2(-transform[3], transform[4]) - angleXY(cart)), 0, 0.001);
        const rate = wrap(angleXY(next) - angleXY(cart)) * hz;
        if (i === 0) spin = rate;
        near(rate, spin, 0.01);
        near(next[3], initial[3], 0.001);
        near(next[4] - cart[4], -9.8 / hz, 0.006);
      }
      assert(spin < -0.5, "Cart froze in flight");
    } else wait(5.5);
    assert.equal(val("ride.state"), height < 6.25 ? 2 : 3);
    if (height === 6.5) near(val("ride.top"), Math.sqrt(2 * 9.8 * 1.5), 0.08);
  }
  go("orbit");
  use("launch-speed", 7.6);
  use("launch");
  wait(1.5);
  const satellite = pose("orbit/case");
  const partial = meshes(frame(), "trail line");
  assert(partial.length > 20 && partial.length < 28);
  // The newest segment ends at the previous solver sample on the globe.
  const base = partial[0], tip = partial.at(-1);
  const dx = tip[10] + tip[4] / 2 - (base[10] - base[4] / 2);
  const dy = tip[11] + tip[5] / 2 - (base[11] - base[5] / 2);
  near(dx, satellite[0] * 2 / 6.371, 0.001);
  near(dy, (satellite[1] - 6.871) * 2 / 6.371, 0.001);
  use("launch");
  const previous = meshes(frame(), "trail line").filter(a => a[13] === a[14]);
  assert(previous.length >= partial.length && previous.length <= partial.length + 1,
    "Relaunch drew the rest of an unfinished orbit");
  for (const speed of [6, 7.4, 7.5, 7.6, 10.8]) {
    use("launch-speed", speed);
    use("launch");
    wait(7);
    assert.equal(val("orbit.state"), speed < 7.5 ? 2 : 1);
    if (speed === 7.6) {
      assert(val("orbit.turned") > 2 * Math.PI);
      near(val("orbit.far"), 6871, 70);
      near(val("orbit_path.time"), 2 * Math.PI, 0.00001);
      assert.equal(val("orbit_path.count"), 97);
      assert.equal(meshes(frame(), "trail line").filter(a => a[13] !== a[14]).length, 96);
    }
    if (speed === 10.8) assert(val("orbit.far") > 30000);
  }
  assert.equal(val("orbit.count"), 4);
  console.log("Circular passed at", hz, "fps");
}

async function kinematics() {
  const { frame, go, wait, use, drag, pose, val } = await run("kinematics");
  go("start");
  near(pose("kinematics/start")[3], 30);
  go("where");
  use("drive");
  wait(7.1);
  near(val("place.x"), 20);
  near(val("place.gone"), 70);
  drag(686, 780, 960, 15);
  near(val("place.x"), 30);
  assert(!val("place.held"));
  assert(val("place.gone") >= 79.99);
  go("velocity");
  near(pose("kinematics/velocity")[3], 10);
  drag(1060 + 760 / 2, 300);
  near(pose("kinematics/velocity")[0], 30);
  use("speed", 2);
  drag(1060 + 760 / 4, 300);
  near(pose("kinematics/velocity")[0], 45);
  assert(meshes(frame(), "arrowhead")[0][6] < 0, "Velocity arrow failed to reverse");
  go("acceleration");
  use("play");
  wait(2);
  near(pose("kinematics/acceleration")[0], 8);
  near(pose("kinematics/acceleration")[3], 8);
  go("area");
  near(pose("kinematics/area")[0], 40);
  drag(1040 + 720 / 2, 300);
  near(pose("kinematics/area")[0], 21.25);
  go("brake");
  use("vote-3");
  wait(6);
  near(pose("kinematics/slow")[0], 10);
  near(pose("kinematics/fast")[0], 40);
  go("graphs");
  use("play");
  wait(8.2);
  near(pose("kinematics/graphs")[0], 66);
  use("time", 2);
  wait(0.1);
  near(pose("kinematics/graphs")[0], 8);
  use("play");
  for (const [t, y, x, v] of [[7, 130, 63, 6], [5, 360, 42, 12], [1, 580, 2, 4]]) {
    drag(830 + 910 * t / 8, y);
    assert(!val("graphs.on"));
    near(val("graphs.t"), t);
    near(pose("kinematics/graphs")[0], x);
    near(pose("kinematics/graphs")[3], v);
  }
  drag(420, 360);
  near(val("graphs.t"), 1);
  go("fall");
  use("time", 2);
  wait(0.1);
  near(pose("kinematics/fall")[1], 19.6);
  near(pose("kinematics/fall")[4], 0);
  const peak = frame();
  assert.equal(meshes(peak, "trail dot").length, 4);
  const arrows = meshes(peak, "arrowhead");
  assert.equal(arrows.length, 1, "Zero velocity should leave only gravity");
  assert(arrows[0][5] < 0);
  use("time", 1.5);
  const rising = frame();
  assert.equal(meshes(rising, "trail dot").length, 3);
  assert(meshes(rising, "arrowhead")[0][5] > 0);
  use("time", 2.5);
  const falling = meshes(frame(), "arrowhead");
  assert.equal(falling.length, 2);
  assert(falling.every(a => a[5] < 0));
  use("time", 3.91);
  const landing = meshes(frame(), "arrowhead");
  assert.equal(landing.length, 2);
  for (const a of landing) near(a[11] + a[5] / 2, pose("kinematics/fall")[1] + 0.55);
  go("drop");
  use("vote-3");
  wait(4.2);
  for (const key of ["dropped", "fired"]) near(pose("kinematics/" + key)[1], 0);
  go("split");
  use("play");
  wait(5.1);
  near(pose("kinematics/split")[0], 36);
  use("time", 1.5);
  const apex = frame();
  const path = meshes(apex, "trail line");
  assert.equal(path.length, 19);
  const last = path.at(-1);
  near(last[11] + last[5] / 2, pose("kinematics/split")[1] + 0.55);
  near(last[12] + last[6] / 2 - (path[0][12] - path[0][6] / 2), pose("kinematics/split")[0]);
  assert.equal(meshes(apex, "arrowhead").length, 1);
  use("time", 2.94);
  const downward = meshes(frame(), "arrowhead").find(a => a[5] < 0);
  assert(downward, "Missing vertical velocity before landing");
  near(downward[11] + downward[5] / 2, pose("kinematics/split")[1] + 0.55);
  use("time", 0);
  assert.equal(meshes(frame(), "trail line").length, 0);
  go("angle");
  use("launch");
  wait(1);
  near(pose("kinematics/angle")[0], 10 * Math.sqrt(3));
  near(pose("kinematics/angle")[1], 5.1);
  go("finish");
  wait(2);
  const [x, y, , vx] = pose("kinematics/finish");
  assert(x > 0 && y > 0);
  near(vx, 18 / Math.hypot(1, 4.8 / 9));
  const pitch = angleXY(pose("kinematics/finish"));
  wait(0.5);
  const midpoint = angleXY(pose("kinematics/finish"));
  wait(0.5);
  const airborne = pose("kinematics/finish");
  near(airborne[3], vx, 0.001);
  near(angleXY(airborne) - midpoint, midpoint - pitch, 0.002);
  assert(midpoint < pitch - 0.1);
  wait(2);
  const landed = pose("kinematics/finish");
  assert(landed[0] > 35 && landed[3] > vx && val("leap.count") >= 5);
  near(landed[1], 0.64);
  near(angleXY(landed), 0);
  go("target");
  use("launch");
  wait(3);
  assert.equal(val("target.result"), 3);
  for (const speed of [17, 18.5, 21, 22]) {
    use("aim-speed", speed);
    use("launch");
    wait(4);
    assert.equal(val("target.result"), 2);
    use("next-target");
  }
  console.log("Kinematics passed");
}

for (const name of ["calculus", "calculus_forge"]) {
  const { go, wait, use, drag, pose, val } = await run(name);
  if (name === "calculus") {
    go("coast");
    wait(4);
    near(pose("calculus/car")[0], 16);
  }
  go("drive");
  use("restart");
  use("play");
  wait(3);
  near(pose("calculus/car")[0], 9);
  near(val("car.at.x"), 9);
  use("play");
  wait(1);
  near(pose("calculus/car")[0], 9);
  const [x, w] = name === "calculus" ? [891, 900] : [874, 914];
  drag(x + 0.75 * w, 350);
  near(val("time"), 4.5);
  near(pose("calculus/car")[0], 20.25);
  use("play");
  wait(1.6);
  near(val("time"), 6);
  assert(!val("running"));
  use("play");
  wait(0.5);
  near(val("time"), 0.5);
  assert(val("running"));
  drag(x - 18, 350);
  near(val("time"), 0);
  assert(!val("running"));
  go("theorem");
  use("until", 4);
  wait(0.1);
  near(val("car.at.x"), 16);
  console.log(name, "passed");
}
const lens = await run("lensing");
for (const key of ["ray", "paths"]) {
  lens.go(key);
  const x = lens.pose(key + "/pulse")[0];
  lens.wait(0.4);
  assert.notEqual(lens.pose(key + "/pulse")[0], x);
}
console.log("Lensing passed");
await kinematics();
for (const hz of [30, 120]) await circular(hz);

const jars = await run("respiration");
jars.go("tally");
for (let pour = 0; pour < 2; pour++) {
  if (pour) jars.use("pour");
  jars.wait(5);
  for (let i = 0; i < 30; i++) {
    const [x, y, z] = jars.pose("bead " + i);
    const center = i < 2 ? -3.5 : i < 4 ? 0 : 3.5;
    assert(Math.abs(x-center) < 0.84 && y >= 0.19 && y < 3 && Math.abs(z) < 0.03,
      `Bead ${i} outside its jar at ${x}, ${y}, ${z}`);
  }
}
jars.go("day");
jars.use("day-play");
jars.wait(0.5);
assert(jars.val("day.hour") > 13);
jars.drag(134, 660, 514);
near(jars.val("day.hour"), 12);
assert(!jars.val("day.on"));
jars.drag(894, 828);
near(jars.val("day.hour"), 24);
jars.use("day-play");
jars.wait(1);
near(jars.val("day.hour"), 1.5);
jars.use("hour", 3.5);
near(jars.val("day.hour"), 3.5);
assert(!jars.val("day.on"));
console.log("Respiration passed");
