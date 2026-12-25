// Device resources for engine/scene.blood. Mesh zero is a panel. Negative
// keys identify compiled GLB pieces. Positive keys belong to the deck.
const HEADER = 208,
  ROW = 40,
  PART = 44;
export class Scene {
  constructor(gpu) {
    this.gpu = gpu;
    this.device = gpu.device;
    this.meshes = new Map();
    this.maps = new Map();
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
    let t = this.maps.get(id);
    if (!t || t.texture.width !== w || t.texture.height !== h) {
      if (t) this.forgetBitmap(id);
      const texture = this.device.createTexture({
        size: [w, h],
        format: "rgba8unorm-srgb",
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
  }
  async load(data) {
    const meta = [];
    if (new DataView(data).getUint32(0, true) !== 0x314d4753)
      throw Error("Invalid model pack");
    for (let i = 4; i < data.byteLength;) {
      const [nv, ni, n, flags] = new Uint32Array(data, i, 4);
      const row = new Float32Array(data, i + 16, PART);
      meta.push(...row);
      i += (4 + PART) * 4;
      this.upload(
        row[2],
        new Float32Array(data, i, nv / 4),
        new Uint32Array(data, i + nv, ni / 4),
      );
      i += nv + ni;
      if (n) {
        const img = await createImageBitmap(
          new Blob([new Uint8Array(data, i, n)]),
        );
        this.bitmap(row[3], img.width, img.height, img, flags);
        img.close();
        i += (n + 3) & ~3;
      }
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
      if (
        id === 48 || id === 54
          ? flags & 1
          : id === 49
            ? !(flags & 8)
            : hidden || (id === 53) !== !!blend
      )
        continue;
      const m = this.meshes.get(key);
      if (!m) throw Error("Missing mesh " + key);
      if (!m.sets.has(image)) m.sets.set(image, []);
      const sets = m.sets.get(image);
      if (!sets[id]) {
        const entries = [{ binding: 0, resource: { buffer: m.vertices } }];
        if (id > 49 && id !== 54) {
          const t = this.maps.get(image);
          if (!t) throw Error("Missing panel or texture " + image);
          entries.push(
            { binding: 1, resource: t.view },
            { binding: 2, resource: t.sampler },
          );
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
