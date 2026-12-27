"use strict";

/* ---------- Options: add an entry and its control appears ---------- */

// puffs: [x1, y1, x2, y2, radius]. text: where the engraving goes. hook: x of the hardware.
const SHAPES = {
  cloud: {
    label: "Cloud", join: 0.1, membrane: 0.42, dome: 1.0, hook: 0.04,
    puffs: [[-0.72, -0.14, -0.72, -0.14, 0.38], [-0.46, 0.24, -0.46, 0.24, 0.36], [0.05, 0.38, 0.05, 0.38, 0.5], [0.58, 0.2, 0.58, 0.2, 0.38], [0.82, -0.18, 0.82, -0.18, 0.35], [0.32, -0.36, 0.32, -0.36, 0.44], [-0.28, -0.38, -0.28, -0.38, 0.42], [-0.3, -0.06, 0.38, -0.06, 0.36]],
    text: { x: 0.03, y: -0.05, w: 1.4, h: 0.62 },
  },
  ghost: {
    label: "Ghost", join: 0.22, membrane: 0.8, dome: 0.25, hook: 0,
    puffs: [[0, 0.34, 0, -0.3, 0.66], [-0.5, -0.72, -0.5, -0.4, 0.27], [0.02, -0.84, 0, -0.4, 0.26], [0.52, -0.7, 0.5, -0.4, 0.27], [-0.72, -0.06, -0.86, -0.2, 0.17], [0.7, 0.1, 0.9, 0.3, 0.18]],
    eyes: [[-0.2, 0.46], [0.22, 0.48]],
    text: { x: 0, y: -0.16, w: 1.08, h: 0.52 },
  },
  burst: {
    label: "Burst", join: 0.2, membrane: 0.75, dome: 0.4, hook: 0.04,
    puffs: [[0, 0, 0.04, 0.78, 0.27], [0, 0, 0.8, 0.3, 0.27], [0, 0, 0.58, -0.7, 0.29], [0, 0, -0.5, -0.74, 0.27], [0, 0, -0.84, 0.2, 0.29], [0, 0, 0, 0, 0.6]],
    text: { x: 0, y: 0.03, w: 1.04, h: 0.44 },
  },
  drip: {
    label: "Drip", join: 0.14, membrane: 0.5, dome: 0.8, hook: 0,
    puffs: [[-0.56, 0.36, 0.56, 0.4, 0.46], [-0.72, 0.2, -0.72, -0.42, 0.24], [-0.1, 0.2, -0.1, -0.9, 0.25], [0.62, 0.2, 0.62, -0.26, 0.26]],
    text: { x: 0, y: 0.36, w: 1.5, h: 0.54 },
  },
  arrow: {
    label: "Arrow", join: 0.14, membrane: 0.52, dome: 0.8, hook: 0.28,
    puffs: [[-0.84, -0.5, -0.5, -0.12, 0.31], [-0.5, -0.12, 0.3, 0.02, 0.36], [0.95, 0.12, 0.3, 0.68, 0.27], [0.95, 0.12, 0.46, -0.6, 0.27], [0.5, 0.06, 0.5, 0.06, 0.42]],
    text: { x: 0.12, y: 0, w: 1.36, h: 0.46, turn: 0.13 },
  },
};

const MATERIALS = {
  silicone: { label: "Silicone", note: "Matte, soft to the touch" },
  jelly: { label: "Jelly", note: "Glossy, see-through" },
  pearl: { label: "Pearl resin", note: "Polished, shifts with the light" },
  satin: { label: "Satin rubber", note: "Low sheen, firm grip" },
};

