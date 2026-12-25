import { INPUT } from "../../web/deck.js";
// Execute a deck's Stage wire protocol without any native UI library or renderer.
// Usage: node probe.mjs inertia.wasm [--trace]  OR  node probe.mjs lensing.wasm --lensing
import fs from "node:fs";
import assert from "node:assert/strict";
const physics = !process.argv.includes("--lensing");
const circular = process.argv[2].endsWith("circular.wasm");
const motion = new Float32Array(32 * 11);
let engine, count = 0;
if (physics) {
  const dir = new URL("../../.stage/gpu/", import.meta.url);
  engine = await import("../../web/engine.js");
  await engine.default({ module_or_path: fs.readFileSync(new URL("engine.wasm", dir)) });
}
const keys = (circular ? "start period who turn inward compare snap pulls cost grip loop orbit recap" :
              physics ? "hook stop guess above push space game belt" :
                        "behind gas ray paths ring euclid disk shadow compare").split(" ");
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
// Mirrors StageInput in host/native/stage.h and the output capacities of host.m.
const nw = 6 << 20, nt = 1 << 20;
const state = alloc(size), input = alloc(INPUT), words = alloc(nw*4), text = alloc(nt), out = alloc(8);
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
function frame({hit=0,ctl=null,value=1,letters=0,preview=false}={}) {
  const saved = new Uint8Array(e.memory.buffer, state, size).slice();
  for(let pass=0;pass<4;pass++) {
    new Uint8Array(e.memory.buffer, state, size).set(saved);
    const u = new Uint32Array(e.memory.buffer, input, INPUT/4);
    const f = new Float32Array(e.memory.buffer, input, INPUT/4);
    u.fill(0);
    f.set([total/60,1/60,1920,1080,0,0,0,1]);
    u[12]=hit; u[13]=letters; u[16]=preview;
    if (physics && !preview) {
      u[994] = 1; u[995] = count; f.set(motion, 996);
    }
    if (ctl) {
      const c=previous.controls.find(c=>c.name===ctl);
      assert(c, "Control missing: "+ctl);
      u[17]=1; u[20]=c.id; f[21]=value; u[22]=1;
    }
    u[18]=meshes.size; assert(meshes.size <= 256); u.set([...meshes],92);
    u[19]=widths.size; assert(widths.size <= 128);
    let m=348;
    for (const [id,[w,h]] of widths) {u[m++]=id; f[m++]=w; f[m++]=h;}
    new Uint32Array(e.memory.buffer,out,2).fill(0);
    const start=performance.now();
    e.deck_frame(state,input,words,nw,text,nt,out);
    times.push(performance.now()-start); calls++;
    const [n,t]=new Uint32Array(e.memory.buffer,out,2);
    assert(n>0 && n<=nw && t>0 && t<=nt,"bad frame output");
    const w = new Float32Array(e.memory.buffer,words,n);
    const string=(i)=>{ const k=w[i],len=w[i+1]; assert(k>=0 && len>=0 && k+len<=t); return dec.decode(new Uint8Array(e.memory.buffer,text+k,len)); };
    const cur = {controls:[], scenes:0, models:0}, newMeshes=[];
    let measure=false;
    for(let i=0;i<n;) {
      const op=w[i], len=w[i+1], a=i+2;
      assert(Number.isInteger(len) && len>=0 && a+len<=n);
      ops.add(op);
      if(op===1) {cur.key=string(a+9); cur.index=w[a]; assert.equal(w[a+1],keys.length);}
      if(op===2) {
        // No font rasterizer here. Match the SDK's fallback width and replay.
        widths.set(w[a],[w[a+1]*0.55*w[a+7], w[a+1]*w[a+4]]); measure=true;
      }
      if(op===30) cur.scenes++;
      if(op===33) newMeshes.push(w[a]);
      if(op===37) {cur.models++; shapes.add(string(a+19));}
      if(op===50) {cur.controls.push({id:w[a],name:string(a+9),value:w[a+6]}); if(w[a+12])icons.add(string(a+11));}
      i=a+len;
    }
    if (trace) {
      send(new Uint8Array(e.memory.buffer,input,INPUT));
      send(new Uint32Array([measure?1:0,n,t]));
      send(w);
      send(new Uint8Array(e.memory.buffer,text,t));
    }
    if(measure) continue;
    if (physics && !preview) count = engine.simulate(1/60, w, motion);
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
  if (physics) assert(previous.scenes>=1 && previous.models>0);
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
  if(key==="snap"){frame({ctl:"B   Straight on"});wait(200);}
  if(key==="grip"){frame({ctl:"Laps per minute",value:22});wait(360);}
  if(key==="loop"){frame({ctl:"Let go"});wait(270);}
}

console.error("operations",[...ops].sort((a,b)=>a-b).join(","),"assets",[...shapes],"symbols",[...icons]);
times.sort((a,b)=>a-b);
console.error({frames:total,calls,meshes:meshes.size,textMeasurements:widths.size,medianDeckMs:times[Math.floor(calls*.50)],p95DeckMs:times[Math.floor(calls*.95)]});
