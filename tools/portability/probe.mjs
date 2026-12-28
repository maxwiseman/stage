import { INPUT, OUTPUT, MAX_WORDS as nw, MAX_TEXT as nt, Input, Out, Ctl,
  MAX_BODIES, MOTION_WORDS, MAX_MESH, MAX_MEASURE, LAYOUT_PASSES, MIN_WORDS, OP } from "../../web/wire.js";
// Execute a deck's Stage wire protocol without any native UI library or renderer.
// Usage: node probe.mjs <deck>.wasm [--trace]
import fs from "node:fs";
import { basename } from "node:path";
import assert from "node:assert/strict";
const deck = basename(process.argv[2], ".wasm");
const keys = {
  inertia: "hook stop guess above push space game belt",
  circular: "start period who turn inward compare snap pulls cost grip loop orbit recap",
  kinematics: "start where velocity acceleration graphs area equations brake fall drop split angle target finish",
  calculus: "coast drive average limit rule slope strips area theorem challenge return-trip",
  calculus_forge: "opening drive average limit rule slope strips area theorem challenge recap",
  respiration: "title when equation cell split folds krebs chain tally day flood recap",
  lensing: "behind gas ray paths ring euclid disk shadow compare",
  coast: "dunes waterline wake",
}[deck].split(" ");
const motion = new Float32Array(MAX_BODIES * MOTION_WORDS);
let count = 0;
const dir = new URL("../../.stage/gpu/", import.meta.url);
const engine = await import("../../web/engine.js");
await engine.default({ module_or_path: fs.readFileSync(new URL("engine.wasm", dir)) });
const wasm = fs.readFileSync(process.argv[2]);
const mod = new WebAssembly.Module(wasm);
assert.deepEqual(WebAssembly.Module.imports(mod), []);
const e = new WebAssembly.Instance(mod).exports;
e.__wasm_call_ctors?.();
const size = Number(e.deck_size());
function alloc(n) {
  const p = e.blood_alloc(n, 16) >>> 0;
  assert(p);
  return p;
}
const state = alloc(size), input = alloc(INPUT), words = alloc(nw*4), text = alloc(nt), out = alloc(OUTPUT);
e.deck_init(state);
const trace = process.argv[3] === "--trace";
function send(data) {
  const bytes = new Uint8Array(data.buffer,data.byteOffset,data.byteLength);
  let sent = 0;
  while (sent < bytes.length) sent += fs.writeSync(1,bytes,sent,bytes.length-sent);
}
let previous, total = 0, calls = 0;
const times = [], meshes = new Set(), ops = new Set(), shapes = new Set(), icons = new Set();
const widths = new Map();
const dec = new TextDecoder("utf-8", {fatal:true});
function frame({hit=0,ctl=null,value=1,letters=0,preview=false,pointer=null}={}) {
  const saved = new Uint8Array(e.memory.buffer, state, size).slice();
  for(let pass=0;pass<LAYOUT_PASSES;pass++) {
    new Uint8Array(e.memory.buffer, state, size).set(saved);
    const u = new Uint32Array(e.memory.buffer, input, INPUT/4);
    const f = new Float32Array(e.memory.buffer, input, INPUT/4);
    u.fill(0);
    f[Input.t]=total/60; f[Input.dt]=1/60;
    f[Input.w]=1920; f[Input.h]=1080; f[Input.scale]=1;
    if (pointer) {
      f.set(pointer.slice(0,2),Input.px);
      u.set(pointer.slice(2),Input.down);
    }
    u[Input.hits]=hit; u[Input.letters]=letters; u[Input.mode]=preview;
    u[Input.attempt]=pass;
    if (!preview) {
      u[Input.physics] = 1; u[Input.n_body] = count; f.set(motion, Input.bodies);
    }
    if (ctl) {
      const c=previous.controls.find(c=>c.name===ctl);
      assert(c, "Control missing: "+ctl);
      u[Input.n_ctl]=1; u[Input.ctl+Ctl.id]=c.id;
      f[Input.ctl+Ctl.value]=value; u[Input.ctl+Ctl.event]=1;
    }
    u[Input.n_mesh]=meshes.size; assert(meshes.size <= MAX_MESH); u.set([...meshes],Input.mesh);
    u[Input.n_measure]=widths.size; assert(widths.size <= MAX_MEASURE);
    let m=Input.measure;
    for (const [id,[w,h]] of widths) {u[m++]=id; f[m++]=w; f[m++]=h;}
    new Uint8Array(e.memory.buffer,out,OUTPUT).fill(0);
    const start=performance.now();
    e.deck_frame(state,input,words,nw,text,nt,out);
    times.push(performance.now()-start); calls++;
    const plan = new Uint32Array(e.memory.buffer,out,OUTPUT/4);
    const n=plan[Out.words], t=plan[Out.text];
    assert(n>0 && n<=nw && t>0 && t<=nt,"bad frame output");
    const w = new Float32Array(e.memory.buffer,words,n);
    const string=(i)=>{ const k=w[i],len=w[i+1]; assert(k>=0 && len>=0 && k+len<=t); return dec.decode(new Uint8Array(e.memory.buffer,text+k,len)); };
    const cur = {controls:[], scenes:0, models:0, instances:0}, newMeshes=[];
    let measure=false;
    for(let i=0;i<n;) {
      const op=w[i], len=w[i+1], a=i+2;
      assert(Number.isInteger(len) && MIN_WORDS[op]>=0 && len>=MIN_WORDS[op] && a+len<=n);
      ops.add(op);
      if(op===OP.META) {cur.key=string(a+9); cur.index=w[a]; assert.equal(w[a+1],keys.length);}
      if(op===OP.MEASURE) {
        // No font rasterizer here. Match the SDK's fallback width and replay.
        widths.set(w[a],[w[a+1]*0.55*w[a+7], w[a+1]*w[a+4]]); measure=true;
      }
      if(op===OP.SCENE) cur.scenes++;
      if(op===OP.MESH) cur.instances++;
      if(op===OP.MESHDATA) newMeshes.push(w[a]);
      if(op===OP.MODEL) {cur.models++; shapes.add(string(a+19));}
      if(op===OP.CONTROL) {cur.controls.push({id:w[a],name:string(a+9),value:w[a+6]}); if(w[a+12])icons.add(string(a+11));}
      i=a+len;
    }
    assert.equal(!!plan[Out.retry],measure && pass+1 < LAYOUT_PASSES);
    assert.equal(!!plan[Out.simulate],!preview && !plan[Out.retry]);
    assert.equal(!!plan[Out.scene],cur.scenes>0);
    assert(plan[Out.physics_start] <= plan[Out.physics_end] && plan[Out.physics_end] <= n);
    if (trace) {
      send(new Uint8Array(e.memory.buffer,input,INPUT));
      send(plan);
      send(w);
      send(new Uint8Array(e.memory.buffer,text,t));
    }
    if(plan[Out.retry]) continue;
    const canvas = engine.canvasPlan(w);
    if (trace) send(canvas);
    if (plan[Out.simulate]) count = engine.simulate(1/60, w.subarray(plan[Out.physics_start],plan[Out.physics_end]), motion);
    for(const id of newMeshes) meshes.add(id);
    total++;
    previous=cur;
    return cur;
  }
  throw Error("too many layout passes");
}
function wait(n,opts){for(let i=0;i<n;i++)frame(opts);}
console.error(wasm.length,"bytes, no imports,",size,"bytes of deck state");
for (const [ix,key] of keys.entries()){
  frame({hit: ix ? 2 : 0}); wait(149);
  assert.equal(previous.key,key); assert.equal(previous.index,ix);
  if (["inertia","kinematics","circular"].includes(deck)) assert(previous.scenes>=1 && previous.models>0);
  if (deck==="respiration") assert(previous.scenes>=1 && (previous.models>0 || previous.instances>0));
  if (deck==="coast") assert(previous.scenes>=1);
  console.error(key,previous.scenes,"scene(s),",previous.models,"model calls",previous.controls.map(x=>x.name));
  if(key==="hook") wait(210); // Cross the first road loop and compare the world shift.
  if(key==="stop"){frame({ctl:"Brake"}); wait(600); assert(previous.controls.some(c=>c.name==="Again"));}
  if(key==="guess"){frame({ctl:"Left"});wait(400);}
  if(key==="above"){frame({ctl:"Time",value:1.8});wait(2);assert.equal(previous.scenes,2);}
  if(key==="push"){
    frame({ctl:"How heavy the gold duck is",value:6});frame();
    assert(previous.controls.some(c=>c.value===6));
    frame({ctl:"Push"});wait(40);assert(previous.controls.some(c=>c.name==="Again"));
  }
  if(key==="game")wait(30,{letters:8});
  if(key==="turn"){frame({ctl:"Place on the lap",value:1.3});wait(2);frame({ctl:"Drive"});wait(150);}
  if(key==="snap"){frame({ctl:"B   Straight on"});wait(200);}
  if(key==="grip"){frame({ctl:"Laps per minute",value:22});wait(360);}
  if(key==="loop"){frame({ctl:"Let go"});wait(270);}
  if(key==="orbit"){frame({ctl:"Launch speed",value:7.6});frame({ctl:"Launch"});wait(185);frame({ctl:"Launch"});wait(60);}
  if(key==="where"){
    frame({pointer:[412,780,1,1,0]});
    wait(20,{pointer:[960,780,1,0,0]});
    frame({pointer:[960,780,0,0,1]});
  }
  if(key==="velocity" || key==="acceleration"){frame({ctl:"Go"});wait(130);}
  if(key==="graphs"){
    frame({pointer:[1380,130,1,1,0]});
    frame({pointer:[1040,580,1,0,0]});
    frame({pointer:[1040,580,0,0,1]});
    assert(previous.controls.some(c=>c.name==="Time" && Math.abs(c.value-8*210/910)<0.001));
  }
  if(deck==="kinematics" && ["graphs","fall","split"].includes(key)){
    for(const value of [2,1.5,0.1]){frame({ctl:"Time",value});wait(2);}
  }
  if(key==="angle" || key==="target"){frame({ctl:"Launch"});wait(140);}
  if(key==="drive"){
    frame({ctl:"Play"});wait(64);
    frame({pointer:[1450,350,1,1,0]});
    frame({pointer:[1000,350,1,0,0]});
    frame({pointer:[1000,350,0,0,1]});
    assert(previous.controls.some(c=>c.name==="Play"));
  }
  if(key==="day"){
    frame({ctl:"Play"});wait(30);
    frame({pointer:[514,640,1,1,0]});
    frame({pointer:[514,640,0,0,1]});
    assert(previous.controls.some(c=>c.name==="Time of day" && c.value===12));
  }
  if(key==="tally"){wait(240);frame({ctl:"Pour again"});wait(240);}
  if(key==="ray"){frame({ctl:"Passing distance",value:3.1});wait(20);}
}

console.error("operations",[...ops].sort((a,b)=>a-b).join(","),"assets",[...shapes],"symbols",[...icons]);
times.sort((a,b)=>a-b);
console.error({frames:total,calls,meshes:meshes.size,textMeasurements:widths.size,medianDeckMs:times[Math.floor(calls*.50)],p95DeckMs:times[Math.floor(calls*.95)]});