// fill is the body, outline is the layer around it, ink is the paint in the engraving.
const COLORS = {
  pink: { label: "Hot pink", fill: "#ff2388", outline: "#c8f21d", ink: "#fff4e6" },
  grape: { label: "Grape", fill: "#5a1fb8", outline: "#ff7a1a", ink: "#ffe9d2" },
  slime: { label: "Slime", fill: "#86ee12", outline: "#4a17a0", ink: "#30107a" },
  cobalt: { label: "Cobalt", fill: "#1440ea", outline: "#ff5fae", ink: "#ffd3e8" },
  candy: { label: "Cotton candy", fill: "#53b9ff", fillTop: "#ff6fbd", outline: "#fff3dc", ink: "#7d0a48" },
  cream: { label: "Cream", fill: "#f8e9cb", outline: "#e8281e", ink: "#d01f18" },
  black: { label: "Black", fill: "#17171a", outline: "#a4f01c", ink: "#a4f01c" },
  bone: { label: "Bone", fill: "#d9d2c6", outline: "#1b1b1d", ink: "#1b1b1d" },
};

const CHARMS = {
  none: { label: "None" },
  star: { label: "Chrome star" },
  drop: { label: "Chrome drip" },
  dice: { label: "Dice" },
  ball: { label: "Eight ball" },
};

const GROUPS = { shape: SHAPES, material: MATERIALS, color: COLORS, charm: CHARMS };
const DEFAULTS = { shape: "cloud", material: "jelly", color: "pink", charm: "ball" };

/* ---------- Building the product ---------- */

const remember = (build) => {
  const kept = new Map();
  return (key, ...rest) => {
    if (!kept.has(key)) kept.set(key, build(key, ...rest));
    return kept.get(key);
  };
};

const linear = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

const bodyOf = remember((key) => {
  const shape = SHAPES[key];
  const body = Geometry.body(shape);
  const metal = Geometry.hardware([shape.hook, Geometry.topAt(shape, shape.hook)]);
  const chain = Geometry.charmChain(metal);
  const eyes = shape.eyes && Geometry.join(...shape.eyes.map(([x, y]) =>
    Geometry.solid([x, y, body.height(x, y) - 0.025], [0.088, 0.165, 0.062], 2, -0.06)));
  return { ...body, metal, chain, eyes };
});

const STAR = { join: 0.14, membrane: 0.6, dome: 0.7, puffs: [90, 18, -54, -126, 162].map((a) => [0, 0, 0.8 * Math.cos(a * Math.PI / 180), 0.8 * Math.sin(a * Math.PI / 180), 0.3]).concat([[0, 0, 0, 0, 0.5]]) };
const DROP = { join: 0.5, membrane: 0.7, dome: 0.5, puffs: [[0, -0.35, 0, -0.35, 0.62], [0, 0.1, 0, 0.95, 0.15]] };

// Charm meshes, with the point that meets the chain at 0,0 and the charm hanging down from it.
const charmOf = remember((key) => {
  if (key === "star") return { solids: [[Geometry.move(Geometry.puff(STAR, 0.27), [0, -0.27, 0]), "metal"]] };
  if (key === "drop") return { solids: [[Geometry.move(Geometry.puff(DROP, 0.27), [0, -0.27, 0]), "metal"]] };
  const post = Geometry.join(
    Geometry.link([0, -0.01, 0.12], Math.PI / 2, 0.1, 0.09, 0.016, false),
    Geometry.solid([0, -0.065, 0.14], [0.05, 0.026, 0.05], 3));
  if (key === "ball") return { solids: [[post, "metal"], [Geometry.solid([0, -0.28, 0.215], [0.215, 0.215, 0.215]), "eightBall"]] };
  const s = 0.18, d = 0.085;
  const pip = (p, axis) => Geometry.solid(p, [0, 1, 2].map((k) => (k === axis ? 0.008 : 0.032)), 2, 0, 14);
  const top = [[-d, -d], [d, -d], [0, 0], [-d, d], [d, d]].map(([x, y]) => pip([x, y - 0.255, 2 * s - 0.001], 2));
  const front = [[-d, -d], [0, 0], [d, d]].map(([x, z]) => pip([x, -0.255 - s, z + s], 1));
  const right = [[-d, -d], [d, d], [-d, d], [d, -d]].map(([y, z]) => pip([s, y - 0.255, z + s], 0));
  return { solids: [[post, "metal"], [Geometry.solid([0, -0.255, s], [s, s, s], 6), "accent"], [Geometry.join(...top, ...front, ...right), "pip"]] };
});

