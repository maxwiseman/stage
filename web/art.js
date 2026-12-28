import { canvasPlan } from "./engine.js";
import { OP } from "./wire.js";
import { Effects } from "./shader.js";
const color = (a, i) =>
  "rgba(" +
  [a[i] * 255, a[i + 1] * 255, a[i + 2] * 255, a[i + 3]].join(",") +
  ")";
const make = (w, h) =>
  Object.assign(document.createElement("canvas"), { width: w, height: h });
const family = (name) =>
  ({
    "": "system-ui,sans-serif",
    serif: "Georgia,serif",
    rounded: 'ui-rounded,"Avenir Next",system-ui',
    mono: "monospace",
  })[name] || JSON.stringify(name) + ",system-ui";
function lines(c, words, face, size, weight, width, tracking) {
  c.font = weight + " " + size + "px " + family(face);
  c.letterSpacing = size * tracking + "px";
  const all = [];
  for (const line of words.split("\n")) {
    if (!width) {
      all.push(line);
      continue;
    }
    let row = "";
    for (const word of line.split(" ")) {
      const next = row ? row + " " + word : word;
      if (row && c.measureText(next).width > width) {
        all.push(row);
        row = word;
      } else row = next;
    }
    all.push(row);
  }
  return all;
}
const ruler = make(1, 1).getContext("2d");
export function measure(a, str) {
  const rows = lines(ruler, str(a, 6), str(a, 8), a[1], a[2], a[3], a[5]);
  return [
    Math.max(...rows.map((r) => ruler.measureText(r).width)),
    rows.length * a[1] * a[4],
  ];
}
function rounded(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.max(0, r));
}
// The canvas plan has already resolved overlapping panels for this control.
function control(a, str) {
  const [id, kind, x, y, w, h, value, min, max] = a;
  const c = { id, kind, x, y, w, h, value, min, max };
  c.disabled = a[17] > 0.5;
  c.label = str(a, 9);
  c.symbol = str(a, 11);
  if (a[16] > 0) {
    c.tint = color(a, 13);
    // White words, unless the tint is too light to carry them.
    c.ink = 0.3 * a[13] + 0.59 * a[14] + 0.11 * a[15] > 0.72 ? "#111" : "#fff";
  }
  return c;
}

