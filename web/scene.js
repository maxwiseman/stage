// Device resources for engine/scene.blood. Mesh zero is a panel. Negative
// keys identify compiled GLB pieces. Positive keys belong to the deck.
const HEADER = 208,
  ROW = 48,
  PART = 48,
  FLAT = 1 << 24;
// Row flags in engine/scene.blood, then image flags in tools/gpu/models.py.
const NO_CAST = 1,
  BARE = 8,
  MASKED = 64,
  HILL = 128,
  OUT_WIDE = 256,
  OUT_NEAR = 512,
  OUT_FAR = 1024,
  SKY_SKIP = 8192;
const LINEAR = 32,
  MIPS = 64;
export class Scene {
  constructor(gpu) {
    this.gpu = gpu;
    this.device = gpu.device;
    this.meshes = new Map();
    this.maps = new Map();
    this.skins = [];
    this.upload(
      0,
      new Float32Array([
        -0.5, 0.5, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, -0.5, -0.5, 0, 0, 0, 0, 1, 1,
        1, 1, 1, 1, 0.5, -0.5, 0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 0.5, 0.5, 0, 1, 0,
        0, 1, 0, 1, 1, 1, 1,
      ]),
      new Uint32Array([0, 1, 2, 0, 2, 3]),
    );
    this.bitmap(0, 1, 1, new Uint8Array([255, 255, 255, 255]));
    this.bitmap(FLAT, 1, 1, new Uint8Array([128, 128, 255, 255]), LINEAR);
    this.parts = 0;
    this.length = 0;
  }
  upload(id, vertices, indices) {
    const make = (data, usage) => {
      const b = this.device.createBuffer({
        size: data.byteLength,
        usage: usage | GPUBufferUsage.COPY_DST,
      });
      this.device.queue.writeBuffer(b, 0, data);
      return b;
    };
    this.meshes.set(id, {
      vertices: make(vertices, GPUBufferUsage.STORAGE),
      indices: make(indices, GPUBufferUsage.INDEX),
      count: indices.length,
      sets: new Map(),
    });
  }
  mesh(a) {
    const [key, n, count] = a;
    if (this.meshes.has(key)) return;
    if (!n || !count || 3 + n * 6 + count !== a.length)
      throw Error("Invalid Stage mesh");
    const v = new Float32Array(n * 12);
    for (let j = 0, i = 3; j < v.length; j += 12, i += 6) {
      v[j] = a[i];
      v[j + 1] = a[i + 1];
      v[j + 2] = a[i + 2];
      v[j + 4] = a[i + 3];
      v[j + 5] = a[i + 4];
      v[j + 6] = a[i + 5];
      v.fill(1, j + 8, j + 12);
    }
    this.upload(key, v, new Uint32Array(a.subarray(3 + n * 6)));
  }
  forgetBitmap(id) {
    this.meshes.get(0).sets.delete(id);
    this.maps.get(id)?.texture.destroy();
    this.maps.delete(id);
  }
  bitmap(id, w, h, pixels, flags = 10) {
    if (id < 0) this.gpu.shadowRecord = null;
    let t = this.maps.get(id);
    if (!t || t.texture.width !== w || t.texture.height !== h) {
      if (t) this.forgetBitmap(id);
      const texture = this.device.createTexture({
        size: [w, h],
        format: flags & LINEAR ? "rgba8unorm" : "rgba8unorm-srgb",
        mipLevelCount:
          flags & MIPS ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1,
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.COPY_DST |
          GPUTextureUsage.RENDER_ATTACHMENT,
      });
      const filter = flags & 1 ? "nearest" : "linear";
      const wrap = ["repeat", "clamp-to-edge", "mirror-repeat"];
      const sampler = this.device.createSampler({
        minFilter: filter,
        magFilter: filter,
        mipmapFilter: "linear",
        maxAnisotropy: flags & MIPS && !(flags & 1) ? 8 : 1,
        addressModeU: wrap[(flags >> 1) & 3],
        addressModeV: wrap[(flags >> 3) & 3],
      });
      t = { texture, sampler, view: texture.createView() };
      this.maps.set(id, t);
    }
    if (!ArrayBuffer.isView(pixels))
      this.device.queue.copyExternalImageToTexture(
        { source: pixels },
        { texture: t.texture },
        [w, h],
      );
    else
      this.device.queue.writeTexture(
        { texture: t.texture },
        pixels,
        { bytesPerRow: w * 4 },
        [w, h],
      );
    if (flags & MIPS) this.shrink(t.texture);
  }
  // Average each level from the one before. sRGB views do this in linear light.
  shrink(texture) {
    const { device } = this,
      { format, mipLevelCount } = texture;
    const pipeline = ((this.shrinks ??= {})[format] ??=
      device.createRenderPipeline({
        layout: "auto",
        vertex: { module: this.gpu.shader, entryPoint: "vs61" },
        fragment: {
          module: this.gpu.shader,
          entryPoint: "fs61",
          targets: [{ format }],
        },
      }));
    const encoder = device.createCommandEncoder();
    const level = (baseMipLevel) =>
      texture.createView({ baseMipLevel, mipLevelCount: 1 });
    for (let i = 1; i < mipLevelCount; i++) {
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          { view: level(i), loadOp: "clear", storeOp: "store" },
        ],
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(
        0,
        device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 1, resource: this.gpu.resources[1] },
            { binding: 90, resource: level(i - 1) },
          ],
        }),
      );
      pass.draw(3);
      pass.end();
    }
    device.queue.submit([encoder.finish()]);
  }
  async load(data) {
    const meta = [];
    if (new DataView(data).getUint32(0, true) !== 0x324d4753)
      throw Error("Invalid model pack");
    let images = 0;
    for (let i = 4; i < data.byteLength;) {
      const [kind, x, y, z] = new Uint32Array(data, i, 4);
      i += 16;
      if (kind === 1) {
        // Image bytes, sampler and format flags
        const img = await createImageBitmap(
          new Blob([new Uint8Array(data, i, x)]),
          { colorSpaceConversion: "none", premultiplyAlpha: "none" },
        );
        this.bitmap(-++images, img.width, img.height, img, y);
        img.close();
        i += (x + 3) & ~3;
      } else if (kind === 2) {
        // Image numbers from one, or zero for a default
        this.skins.push([x, y, z].map((n, k) => (n ? -n : k === 1 ? FLAT : 0)));
      } else if (kind === 3) {
        // Bytes of vertices and indices
        const row = new Float32Array(data, i, PART);
        meta.push(...row);
        i += PART * 4;
        this.upload(
          row[2],
          new Float32Array(data, i, x / 4),
          new Uint32Array(data, i + x, y / 4),
        );
        i += x + y;
      } else throw Error("Invalid model pack");
    }
    this.parts = this.reserve("catalog", meta.length * 4);
    this.length = meta.length;
    new Float32Array(this.gpu.e.memory.buffer, this.parts, this.length).set(
      meta,
    );
  }
  reserve(key, n) {
    if (!this[key] || this[key].capacity < n) {
      const capacity = Math.max(1024, 2 ** Math.ceil(Math.log2(n || 1)));
      const ptr = this.gpu.e.blood_alloc(capacity, 16) >>> 0;
      if (!ptr) throw Error("Out of scene memory");
      this[key] = { capacity, ptr };
    }
    return this[key].ptr;
  }
  paint(words, text, scale, direct, panels) {
    const { e, resources, bind } = this.gpu;
    const stream = this.reserve("stream", words.byteLength);
    const strings = this.reserve("strings", text.byteLength);
    this.reserve("output", (HEADER + 2048 * ROW) * 4);
    new Float32Array(e.memory.buffer, stream, words.length).set(words);
    new Uint8Array(e.memory.buffer, strings, text.length).set(text);
    let size;
    for (;;) {
      const key = "poses" + this.gpu.index;
      const previous = this.reserve(key, (1 + 13 * Math.floor((this.output.capacity / 4 - HEADER) / ROW)) * 4);
      size = e.stage_scene(
        stream,
        words.length,
        strings,
        text.length,
        this.parts,
        this.length,
        0,
        0,
        previous,
        this[key].capacity / 4,
        this.output.ptr,
        this.output.capacity / 4,
      );
      if (!size) throw Error("Invalid scene command");
      if (size * 4 <= this.output.capacity) break;
      this.reserve("output", size * 4);
    }
    this.physical = words[56] >= 0;
    const data = new Float32Array(e.memory.buffer, this.output.ptr, size);
    if (data[62])
      throw Error("Missing model or part (" + data[62] + " placements)");
    if (!resources[80] || resources[80].buffer.size < size * 4) {
      resources[80]?.buffer.destroy();
      resources[80] = {
        buffer: this.device.createBuffer({
          size: this.output.capacity,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        }),
      };
      bind.clear();
    }
    this.device.queue.writeBuffer(resources[80].buffer, 0, data);
    this.size = size;
    this.gpu.view(stream, words, text, scale, direct && !panels);
  }
  // The same choice as scene.inc makes for each pass.
  skips(id, rows, at, real) {
    const flags = rows[at + 19],
      masked = real && (flags & MASKED) !== 0;
    if (id === 48) return flags & (NO_CAST | OUT_WIDE) || masked;
    if (id === 54) return flags & (NO_CAST | OUT_NEAR) || masked;
    if (id === 60) return flags & (NO_CAST | OUT_FAR) || masked;
    if (id === 59) return flags & (NO_CAST | OUT_WIDE) || !masked;
    if (id === 62) return flags & (NO_CAST | OUT_NEAR) || !masked;
    if (id === 63) return flags & (NO_CAST | OUT_FAR) || !masked;
    if (id >= 75 && id <= 79) return flags & (NO_CAST | SKY_SKIP);
    if (id === 49 || id === 64) return !(flags & BARE);
    if (id === 69) return !(flags & HILL);
    if (id === 70) return !!rows[at + 27];
    return rows[at + 26] || rows[at + 27] !== (id === 53 || id === 58 ? 1 : id === 81 || id === 82 ? 2 : 0);
  }
  draw(pass, pipeline, id) {
    const rows = new Float32Array(
      this.gpu.e.memory.buffer,
      this.output.ptr,
      this.size,
    );
    for (let i = HEADER; i < rows.length;) {
      const start = i,
        flags = rows[i + 19],
        key = rows[i + 24],
        image = rows[i + 25],
        hidden = rows[i + 26],
        blend = rows[i + 27];
      do {
        i += ROW;
      } while (
        i < rows.length &&
        rows[i + 19] === flags &&
        rows[i + 24] === key &&
        rows[i + 25] === image &&
        rows[i + 26] === hidden &&
        rows[i + 27] === blend
      );
      if (this.skips(id, rows, start, this.physical)) continue;
      const m = this.meshes.get(key);
      if (!m) throw Error("Missing mesh " + key);
      if (!m.sets.has(image)) m.sets.set(image, []);
      const sets = m.sets.get(image);
      if (!sets[id]) {
        const entries = [{ binding: 0, resource: { buffer: m.vertices } }];
        // Panels own a single image. Model parts refer to a set of maps.
        const count = [51, 53, 59, 62, 63, 70, 75, 76, 77, 78, 79].includes(id) ? 3 : id === 57 || id === 58 || id === 81 ? 5 : 1;
        if (count > 1) {
          const names = image < 0 ? this.skins[-image - 1] : [image, FLAT, 0];
          const maps = names?.map((n) => this.maps.get(n));
          if (!maps?.every(Boolean))
            throw Error("Missing panel or texture " + image);
          const main = names[0] ? maps[0] : names[1] !== FLAT ? maps[1] : maps[2];
          entries.push(
            { binding: 1, resource: maps[0].view },
            { binding: 2, resource: main.sampler },
            { binding: 3, resource: maps[1].view },
            { binding: 4, resource: maps[2].view },
          );
          entries.length = count;
        }
        sets[id] = this.device.createBindGroup({
          layout: pipeline.getBindGroupLayout(1),
          entries,
        });
      }
      pass.setBindGroup(1, sets[id]);
      pass.setIndexBuffer(m.indices, "uint32");
      pass.drawIndexed(
        m.count,
        (i - start) / ROW,
        0,
        0,
        (start - HEADER) / ROW,
      );
    }
  }
}