const hungCharm = remember((id, shapeKey, charmKey) => {
  const { chain } = bodyOf(shapeKey);
  return charmOf(charmKey).solids.map(([mesh, role]) => [Geometry.move(mesh, [...chain.end, 0], 0.72), role]);
});

function charmParts(solids, color) {
  const accent = linear(color.outline);
  const dark = accent[0] + accent[1] + accent[2] < 0.6;
  return solids.map(([mesh, role]) => ({
    mesh,
    surface: role === "metal" ? SURFACE.metal : role === "eightBall" ? SURFACE.eightBall : SURFACE.gloss,
    color: role === "accent" ? accent : dark ? [0.9, 0.88, 0.82] : [0.012, 0.012, 0.014],
  }));
}

function productParts({ shape, material, color, charm }) {
  const body = bodyOf(shape), tone = COLORS[color], surface = SURFACE[material];
  const parts = [
    { mesh: body.outline, surface, color: linear(tone.outline) },
    { mesh: body.fill, surface, color: linear(tone.fill), colorTop: linear(tone.fillTop ?? tone.fill), ink: linear(tone.ink) },
    { mesh: body.metal.mesh, surface: SURFACE.metal },
  ];
  if (body.eyes) parts.push({ mesh: body.eyes, surface: SURFACE.gloss, color: linear(tone.ink) });
  if (charm !== "none") {
    parts.push({ mesh: body.chain.mesh, surface: SURFACE.metal });
    parts.push(...charmParts(hungCharm(`${shape}-${charm}`, shape, charm), tone));
  }
  return parts;
}

/* ---------- Engraving ---------- */

const plate = document.createElement("canvas");
plate.width = plate.height = 1024;
const pen = plate.getContext("2d");
const FACE = '"Bagel Fat One", "Arial Rounded MT Bold", system-ui, sans-serif';
const UNIT = 1024 / (2 * ENGRAVED_AREA);

// Largest setting that fits the area, on one line or split at a space.
function fitText(text, area) {
  const words = text.split(/\s+/);
  const layouts = [[words.join(" ")]];
  for (let i = 1; i < words.length; i++) layouts.push([words.slice(0, i).join(" "), words.slice(i).join(" ")]);
  pen.font = `100px ${FACE}`;
  return layouts.map((lines) => {
    const widest = Math.max(...lines.map((line) => pen.measureText(line).width), 1);
    return { lines, size: Math.min(0.46, (area.w / widest) * 100, area.h / lines.length / 0.95) };
  }).reduce((best, next) => (next.size > best.size ? next : best));
}

function engrave(text, area) {
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, 1024, 1024);
  if (!text) return;
  const { lines, size } = fitText(text, area);
  pen.translate(512 + area.x * UNIT, 512 - area.y * UNIT);
  pen.rotate(-(area.turn ?? 0));
  pen.font = `${size * UNIT}px ${FACE}`;
  pen.textAlign = "center";
  pen.textBaseline = "alphabetic";
  pen.fillStyle = "#fff";
  lines.forEach((line, i) => pen.fillText(line, 0, (i - (lines.length - 1) / 2) * size * 0.95 * UNIT + size * 0.35 * UNIT));
}

/* ---------- Controls ---------- */

const $ = (id) => document.getElementById(id);
const form = $("studio"), stage = $("stage"), canvas = $("preview"), engraving = $("engraving");