export function renderer(show) {
  const canvas = document.querySelector("#art"),
    over = document.querySelector("#over");
  const masks = new Map(),
    layers = new Map(),
    labels = new Map();
  let effects,
    background,
    nextLabel = 0x1000000;
  // Glass and controls show what is behind them, so each is light or dark to suit. On a panel that is the panel's to
  // say. A control straight on the picture goes by how bright the picture is there, looked at twice a second.
  const eye = make(96, 54).getContext("2d", { willReadFrequently: true });
  let dim = null, // not known yet
    looked = -Infinity,
    misses = 0,
    bare = [],
    covered = false;
  // Read the current canvas before the browser presents it.
  function look() {
    const now = performance.now();
    if (now - looked < 500) return;
    looked = now;
    judge();
  }
  function judge() {
    if (!bare.length) return;
    eye.clearRect(0, 0, 96, 54);
    const scene = background;
    if (scene) {
      eye.drawImage(scene, 0, 0, 96, 54);
      if (!eye.getImageData(48, 27, 1, 1).data[3] && ++misses < 30) {
        looked = -Infinity;
        return;
      }
    }
    misses = 0;
    eye.drawImage(canvas, 0, 0, 96, 54);
    let light = 0,
      area = 0;
    for (const { x, y, w, h } of bare) {
      const x0 = Math.min(95, Math.max(0, Math.floor(x / 20))),
        y0 = Math.min(53, Math.max(0, Math.floor(y / 20)));
      const px = eye.getImageData(
        x0,
        y0,
        Math.max(1, Math.min(96 - x0, Math.ceil(w / 20))),
        Math.max(1, Math.min(54 - y0, Math.ceil(h / 20))),
      ).data;
      for (let i = 0; i < px.length; i += 4) {
        light += (0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]) / 255;
        area++;
      }
    }
    // Once chosen it takes a clear change to switch, so a passing cloud does not make the controls blink.
    dim = light / area < 0.44 + (dim === null ? 0 : dim ? 0.08 : -0.08);
  }
  function bitmap(scene, id, layer) {
    scene.bitmap(id, layer.width, layer.height, layer);
  }
  function type3(scene, a, str) {
    const words = str(a, 23),
      font = str(a, 25),
      key = JSON.stringify([words, font, a[21], color(a, 12)]);
    if (!labels.has(key)) {
      const id = nextLabel;
      nextLabel += 2;
      const tmp = make(1, 256),
        ctx = tmp.getContext("2d");
      const face = a[21] + " 192px " + family(font);
      ctx.font = face;
      tmp.width = Math.ceil(ctx.measureText(words).width) + 8;
      ctx.font = face;
      ctx.fillStyle = color(a, 12);
      ctx.fillText(words, 4, 196);
      bitmap(scene, id, tmp);
      labels.set(key, { id, w: tmp.width / 192 });
    }
    const label = labels.get(key);
    labels.delete(key);
    labels.set(key, label);
    const { id, w } = label;
    const row = new Float32Array([OP.PANEL, 15, ...a.subarray(0, 12), id, 1, 1]);
    for (let i = 0; i < 3; i++) {
      row[11 + i] +=
        (row[2 + i] * (1 - a[22]) * w) / 2 + (row[5 + i] * 68) / 192;
      row[2 + i] *= w;
      row[5 + i] *= 256 / 192;
    }
    return row;
  }
  function reset() {
    nextLabel = 0x1000000;
    labels.clear();
    layers.clear();
    masks.clear();
  }
  function draw(deck, { ops, str, words, text }, images, gpu) {
    const plan = canvasPlan(words);
    // A single opaque, full-bleed world can present directly below the
    // native-resolution art canvas. Partial views obey drawing order and clips.
    let direct = false;
    let scale = 1;
    if (gpu) {
      const views = ops.filter(([op]) => op === OP.SCENE);
      const first = ops.find(([op]) => op >= OP.RECT && op < OP.BODY);
      if (views.length === 1 && first?.[0] === OP.SCENE) {
        const a = first[1];
        direct =
          !a[0] &&
          !a[1] &&
          a[2] === 1920 &&
          a[3] === 1080 &&
          !a[4] &&
          a[5] === 1;
      }
      // Direct scenes can reconstruct into every display pixel. A scene
      // copied into the 2D canvas only needs that canvas's resolution.
      scale = Math.min(
        direct ? 8192 / 1920 : 1,
        (canvas.clientWidth * devicePixelRatio) / 1920,
      );
      const hint = ops[0]?.[0] === OP.RENDER_COST ? ops[0][1][0] : 1;
      gpu.frame(performance.now(), hint);
    }
    const surface = direct ? gpu.canvas : null;
    if (surface !== background) {
      background?.remove();
      if (surface) canvas.before(surface);
      background = surface;
    }
    let c = canvas.getContext("2d");
    c.clearRect(0, 0, 1920, 1080);
    const stack = [],
      declared = [],
      glass = [],
      panels = new Set();

    for (const [op, a] of ops) {
      if (op === OP.META || op === OP.MEASURE || op === OP.RENDER_COST || (op >= OP.BODY && op <= OP.RAIL)) continue;
      const i = (a.byteOffset - words.byteOffset) / Float32Array.BYTES_PER_ELEMENT - 2;
      if (op === OP.CONTROL) {
        const item = control(a, str);
        item.bare = plan[i] === 0;
        if (!item.bare) item.dark = words[i + plan[i] + 2 + 11] > 0.5;
        declared.push(item);
        continue;
      }
      // Glass is a real element over the picture, and what the deck draws on it goes on a canvas above that. Inside
      // a layer it is part of a picture, so it is drawn flat like everything else there.
      if (op === OP.GLASS && c === canvas.getContext("2d")) {
        const [id, x, y, w, h] = a;
        glass.push({
          id,
          x,
          y,
          w,
          h,
          radius: plan[i + 1],
          clear: a[10] > 0.5,
          dark: a[11] > 0.5,
          ...(a[9] > 0 && { tint: color(a, 6) }),
        });
        stack.push(c);
        c = over.getContext("2d");
        if (glass.length === 1) c.clearRect(0, 0, 1920, 1080);
        continue;
      }
      if (op === OP.GLASS_END) {
        if (c === over.getContext("2d")) c = stack.pop();
        continue;
      }
      if (op === OP.SCENE) {
        const scene = gpu.scene;
        const start = i + 2, stop = i + plan[i];
        let modified;
        // Keep the raw offsets intact when replacing text with a bitmap.
        for (let j = start + a.length; j < stop; j += 2 + words[j + 1]) {
          const kind = words[j], n = words[j + 1];
          if (kind !== OP.MESHDATA && kind !== OP.TEXT3 && kind !== OP.PANEL) continue;
          const row = words.subarray(j + 2, j + 2 + n);
          if (kind === OP.MESHDATA) {
            scene.mesh(row);
            deck.meshes.add(row[0]);
          } else if (kind === OP.TEXT3) {
            modified ??= [];
            modified.push([j - start, type3(scene, row, str)]);
          } else if (!panels.has(row[12]) && layers.has(row[12])) {
            panels.add(row[12]);
            bitmap(scene, row[12], layers.get(row[12]));
          }
        }
        if (a[2] <= 0 || a[3] <= 0 || a[5] <= 0) continue;
        const stream = modified
          ? words.slice(start, stop)
          : words.subarray(start, stop);
        for (const [at, row] of modified ?? []) {
          stream.set(row, at);
          stream.set([0, 10], at + 17);
        }
        gpu.view(stream, text, scale, direct && !panels.size);
        if (direct) continue;
        c.save();
        rounded(c, ...a.subarray(0, 4), plan[i + 1]);
        c.clip();
        c.globalAlpha *= plan[i + 2];
        c.drawImage(gpu.canvas, ...a.subarray(0, 4));
        c.restore();
        continue;
      }
      if (op >= OP.SCENE && op < OP.LAYER_BEGIN) continue;
      if (op === OP.LAYER_BEGIN) {
        let layer = layers.get(a[0]);
        if (
          !layer ||
          layer.width !== Math.floor(a[1]) ||
          layer.height !== Math.floor(a[2])
        ) {
          layer = make(a[1], a[2]);
          layers.set(a[0], layer);
        }
        stack.push(c);
        c = layer.getContext("2d");
        c.clearRect(0, 0, layer.width, layer.height);
        continue;
      }
      if (op === OP.LAYER_END) {
        c = stack.pop();
        continue;
      }
      if (op === OP.CLIP) {
        c.save();
        c.beginPath();
        c.rect(...a);
        c.clip();
        continue;
      }
      if (op === OP.UNCLIP) {
        c.restore();
        continue;
      }
      c.save();
      c.lineCap = "round";
      if (op === OP.GLASS) {
        rounded(c, ...a.subarray(1, 5), plan[i + 1]);
        c.fillStyle = a[11] ? "rgba(10,20,36,.8)" : "rgba(255,255,255,.84)";
        c.fill();
        c.fillStyle = color(a, 6);
        c.fill();
        c.strokeStyle = "#ffffff77";
        c.lineWidth = 2;
        c.stroke();
      } else if (op === OP.LINE) {
        c.beginPath();
        c.moveTo(a[0], a[1]);
        c.lineTo(a[2], a[3]);
        c.strokeStyle = color(a, 5);
        c.lineWidth = a[4];
        c.stroke();
      } else if (op === OP.TRI) {
        c.beginPath();
        c.moveTo(a[0], a[1]);
        c.lineTo(a[2], a[3]);
        c.lineTo(a[4], a[5]);
        c.closePath();
        c.fillStyle = color(a, 6);
        c.fill();
      } else {
        c.transform(...a.subarray(0, 6));
        const w = a[6],
          h = a[7];
        if (op === OP.RECT) {
          c.beginPath();
          c.roundRect(-w / 2, -h / 2, w, h, plan[i]);
          const dx = plan[i + 1], dy = plan[i + 2];
          if (dx || dy) {
            const gradient = c.createLinearGradient(-dx, -dy, dx, dy);
            gradient.addColorStop(0, color(a, 9));
            gradient.addColorStop(1, color(a, 13));
            c.fillStyle = gradient;
          } else c.fillStyle = color(a, 9);
          if (a[23]) c.filter = "blur(" + a[23] * 0.5 + "px)";
          c.fill();
          if (plan[i + 3] > 0) {
            if (a[23]) c.filter = "none";
            const bw = plan[i + 4], bh = plan[i + 5];
            rounded(c, -bw / 2, -bh / 2, bw, bh, plan[i + 6]);
            c.strokeStyle = color(a, 19);
            c.lineWidth = plan[i + 3];
            c.stroke();
          }
        } else if (op === OP.ARC) {
          c.beginPath();
          c.arc(0, 0, plan[i], plan[i + 1], plan[i + 1] + plan[i + 2]);
          c.strokeStyle = color(a, 10);
          c.lineWidth = h;
          c.stroke();
        } else if (op === OP.TEXT) {
          const rows = lines(c, str(a, 16), str(a, 18), w, h, a[9], a[11]);
          c.textAlign = ["left", "center", "right"][a[8]];
          c.fillStyle = color(a, 12);
          const dy = w * a[10],
            y = [0.81 * w, 0.345 * w - ((rows.length - 1) * dy) / 2, 0][a[20]];
          rows.forEach((line, j) => c.fillText(line, 0, y + j * dy));
        } else if (op === OP.SYMBOL) {
          const glyph =
            { heart: "♡", "heart.fill": "♥", eye: "◉", checkmark: "✓" }[
              str(a, 12)
            ] || "●";
          c.font = h + " " + w + "px system-ui";
          c.fillStyle = color(a, 8);
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(glyph, 0, 0);
        } else if (op === OP.IMAGE || op === OP.LAYER) {
          const img = op === OP.IMAGE ? images[str(a, 11)] : layers.get(a[10]);
          if (img) {
            let width = w, height = h;
            if (op === OP.IMAGE && a[10]) {
              const k = Math.min(w / img.width, h / img.height);
              width = img.width * k;
              height = img.height * k;
            }
            rounded(c, -width / 2, -height / 2, width, height, plan[i]);
            c.clip();
            c.globalAlpha = plan[i + 1];
            c.drawImage(img, -width / 2, -height / 2, width, height);
          }
        } else if (op === OP.SHADER) {
          effects ??= new Effects();
          effects.draw(c, a, str(a, 8), layers);
        } else if (op === OP.MASK) {
          const path = str(a, 12),
            img = images[path],
            ink = color(a, 8);
          let mask = masks.get(path);
          if (!mask) {
            const tmp = document.createElement("canvas");
            tmp.width = img.width;
            tmp.height = img.height;
            mask = { tmp, ctx: tmp.getContext("2d") };
            masks.set(path, mask);
          }
          if (mask.ink !== ink) {
            const mc = mask.ctx;
            mc.globalCompositeOperation = "copy";
            mc.drawImage(img, 0, 0);
            mc.globalCompositeOperation = "source-in";
            mc.fillStyle = ink;
            mc.fillRect(0, 0, img.width, img.height);
            mask.ink = ink;
          }
          c.drawImage(mask.tmp, -w / 2, -h / 2, w, h);
        } else throw Error("Unknown command " + op);
      }
      c.restore();
    }
    // The words on the glass come and go with it, at the pace web/controls fades it.
    if (covered !== glass.length > 0) {
      covered = !covered;
      over.animate({ opacity: covered ? [0, 1] : [1, 0] }, covered ? 280 : 180);
      over.style.opacity = +covered;
    }
    // Limit the cache for slides with a changing numeric 3D label. Only
    // recycle after all cameras have submitted their draws.
    while (gpu && labels.size > 64) {
      const key = labels.keys().next().value;
      gpu.scene.forgetBitmap(labels.get(key).id);
      labels.delete(key);
    }
    if (!bare.length) looked = -Infinity;
    bare = declared.filter((it) => it.bare);
    if (bare.length) look();
    for (const it of bare) it.dark = dim;
    show(
      declared.filter((it) => it.dark !== null),
      glass,
    );
  }
  // Compile effects and check referenced files before changing the visible canvases.
  function validate({ ops, str, words }, images, models, gpu) {
    canvasPlan(words);
    for (const [op, a] of ops) {
      if (op === OP.SHADER) {
        effects ??= new Effects();
        const source = str(a, 8);
        if (!effects.programs.has(source)) effects.compile(source);
      }
      if (op === OP.IMAGE || op === OP.MASK) {
        const path = str(a, op === OP.IMAGE ? 11 : 12);
        if (!images[path]) throw Error("Missing image: " + path);
      }
      if (op === OP.MODEL && !models.has(str(a, 19)))
        throw Error("Missing model: " + str(a, 19));
    }
  }
  return { draw, reset, validate };
}
