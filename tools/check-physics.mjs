// Run after exporting all decks with ./stage export decks/<name> --web.
import assert from "node:assert/strict";
import { player, field } from "./web-test.mjs";

// Match stage.wire.id so tests use stable slide, control and body keys.
function id(key) {
  let h = 1469598103934665603n;
  for (const b of new TextEncoder().encode(key))
    h = BigInt.asUintN(48, (h ^ BigInt(b)) * 16777n);
  return Number(BigInt.asUintN(24, (h >> 20n) ^ h)) || 1;
}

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
  function pose(key) {
    for (let i = 0; i < deck.count * 11; i += 11)
      if (deck.bodies[i] === id(key)) return deck.bodies.slice(i + 1, i + 11);
    assert.fail(`No pose for ${name} / ${key}`);
  }
  frame();
  return { go, wait, use, pose, val };
}

async function circular(hz) {
  const { go, wait, use, pose, val } = await run("circular", hz);
  for (const key of ["start", "who", "cost", "compare", "recap"]) {
    go(key);
    const shaft = "circular/" + key;
    const rotation = pose(shaft).slice(6);
    wait(0.2);
    assert.notDeepEqual(pose(shaft).slice(6), rotation);
  }
  go("pulls");
  near(pose("pulls")[3], 1);
  go("period");
  const start = val("period.angle");
  wait(1);
  near(val("period.angle") - start, 2 * Math.PI / 10);
  go("turn");
  use("lap", 1.3);
  wait(0.2);
  near(val("turn.angle"), 1.3);
  use("turn-play");
  wait(1);
  near(val("turn.angle"), 2.8);
  go("snap");
  use("vote-2");
  wait(2.5);
  const [x, y, z, vx, vy, vz] = pose("plane");
  assert(x > 0);
  near(y, 1.6);
  near(z, 3);
  near(vx, 5);
  near(vy, 0);
  near(vz, 0);
  go("grip");
  for (const [rpm, riding] of [[13, 3], [14, 2], [16, 1], [22, 0]]) {
    use("reload");
    use("spin", rpm);
    wait(6);
    for (let i = 0; i < 3; i++) {
      const [x, y, z] = pose("grip/" + i);
      near(y, i < riding ? 0.77 : 0.17);
      if (i < riding) near(Math.hypot(x, z), 1 + i * 0.8);
      else assert(Math.hypot(x, z) > 3.24);
    }
  }
  go("loop");
  for (const height of [5, 6, 6.5, 8]) {
    use("high", height);
    use("release");
    wait(5.5);
    assert.equal(val("ride.state"), height < 6.25 ? 2 : 3);
    if (height === 6.5) near(val("ride.top"), Math.sqrt(2 * 9.8 * 1.5), 0.08);
  }
  go("orbit");
  for (const speed of [6, 7.4, 7.5, 7.6, 10.8]) {
    use("launch-speed", speed);
    use("launch");
    wait(7);
    assert.equal(val("orbit.state"), speed < 7.5 ? 2 : 1);
    if (speed === 7.6) {
      assert(val("orbit.turned") > 2 * Math.PI);
      near(val("orbit.far"), 6871, 70);
    }
    if (speed === 10.8) assert(val("orbit.far") > 30000);
  }
  console.log("Circular passed at", hz, "fps");
}

async function kinematics() {
  const { go, wait, use, pose, val } = await run("kinematics");
  go("start");
  near(pose("kinematics/start")[3], 30);
  go("where");
  use("drive");
  wait(7.1);
  near(val("place.x"), 20);
  near(val("place.gone"), 70);
  go("velocity");
  near(pose("kinematics/velocity")[3], 10);
  go("acceleration");
  use("play");
  wait(2);
  near(pose("kinematics/acceleration")[0], 8);
  near(pose("kinematics/acceleration")[3], 8);
  go("area");
  near(pose("kinematics/area")[0], 40);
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
  go("fall");
  use("time", 2);
  wait(0.1);
  near(pose("kinematics/fall")[1], 19.6);
  near(pose("kinematics/fall")[4], 0);
  go("drop");
  use("vote-3");
  wait(4.2);
  for (const key of ["dropped", "fired"]) near(pose("kinematics/" + key)[1], 0);
  go("split");
  use("play");
  wait(5.1);
  near(pose("kinematics/split")[0], 36);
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
  const { go, wait, use, pose, val } = await run(name);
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
console.log("Respiration passed");