const pictures = {
  shape: (key) => `<svg viewBox="-1.25 -1.25 2.5 2.5" aria-hidden="true"><path d="${Geometry.outlinePath(SHAPES[key])}"/>${(SHAPES[key].eyes ?? []).map(([x, y]) => `<ellipse cx="${x}" cy="${-y}" rx=".1" ry=".18" fill="#fff"/>`).join("")}</svg>`,
  material: () => `<canvas width="112" height="112" aria-hidden="true"></canvas>`,
  color: (key, c) => `<i style="background:linear-gradient(135deg, ${c.fillTop ?? c.fill} 0, ${c.fill} 62%, ${c.outline} 62%)"></i>`,
  charm: () => `<canvas width="112" height="112" aria-hidden="true"></canvas>`,
};

for (const [group, items] of Object.entries(GROUPS)) {
  $(group).innerHTML = Object.entries(items).map(([key, item]) => `
    <label class="option" ${group === "color" ? `title="${item.label}"` : ""}>
      <input type="radio" name="${group}" value="${key}" ${group === "color" ? `aria-label="${item.label}"` : ""} ${DEFAULTS[group] === key ? "checked" : ""}>
      <span class="face">${pictures[group](key, item)}${group === "color" ? "" : `<span class="name">${item.label}</span>`}</span>
    </label>`).join("");
}

/* ---------- Preview ---------- */

const REST = { yaw: -0.1, pitch: 0.36 };
const view = { ...REST, pop: 0 };
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let renderer = null, scene = null, dragging = null, frame = 0;

function shot() {
  const [x1, y1, x2, y2] = scene.box, grow = 1 + 0.045 * view.pop;
  return {
    focus: [(x1 + x2) / 2, (y1 + y2) / 2, 0.15],
    half: [((x2 - x1) / 2 + 0.24) / grow, ((y2 - y1) / 2 * 0.97 + 0.2) / grow],
    yaw: view.yaw, pitch: view.pitch,
  };
}

const paint = () => renderer.draw(scene.parts, shot(), { glow: scene.glow });

// Small renders for the material and charm pickers, copied out of the main canvas.
const sample = remember(() => Geometry.solid([0, 0, 0.6], [0.6, 0.6, 0.6], 2.6));
function paintThumbnails(color) {
  const size = 112, options = { viewport: [0, 0, size, size], shadows: false };
  const copy = (group, key) => {
    const context = document.querySelector(`[name=${group}][value=${key}] + .face canvas`).getContext("2d");
    context.clearRect(0, 0, size, size);
    context.drawImage(canvas, 0, canvas.height - size, size, size, 0, 0, size, size);
  };
  const tone = COLORS[color];
  for (const key of Object.keys(MATERIALS)) {
    const part = { mesh: sample(""), surface: SURFACE[key], color: linear(tone.fill), colorTop: linear(tone.fillTop ?? tone.fill) };
    renderer.draw([part], { focus: [0, 0, 0.6], half: [0.66, 0.66], yaw: 0, pitch: 0.3 }, options);
    copy("material", key);
  }
  for (const key of Object.keys(CHARMS)) {
    if (key === "none") continue;
    renderer.draw(charmParts(charmOf(key).solids, tone), { focus: [0, -0.23, 0.15], half: [0.31, 0.31], yaw: -0.25, pitch: 0.36 }, options);
    copy("charm", key);
  }
}

function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const width = Math.max(112, Math.round(canvas.clientWidth * ratio)), height = Math.max(112, Math.round(canvas.clientHeight * ratio));
  if (canvas.width === width && canvas.height === height) return;
  canvas.width = width;
  canvas.height = height;
  if (scene) paint();
}

