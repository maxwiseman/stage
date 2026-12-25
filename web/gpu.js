// Browser adapter for engine/plan.blood. All scene state, pass selection and
// work sizes come from the same small library as the native player.
const UNIFORMS = 64, OUTPUT = 3, BEFORE = 60, AFTER = 61;
const formats = [null, "bgra8unorm", "rgba16float", "depth32float", "r8unorm"];
export class StageGPU {
  static async create(canvas, wasm, code, onError = console.error) {
    const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter || adapter.info?.isFallbackAdapter) throw Error("WebGPU hardware unavailable");
    const requiredFeatures = adapter.features.has("timestamp-query") ? ["timestamp-query"] : [];
    const device = await adapter.requestDevice({ requiredFeatures });
    device.addEventListener("uncapturederror", e => onError(e.error.message));
    device.lost.then(info => {
      if (info.reason !== "destroyed") onError("WebGPU device lost. " + info.message);
    });
    const shader = device.createShaderModule({ code });
    const errors = (await shader.getCompilationInfo()).messages.filter(m => m.type === "error");
    if (errors.length) {
      device.destroy();
      throw Error(errors.map(e => e.lineNum + " " + e.message).join("\n"));
    }
    const { instance } = await WebAssembly.instantiate(wasm, {});
    return new StageGPU(canvas, instance.exports, device, shader, adapter.info);
  }
  constructor(canvas, e, device, shader, info) {
    Object.assign(this, { canvas, e, device, shader, info });
    e.__wasm_call_ctors?.();
    this.input = e.blood_alloc(UNIFORMS * 4, 16) >>> 0;
    this.output = e.blood_alloc(8192, 16) >>> 0;
    this.indices = e.blood_alloc(3072 * 4, 16) >>> 0;
    this.budget = e.blood_alloc(e.stage_budget_size(), 16) >>> 0;
    if (!this.input || !this.output || !this.indices || !this.budget) throw Error("Could not allocate GPU plan");
    this.tune(-1);
    this.context = canvas.getContext("webgpu");
    this.format = navigator.gpu.getPreferredCanvasFormat();
    this.context.configure({
      device, format: this.format, alphaMode:"premultiplied",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    this.histories = [];
    this.index = 0;
    this.lastView = new Float32Array();
    this.lastText = new Uint8Array();
    this.sameFrames = 0;
    this.samples = [];
    this.gaps = [];
    this.frames = 0;
    if (device.features.has("timestamp-query")) {
      this.query = device.createQuerySet({type: "timestamp", count: 2});
      this.resolve = device.createBuffer({size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC});
      this.readback = device.createBuffer({size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ});
    }
    this.bind = new Map();
    this.passes = new Map();
    this.textures = [];
    this.resources = [
      { buffer: device.createBuffer({
        size: UNIFORMS * 8, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      }) },
      device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" }),
    ];
    this.filters = [];
    for (const taps of [2,4,8]) this.filters[taps] = device.createSampler({
      magFilter: "linear", minFilter: "linear", mipmapFilter: "linear",
      addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy: taps,
    });
    this.resources[31] = device.createSampler({
      magFilter: "linear", minFilter: "linear", compare: "less-equal",
    });
    this.resources[19] = device.createSampler({
      magFilter: "linear", minFilter: "linear", mipmapFilter: "linear",
      addressModeU: "repeat", addressModeV: "repeat",
    });
  }
  async load(pack) {
    const header = new DataView(pack);
    const length = header.getUint32(4,true);
    if (header.getUint32(0,false) !== 0x53504b31 || length > 256*1024*1024)
      throw Error("Invalid GPU asset pack");
    const bytes = new Uint8Array(length);
    const stream = new Blob([new Uint8Array(pack,8)]).stream()
      .pipeThrough(new DecompressionStream("deflate"));
    let total = 0;
    const reader = stream.getReader();
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      bytes.set(value, total);
      total += value.length;
    }
    if (total !== length) throw Error("Incomplete GPU asset pack");
    const {device} = this;
    for (let i=0; i<total;) {
      const [slot,kind,width,height,levels,n] = new Uint32Array(bytes.buffer,i,6);
      i += 24;
      const end = i+n;
      if (slot === 56) this.probeCount = Math.floor(height/32);
      if (slot < 12 || slot >= 96 || this.resources[slot] || end>total) throw Error("Bad GPU resource");
      if (kind === 3 || kind === 4) {
        if (!n || n%4) throw Error("Invalid GPU buffer");
        const usage = kind === 3 ? GPUBufferUsage.STORAGE : GPUBufferUsage.INDEX;
        const buffer = device.createBuffer({size:n, usage: usage | GPUBufferUsage.COPY_DST});
        device.queue.writeBuffer(buffer,0,bytes,i,n);
        this.resources[slot] = {buffer};
        i = end;
        continue;
      }
      if ((kind!==1 && kind!==2 && kind!==5) || !width || !height || width>8192 || height>8192 || !levels || levels>14)
        throw Error("Bad texture");
      const t = this.textures[slot] = device.createTexture({
        size:[width,height], format:kind===1 ? "rgba8unorm" : kind===5 ? "rgb9e5ufloat" : "rgba16float", mipLevelCount:levels,
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
      this.resources[slot] = t.createView();
      for(let l=0; l<levels; l++) {
        const w = Math.max(1,width>>l), h = Math.max(1,height>>l);
        const bytesPerRow = w*(kind===2 ? 8 : 4);
        device.queue.writeTexture({texture:t,mipLevel:l},bytes,{offset:i,bytesPerRow},[w,h]);
        i += bytesPerRow*h;
      }
      if (i!==end) throw Error("Bad texture data length");
    }
  }
  // Each simultaneous view has independent samples and history textures.
  remember(u) {
    const h = this.history = this.histories[this.index] ??= {images: [], current: 0};
    const now = performance.now()/1000;
    const previous = new Float32Array(this.e.memory.buffer, this.input, UNIFORMS);
    if (h.last) previous.set(h.last);
    this.e.stage_history(this.output, UNIFORMS, this.input, h.last ? UNIFORMS : 0, now-(h.drawn ?? 0));
    h.drawn = now;
    this.device.queue.writeBuffer(this.resources[0].buffer, 0, u, 0, UNIFORMS);
    this.device.queue.writeBuffer(this.resources[0].buffer, UNIFORMS*4, u[41] ? previous : u, 0, UNIFORMS);
    h.last = u.slice(0,UNIFORMS);
    h.current ^= 1;
    this.resources[BEFORE] = h.images[h.current ^ 1]?.view;
    this.resources[AFTER] = h.images[h.current]?.view;
  }
  target(i, fmt, width, height) {
    if (i === AFTER) {
      const h = this.history;
      if (h.images[0]?.width !== width || h.images[0].height !== height) {
        for (const old of h.images) old.texture.destroy();
        h.images = [0,1].map(() => {
          const texture = this.device.createTexture({size: [width,height], format: formats[fmt],
            usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING});
          return {texture, view: texture.createView(), width, height};
        });
      }
      this.textures[AFTER] = h.images[h.current].texture;
      this.resources[BEFORE] = h.images[h.current ^ 1].view;
      this.resources[AFTER] = h.images[h.current].view;
      return;
    }
    if (i === OUTPUT) {
      if (this.canvas.width !== width) this.canvas.width = width;
      if (this.canvas.height !== height) this.canvas.height = height;
      const surface = this.context.getCurrentTexture();
      this.resources[i] = surface.createView();
      return;
    }
    const old = this.textures[i], format = formats[fmt];
    if (old?.width === width && old.height === height && old.format === format) return;
    old?.destroy();
    const t = this.textures[i] = this.device.createTexture({
      size: [width, height], format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING |
        (fmt === 2 ? GPUTextureUsage.STORAGE_BINDING : 0),
    });
    this.resources[i] = t.createView();
    this.bind.clear();
  }
  pipeline(id, compute, target, depth, translucent, motion) {
    if (!this.passes.has(id)) {
      const module = this.shader, layout = "auto";
      const over = {srcFactor: "one", dstFactor: "one-minus-src-alpha"};
      const color = !compute && {
        format: target === OUTPUT ? this.format : this.textures[target].format,
        blend: translucent ? {color:over,alpha:over} : undefined,
      };
      const p = compute ? this.device.createComputePipeline({
        layout, compute: {module, entryPoint: "cs" + id},
      }) : this.device.createRenderPipeline({
        layout, vertex: {module, entryPoint: "vs" + id},
        fragment: {module, entryPoint: "fs" + id, targets: motion ? [color,color] : [color]},
        depthStencil: depth ? {
          format: "depth32float", depthWriteEnabled: !translucent, depthCompare: "less-equal",
        } : undefined,
      });
      this.passes.set(id, p);
    }
    return this.passes.get(id);
  }
  probe(w, h, value) {
    new Float32Array(this.e.memory.buffer, this.input, 1)[0] = value;
    this.render(w,h,1,1,this.input,1);
  }
  get shadowStats() {
    const record = this.shadowRecord;
    return record ? new Float32Array(this.e.memory.buffer, record.ptr, 2) : undefined;
  }
  render(w, h, quality, density, stream, length, measure = false) {
    const {e, device, resources} = this;
    let size, record;
    if (length > 1 && this.scene && this.shadowCache !== false) {
      const scene = this.scene;
      scene.reserve("shadows", scene.size * 8);
      record = scene.shadows;
      if (this.shadowRecord !== record) new Float32Array(e.memory.buffer, record.ptr, 1)[0] = 0;
      size = e.stage_cached_plan(w, h, quality, density, stream, length,
        scene.output.ptr, scene.size, record.ptr, record.capacity / 4, this.output, 2048);
    } else size = e.stage_plan(w, h, quality, density, stream, length, this.output, 2048);
    // A failed draw or a different scene must not inherit the last depth maps.
    this.shadowRecord = null;
    if (size <= UNIFORMS || size > 2048) throw Error("Invalid GPU plan");
    const a = new Float32Array(e.memory.buffer, this.output, size);
    if (length>1 && resources[30] !== this.filters[a[30]]) {
      resources[30] = this.filters[a[30]];
      this.bind.clear();
    }
    if (length>1) {
      if (Math.max(a[29] % 32, Math.floor(a[29] / 32)) >= (this.probeCount ?? 0)) throw Error("Missing HDR probe in gpu/assets.stagepack");
      for (const id of [12,56]) {
        if (!resources[id]) {
          if (a[29]>=0) throw Error("Missing HDR probe in gpu/assets.stagepack");
          this.target(id,2,1,1);
        }
      }
    }
    this.remember(a);
    const encoder = device.createCommandEncoder();
    let pass, activeColor, activeDepth;
    const querySet = measure && this.query;
    let started = false;
    for (let i = UNIFORMS; i < size;) {
      const op = a[i++], id = a[i++], dst = a[i++], x = a[i++], y = a[i++];
      // Match the native adapter. Avoid storing and reloading tile memory
      // between draws that keep the same color and depth attachments.
      if (pass && (op !== 3 || !(y & 1) || activeColor !== dst || activeDepth !== x)) {
        pass.end();
        pass = null;
      }
      if (op === 4) {
        if (!resources[id]) {
          const length = e.stage_indices(dst, x, y, this.indices, 3072);
          if (!length) throw Error("Invalid procedural grid");
          const buffer = device.createBuffer({
            size: length * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
          });
          device.queue.writeBuffer(buffer, 0, e.memory.buffer, this.indices, length * 4);
          resources[id] = {buffer};
        }
        continue;
      }
      if (op === 1) {
        this.target(id, dst, x, y);
        continue;
      }
      const compute = op === 2, depth = !compute && x;
      const count = compute ? 0 : a[i++], instances = compute ? 0 : a[i++], n = a[i++];
      const motion = dst === 5 && length > 1;
      const pipeline = this.pipeline(id, compute, dst, depth, y & 16, motion);
      const swaps = a.subarray(i,i+n).some(b => b === BEFORE || b === AFTER);
      if (swaps || !this.bind.has(id)) {
        const entries = Array.from(a.subarray(i,i+n), binding => ({
          binding, resource: resources[binding === 2 ? dst : binding],
        }));
        this.bind.set(id, device.createBindGroup({layout: pipeline.getBindGroupLayout(0), entries}));
      }
      i += n;
      const loadOp = y & 1 ? "load" : "clear";
      activeColor = dst;
      activeDepth = depth;
      let timestampWrites;
      if (querySet && !pass) {
        if (!started) timestampWrites = { querySet, beginningOfPassWriteIndex: 0 };
        if (!compute && dst === OUTPUT) timestampWrites = { ...timestampWrites, querySet, endOfPassWriteIndex: 1 };
        started = true;
      }
      pass ??= compute ? encoder.beginComputePass({ timestampWrites }) : encoder.beginRenderPass({
        timestampWrites,
        colorAttachments: [{
          view: resources[dst], loadOp, storeOp: "store", clearValue: [0,0,0,y & 2 ? 0 : 1],
        }, ...(motion ? [{view:resources[86], loadOp, storeOp:"store", clearValue:[0,0,0,1]}] : [])],
        depthStencilAttachment: depth ? {
          view: resources[depth], depthLoadOp: y & 4 ? "load" : loadOp, depthStoreOp: "store", depthClearValue: 1,
        } : undefined,
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, this.bind.get(id));
      if (compute) pass.dispatchWorkgroups(x, y);
      else if (y & 32) this.scene.draw(pass,pipeline,id);
      else if (y & 8) {
        const {buffer} = resources[count];
        pass.setIndexBuffer(buffer, "uint32");
        pass.drawIndexed(buffer.size / 4, instances);
      } else pass.draw(count, instances);
      if (compute) {
        pass.end();
        pass = null;
      }
    }
    pass?.end();
    if (querySet) {
      encoder.resolveQuerySet(querySet, 0, 2, this.resolve, 0);
      encoder.copyBufferToBuffer(this.resolve, 0, this.readback, 0, 16);
    }
    device.queue.submit([encoder.finish()]);
    this.shadowRecord = record;
  }
  tune(load) {
    this.e.stage_budget(this.budget, load, (this.width || 0)*(this.height || 0), this.cost ?? 1);
    const result = new Float32Array(this.e.memory.buffer, this.budget, 2);
    this.level = result[0];
    this.scale = result[1];
  }
  // Read a single pair of timestamps occasionally, off the rendering path.
  // On adapters without this feature, queue completion is an upper bound.
  async elapsed(start) {
    if (this.query) {
      try {
        await this.readback.mapAsync(GPUMapMode.READ);
        const times = new BigUint64Array(this.readback.getMappedRange());
        const ms = Number(times[1] - times[0]) / 1e6;
        this.readback.unmap();
        if (ms > 0 && ms < 250) return ms;
      } catch {
        // A failed or unavailable timer should not disable adaptation.
        this.query = null;
      }
    }
    await this.device.queue.onSubmittedWorkDone();
    return performance.now() - start;
  }
  frame(now, hint = 1) {
    this.hint = hint >= .5 && hint <= 4 ? hint : 1;
    if (this.index !== 1) this.sameFrames = 0;
    this.index = 0;
    this.gap = now - this.now;
    this.now = now;
  }
  updateBudget(w, h, auto) {
    const resize = this.width !== w || this.height !== h || this.cost !== this.hint;
    if (resize || this.automatic !== auto || this.gap > 400) {
      this.width = w;
      this.height = h;
      this.cost = this.hint;
      this.tune(resize ? -1 : 0);
      this.automatic = auto;
      this.since = this.now;
      this.gaps.length = 0;
      this.samples = [];
      this.frames = 0;
    }
    if (!auto) return false;
    if (this.gap > 0 && this.gap < 250 && this.gaps.length < 256) this.gaps.push(this.gap);
    if (this.now-this.since >= 1000 && this.samples.length >= 3) {
      const median = a => a.sort((x,y) => x-y)[a.length >> 1];
      const cost = median(this.samples);
      const gap = median(this.gaps);
      // A queued frame can include the one before it. Do not step down
      // on that basis alone if the browser is already presenting at 60.
      let load = cost / (1000/60);
      if (!this.query && gap < 17.5) load = Math.min(1, load);
      this.tune(load);
      this.since = this.now;
      this.gaps.length = 0;
      this.samples = [];
    }
    return this.frames++ % 5 === 0 && !this.sample;
  }
  view(stream, a, text, scale, cacheable) {
    const auto = a[52] < 0;
    const size = n => Math.min(8192, Math.max(1, Math.round(n*scale)));
    const w = size(a[2]), h = size(a[3]);
    const first = this.index === 0;
    const measure = first && this.updateBudget(w,h,auto);
    const quality = auto ? this.level : a[52];
    const density = auto ? this.scale : this.e.stage_fixed_scale(w,h,quality);
    const outputScale = Math.min(1,density / .76);
    scale *= outputScale;
    const width = size(a[2]), height = size(a[3]);
    // The drawing buffer only persists when presented directly. Layer
    // content can change without changing the panel's placement command.
    if (!cacheable || this.canvas.width !== width || this.canvas.height !== height ||
        this.lastQuality !== quality || this.lastScale !== density) this.sameFrames = 0;
    if (cacheable) {
      if (a.length !== this.lastView.length || text.length !== this.lastText.length ||
          !a.every((v,i) => v === this.lastView[i]) || !text.every((v,i) => v === this.lastText[i])) {
        this.lastView = a.slice();
        this.lastText = text.slice();
        this.sameFrames = 0;
      }
      if (this.sameFrames >= 64) {
        this.automatic = undefined;
        this.index++;
        return;
      }
      this.sameFrames++;
    }
    this.lastQuality = quality;
    this.lastScale = density;
    const start = measure ? performance.now() : 0;
    this.render(width,height,quality,density/outputScale,stream,a.length,measure);
    this.index++;
    if (measure) {
      // A late answer belongs to the old window, even after a resize.
      const samples = this.samples;
      this.sample = this.elapsed(start).then(ms => {
        if (ms > 0 && ms < 250) samples.push(ms);
      }, () => {}).finally(() => { this.sample = null; });
    }
  }
  destroy() { this.device.destroy(); }
}
