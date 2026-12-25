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
function widget(ui, controls, pending, a, label) {
  const [id, kind, x, y, w, h, value, min, max] = a,
    tint = color(a, 13);
  let el = controls.get(id);
  if (el && +el.dataset.kind !== kind) {
    el.remove();
    el = null;
  }
  if (!el) {
    el = document.createElement(
      kind === 2 || kind === 4 ? "input" : kind === 3 ? "select" : "button",
    );
    el.dataset.kind = kind;
    controls.set(id, el);
    ui.append(el);
    if (kind === 2) {
      el.type = "range";
      el.step = "any";
      el.oninput = () => pending.set(id, el.valueAsNumber);
    } else if (kind === 4) {
      el.type = "checkbox";
      el.onchange = () => pending.set(id, +el.checked);
    } else if (kind === 3) {
      el.onchange = () => pending.set(id, el.selectedIndex);
    } else el.onclick = () => pending.set(id, 1);
  }
  Object.assign(el.style, {
    left: x / 19.2 + "%",
    top: y / 10.8 + "%",
    width: w / 19.2 + "%",
    height: h / 10.8 + "%",
  });
  if (kind === 1 && a[16]) el.style.background = tint;
  if (a[16]) el.style.accentColor = tint;
  if (el.disabled !== !!a[17]) el.disabled = !!a[17];
  if ((kind === 2 || kind === 4) && el.dataset.label !== label) {
    el.dataset.label = label;
    el.setAttribute("aria-label", label);
  }
  if (kind === 2) {
    if (el.min !== String(min)) el.min = min;
    if (el.max !== String(max)) el.max = max;
    if (el.valueAsNumber !== value && !el.matches(":active")) el.value = value;
  } else if (kind === 4) {
    if (el.checked !== (value > 0.5)) el.checked = value > 0.5;
  } else if (kind === 3) {
    if (el.dataset.label !== label) {
      el.dataset.label = label;
      el.replaceChildren(...label.split("\n").map((s) => new Option(s)));
    }
    if (el.selectedIndex !== value) el.selectedIndex = value;
  } else if (el.textContent !== label) el.textContent = label;
}