// Eases the camera home after a drag, and settles the small bounce after a change.
function animate() {
  cancelAnimationFrame(frame);
  let last = performance.now();
  const step = (now) => {
    const t = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!dragging) for (const k of ["yaw", "pitch"]) view[k] += (REST[k] - view[k]) * (1 - Math.exp(-t * 4));
    view.pop *= Math.exp(-t * 9);
    const moving = view.pop > 0.01 || (!dragging && Math.hypot(view.yaw - REST.yaw, view.pitch - REST.pitch) > 0.002);
    if (!moving) { view.pop = 0; if (!dragging) Object.assign(view, REST); }
    paint();
    if (moving) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
function turn(dx, dy) {
  view.yaw = clamp(view.yaw + dx, -0.75, 0.75);
  view.pitch = clamp(view.pitch + dy, -0.3, 0.85);
  if (scene) paint();
}

canvas.addEventListener("pointerdown", (event) => {
  dragging = [event.clientX, event.clientY];
  cancelAnimationFrame(frame);
  view.pop = 0;
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", (event) => {
  if (!dragging) return;
  turn(-(event.clientX - dragging[0]) * 0.006, (dragging[1] - event.clientY) * 0.005);
  dragging = [event.clientX, event.clientY];
});
for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => {
  dragging = null;
  if (scene) animate();
});
canvas.addEventListener("keydown", (event) => {
  const move = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[event.key];
  if (event.key === "Home") { Object.assign(view, REST); paint(); } else if (move) turn(...move); else return;
  event.preventDefault();
});
canvas.addEventListener("blur", () => { if (scene && !dragging) animate(); });

/* ---------- Updating ---------- */

function describe({ shape, material, color, charm, text }) {
  return `${SHAPES[shape].label} in ${COLORS[color].label.toLowerCase()} ${MATERIALS[material].label.toLowerCase()}, ` +
    `${charm === "none" ? "no charm" : `with the ${CHARMS[charm].label.toLowerCase()} charm`}, ` +
    `${text ? `engraved “${text}”` : "no engraving"}.`;
}

// The form is the only state: every change redraws from it.
function update(event) {
  const data = new FormData(form);
  const design = { text: engraving.value.trim() };
  for (const group of Object.keys(GROUPS)) design[group] = data.get(group);

  const summary = describe(design);
  $("summary").textContent = summary;
  canvas.setAttribute("aria-label", `Key ring preview: ${summary} Use the arrow keys to turn it.`);
  $("material-note").textContent = MATERIALS[design.material].note;
  $("color-note").textContent = COLORS[design.color].label;
  $("count").textContent = `${engraving.value.length} of ${engraving.maxLength}`;
  if (!renderer) return;

  const parts = productParts(design);
  // Framed with room for a charm either way, so that the product keeps its size when one is added.
  const body = bodyOf(design.shape);
  scene = {
    parts,
    box: bodyBox(design.shape, body),
    glow: design.material === "jelly" ? [...linear(COLORS[design.color].outline).map((v) => v ** 0.45 * 0.85), 0.6] : [0, 0, 0, 0],
  };
  engrave(design.text, SHAPES[design.shape].text);
  renderer.setEngraving(plate);
  renderer.setShadows(parts, shot().focus);
  const changed = event?.target.name;
  if (!changed || changed === "color") paintThumbnails(design.color);
  view.pop = changed && changed !== "engraving" && !calm.matches ? 1 : view.pop;
  paint();
  if (view.pop) animate();
}

const bodyBox = remember((key, body) => {
  const all = [body.outline, body.metal.mesh, body.chain.mesh, ...hungCharm(`${key}-ball`, key, "ball").map(([mesh]) => mesh)];
  return Geometry.bounds(all);
});

function start() {
  renderer = Renderer.create(canvas);
  stage.classList.toggle("unsupported", !renderer);
  if (renderer) resize();
  update();
}

form.addEventListener("input", update);
form.addEventListener("submit", (event) => {
  event.preventDefault();
  engraving.blur();
});
canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); cancelAnimationFrame(frame); renderer = scene = null; });
canvas.addEventListener("webglcontextrestored", start);
window.addEventListener("pageshow", (event) => { if (event.persisted) update(); });
new ResizeObserver(() => { if (renderer) resize(); }).observe(canvas);
document.fonts.load('40px "Bagel Fat One"').then(() => update());
start();