export function renderer(engine, events) {
  const canvas = document.querySelector("#art"),
    ui = document.querySelector("#ui"),
    world = document.querySelector("#world");
  const masks = new Map(),
    controls = new Map(),
    layers = new Map(),
    labels = new Map();
  let effects, background;
  function bitmap(id, layer) {
    engine.bitmap(
      id,
      layer.width,
      layer.height,
      layer.getContext("2d").getImageData(0, 0, layer.width, layer.height).data,
    );
  }
  function type3(a, str) {
    const words = str(a, 23),
      font = str(a, 25),
      key = JSON.stringify([words, font, a[21], color(a, 12)]);
    if (!labels.has(key)) {
      const id = 0x1000000 + labels.size * 2;
      const tmp = make(1, 256),
        ctx = tmp.getContext("2d");
      const face = a[21] + " 192px " + family(font);
      ctx.font = face;
      tmp.width = Math.ceil(ctx.measureText(words).width) + 8;
      ctx.font = face;
      ctx.fillStyle = color(a, 12);
      ctx.fillText(words, 4, 196);
      bitmap(id, tmp);
      labels.set(key, { id, w: tmp.width / 192 });
    }
    const { id, w } = labels.get(key);
    const row = new Float32Array([35, 15, ...a.subarray(0, 12), id, 1, 1]);
    for (let i = 0; i < 3; i++) {
      row[11 + i] +=
        (row[2 + i] * (1 - a[22]) * w) / 2 + (row[5 + i] * 68) / 192;
      row[2 + i] *= w;
      row[5 + i] *= 256 / 192;
    }
    return row;
  }
  function reset() {
    labels.clear();
    layers.clear();
    masks.clear();
  }
  function draw(deck, { ops, str, words, text }, images, gpu) {
    // A single opaque, full-bleed world can present directly below the
    // native-resolution art canvas. Partial views obey drawing order and clips.
    let direct = false;
    let scale = 1;
    if (gpu) {
      const views = ops.filter(([op]) => op === 39 || op === 30);
      const first = ops.find(([op]) => op >= 10 && op < 60);
      if (views.length === 1 && first?.[0] === 39) {
        const a = first[1];
        direct = !a[0] && !a[1] && a[2] === 1920 && a[3] === 1080 && !a[4] && a[5] === 1;
      }
      // Direct scenes can reconstruct into every display pixel. A scene
      // copied into the 2D canvas only needs that canvas's resolution.
      scale = Math.min(direct ? 8192/1920 : 1,canvas.clientWidth*devicePixelRatio/1920);
      const hint = ops[0]?.[0] === 3 ? ops[0][1][0] : 1;
      gpu.frame(performance.now(),hint);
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
      active = new Set(),
      panels = new Set();
    let hasScene = false,
      modified = null;
    for (const [op, a] of ops) {
      if (op === 1 || op === 2 || op === 3 || op === 52 || (op >= 60 && op <= 62)) continue;
      if (op === 50) {
        active.add(a[0]);
        widget(ui, controls, events, a, str(a, 9));
        continue;
      }
      if (op === 33) {
        engine.mesh(a);
        deck.meshes.add(a[0]);
        continue;
      }
      if (op === 30) {
        hasScene = true;
        c.save();
        rounded(c, ...a.subarray(0, 5));
        c.clip();
        c.clearRect(0, 0, 1920, 1080);
        c.restore();
        continue;
      }
      if (op === 34) {
        // Replace text with a transparent world-space panel, padding the command
        // to keep all subsequent offsets stable.
        modified ??= words.slice();
        const at = (a.byteOffset - words.byteOffset) / 4 - 2;
        modified.set(type3(a, str), at);
        modified.set([0, 10], at + 17);
        continue;
      }
      if (op === 35 && !panels.has(a[12]) && layers.has(a[12])) {
        panels.add(a[12]);
        bitmap(a[12], layers.get(a[12]));
      }
      if (op === 39) {
        if (!gpu) throw Error("List coast in the deck's environments file");
        if (a[2] <= 0 || a[3] <= 0 || a[5] <= 0) continue;
        gpu.view(a,scale,direct);
        if (!direct) {
          c.save();
          rounded(c,...a.subarray(0,5));
          c.clip();
          c.globalAlpha *= a[5];
          c.drawImage(gpu.canvas,...a.subarray(0,4));
          c.restore();
        }
        continue;
      }
      if (op >= 30 && op < 40) continue;
      if (op === 40) {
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
      if (op === 41) {
        c = stack.pop();
        continue;
      }
      if (op === 20) {
        c.save();
        c.beginPath();
        c.rect(...a);
        c.clip();
        continue;
      }
      if (op === 21) {
        c.restore();
        continue;
      }
      c.save();
      c.lineCap = "round";
      if (op === 51) {
        rounded(c, ...a.subarray(1, 6));
        c.fillStyle = a[11] ? "rgba(10,20,36,.8)" : "rgba(255,255,255,.84)";
        c.fill();
        c.fillStyle = color(a, 6);
        c.fill();
        c.strokeStyle = "#ffffff77";
        c.lineWidth = 2;
        c.stroke();
      } else if (op === 12) {
        c.beginPath();
        c.moveTo(a[0], a[1]);
        c.lineTo(a[2], a[3]);
        c.strokeStyle = color(a, 5);
        c.lineWidth = a[4];
        c.stroke();
      } else if (op === 13) {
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
        if (op === 10) {
          c.beginPath();
          c.roundRect(-w / 2, -h / 2, w, h, a[8]);
          const ca = Math.cos(a[17]),
            sa = Math.sin(a[17]),
            d = (Math.abs(ca * w) + Math.abs(sa * h)) * 0.5;
          const gradient = c.createLinearGradient(
            -ca * d,
            -sa * d,
            ca * d,
            sa * d,
          );
          gradient.addColorStop(0, color(a, 9));
          gradient.addColorStop(1, color(a, 13));
          c.fillStyle = gradient;
          if (a[23]) c.filter = "blur(" + a[23] * 0.5 + "px)";
          c.fill();
          if (a[18]) {
            c.strokeStyle = color(a, 19);
            c.lineWidth = a[18];
            c.stroke();
          }
        } else if (op === 11) {
          c.beginPath();
          c.arc(0, 0, w - h / 2, a[8] - Math.PI / 2, a[8] + a[9] - Math.PI / 2);
          c.strokeStyle = color(a, 10);
          c.lineWidth = h;
          c.stroke();
        } else if (op === 14) {
          const rows = lines(c, str(a, 16), str(a, 18), w, h, a[9], a[11]);
          c.textAlign = ["left", "center", "right"][a[8]];
          c.fillStyle = color(a, 12);
          const dy = w * a[10],
            y = [0.81 * w, 0.345 * w - ((rows.length - 1) * dy) / 2, 0][a[20]];
          rows.forEach((line, j) => c.fillText(line, 0, y + j * dy));
        } else if (op === 15) {
          const glyph =
            { heart: "♡", "heart.fill": "♥", eye: "◉", checkmark: "✓" }[
              str(a, 12)
            ] || "●";
          c.font = h + " " + w + "px system-ui";
          c.fillStyle = color(a, 8);
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(glyph, 0, 0);
        } else if (op === 16 || op === 17) {
          const img = op === 16 ? images[str(a, 11)] : layers.get(a[10]);
          if (img) {
            rounded(c, -w / 2, -h / 2, w, h, a[8]);
            c.clip();
            c.globalAlpha = a[9];
            if (op === 16 && a[10]) {
              const k = Math.min(w / img.width, h / img.height);
              c.drawImage(
                img,
                (-img.width * k) / 2,
                (-img.height * k) / 2,
                img.width * k,
                img.height * k,
              );
            } else c.drawImage(img, -w / 2, -h / 2, w, h);
          }
        } else if (op === 18) {
          effects ??= new Effects();
          effects.draw(c, a, str(a, 8), layers);
        } else if (op === 19) {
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
    for (const [id, el] of controls)
      if (!active.has(id)) {
        el.remove();
        controls.delete(id);
      }

    if (world.hidden === hasScene) world.hidden = !hasScene;
    if (hasScene) engine.present(modified ?? words, text);
  }
  // Compile effects and check referenced files before changing the visible canvases.
  function validate({ ops, str }, images, models, gpu) {
    for (const [op, a] of ops) {
      if (op === 18) {
        effects ??= new Effects();
        const source = str(a, 8);
        if (!effects.programs.has(source)) effects.compile(source);
      }
      if (op === 16 || op === 19) {
        const path = str(a, op === 16 ? 11 : 12);
        if (!images[path]) throw Error("Missing image: " + path);
      }
      if (op === 39 && (!gpu || a.length !== 29 || a[6] !== 1))
        throw Error("Missing or invalid coast environment");
      if (op === 37 && !models.has(str(a, 19)))
        throw Error("Missing model: " + str(a, 19));
    }
  }
  return { draw, reset, validate };
}
