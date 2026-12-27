"use strict";

/*
 * Turns 2D silhouettes into inflated 3D meshes, and builds the metal hardware.
 *
 * A silhouette is a list of "puffs": [x1, y1, x2, y2, radius] capsules (a circle when both ends match).
 * Units: a body is about 2 wide. x is right, y is up the page, z is toward the viewer. The table is z = 0.
 */
const Geometry = (() => {
  const EXTENT = 1.4;
  const N = 181;
  const CELL = (2 * EXTENT) / (N - 1);

  const toSegment = (x, y, [ax, ay, bx, by]) => {
    const dx = bx - ax, dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
    return Math.hypot(x - ax - dx * t, y - ay - dy * t);
  };

  // Signed distance to the silhouette (negative inside), with softened joins.
  function distance(shape, x, y) {
    const k = shape.join;
    let d = 9;
    for (const puff of shape.puffs) {
      const e = toSegment(x, y, puff) - puff[4];
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  }

  // Squared height of an inflated membrane over the silhouette, plus a dome for every puff.
  function inflate(shape) {
    const u = new Float32Array(N * N);
    const cover = new Float32Array(N * N);
    const domes = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * CELL - EXTENT, y = j * CELL - EXTENT;
      cover[j * N + i] = Math.max(0, Math.min(1, 0.5 - distance(shape, x, y) / CELL));
      let sum = 0;
      for (const puff of shape.puffs) {
        const s = toSegment(x, y, puff);
        sum += Math.pow(Math.max(0, puff[4] * puff[4] - s * s), 5);
      }
      domes[j * N + i] = Math.pow(sum, 0.2);
    }
    const source = 4 * CELL * CELL;
    for (let pass = 0; pass < 220; pass++) {
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
        const c = j * N + i;
        if (!cover[c]) continue;
        const next = (u[c - 1] + u[c + 1] + u[c - N] + u[c + N] + source) / 4;
        u[c] = Math.max(0, u[c] + 1.93 * (next - u[c])) * cover[c];
      }
    }
    const { membrane = 0.5, dome = 0.9 } = shape;
    for (let c = 0; c < u.length; c++) u[c] = membrane * u[c] + dome * domes[c];
    return blur(blur(u, 1), 1);
  }

  function blur(field, r) {
    const out = new Float32Array(field.length);
    for (let j = r; j < N - r; j++) for (let i = r; i < N - r; i++) {
      let sum = 0;
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) sum += field[(j + b) * N + i + a];
      out[j * N + i] = sum / ((2 * r + 1) ** 2);
    }
    return out;
  }

  function sample(field, x, y) {
    const fx = Math.max(0, Math.min(N - 1.001, (x + EXTENT) / CELL));
    const fy = Math.max(0, Math.min(N - 1.001, (y + EXTENT) / CELL));
    const i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, c = j * N + i;
    return (field[c] * (1 - a) + field[c + 1] * a) * (1 - b) + (field[c + N] * (1 - a) + field[c + N + 1] * a) * b;
  }

  /*
   * Grid mesh over the silhouette grown by `offset`. Cells on the edge are cut along it, so the outline is smooth.
   * surface(x, y, d) returns [z, nx, ny, nz, thickness, occlusion].
   */
  function sheet(shape, offset, surface) {
    const dist = (x, y) => distance(shape, x, y) - offset;
    const place = (c) => [(c % N) * CELL - EXTENT, ((c / N) | 0) * CELL - EXTENT];
    const d = new Float32Array(N * N);
    for (let c = 0; c < d.length; c++) d[c] = dist(...place(c));
    const vertices = [], indices = [], inner = new Int32Array(N * N).fill(-1), cuts = new Map();
    const add = (x, y, v) => {
      const [z, nx, ny, nz, thickness, occlusion] = surface(x, y, v);
      const l = Math.hypot(nx, ny, nz) || 1;
      vertices.push(x, y, z, nx / l, ny / l, nz / l, thickness, occlusion);
      return vertices.length / 8 - 1;
    };
    const corner = (c) => (inner[c] < 0 ? (inner[c] = add(...place(c), d[c])) : inner[c]);
    const cut = (a, b) => { // where the outline crosses the grid line from a (inside) to b (outside)
      const key = a * N * N + b;
      if (!cuts.has(key)) {
        const p = place(a), q = place(b);
        let low = 0, high = 1;
        for (let i = 0; i < 12; i++) {
          const t = (low + high) / 2;
          if (dist(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) < 0) low = t; else high = t;
        }
        cuts.set(key, add(p[0] + (q[0] - p[0]) * low, p[1] + (q[1] - p[1]) * low, 0));
      }
      return cuts.get(key);
    };
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const c = j * N + i, ring = [c, c + 1, c + N + 1, c + N], polygon = [];
      ring.forEach((a, k) => {
        const b = ring[(k + 1) % 4];
        if (d[a] < 0) polygon.push(corner(a));
        if (d[a] < 0 !== d[b] < 0) polygon.push(d[a] < 0 ? cut(a, b) : cut(b, a));
      });
      for (let k = 2; k < polygon.length; k++) indices.push(polygon[0], polygon[k - 1], polygon[k]);
    }
    return { vertices, indices };
  }

  function join(...meshes) {
    const vertices = [], indices = [];
    for (const m of meshes) {
      const base = vertices.length / 8;
      for (const v of m.vertices) vertices.push(v);
      for (const i of m.indices) indices.push(i + base);
    }
    return { vertices, indices };
  }

  const BASE = 0.27; // thickness of the outline layer
  const RIM = 0.105; // how far it shows around the fill

  // The two moulded parts of a body: the inflated fill, and the flat outline it sits on.
  function body(shape) {
    const u = inflate(shape);
    const wide = blur(blur(blur(u, 5), 5), 4);
    const puff = shape.puff ?? 0.62;
    const seat = BASE - 0.05;
    const height = (x, y) => seat + puff * Math.sqrt(Math.max(0, sample(u, x, y)));
    const fill = sheet(shape, 0, (x, y) => {
      const s = Math.max(0, sample(u, x, y));
      const gx = (sample(u, x + CELL, y) - sample(u, x - CELL, y)) / (2 * CELL);
      const gy = (sample(u, x, y + CELL) - sample(u, x, y - CELL)) / (2 * CELL);
      const crease = Math.max(0, sample(wide, x, y) - s);
      const h = puff * Math.sqrt(s);
      const seatShade = 0.45 + 0.55 * Math.min(1, h / 0.2);
      return [seat + h, -puff * gx, -puff * gy, 2 * Math.sqrt(s) + 1e-3, h + 0.12, seatShade * Math.max(0.35, 1 - crease * 3.4)];
    });
    const edge = (side) => sheet(shape, RIM, (x, y, d) => {
      const r = BASE / 2, t = Math.min(1, -d / r), rise = Math.sqrt(1 - (1 - t) ** 2);
      const gx = distance(shape, x + 2e-3, y) - distance(shape, x - 2e-3, y);
      const gy = distance(shape, x, y + 2e-3) - distance(shape, x, y - 2e-3);
      const g = Math.hypot(gx, gy) || 1;
      const shade = 0.5 + 0.5 * Math.min(1, Math.max(0, (d + RIM) / (RIM * 0.75)));
      return [r + side * r * rise, (gx / g) * (1 - t), (gy / g) * (1 - t), side * (rise + 1e-3), 0.4, side > 0 ? shade : 0.4];
    });
    return { fill, outline: join(edge(1), edge(-1)), height };
  }

  // A small solid puff, used for cast charms.
  function puff(shape, scale) {
    const u = inflate(shape);
    const lift = 0.62 * Math.sqrt(Math.max(...u));
    const side = (s) => sheet(shape, 0, (x, y) => {
      const v = Math.max(0, sample(u, x, y));
      const gx = (sample(u, x + CELL, y) - sample(u, x - CELL, y)) / (2 * CELL);
      const gy = (sample(u, x, y + CELL) - sample(u, x, y - CELL)) / (2 * CELL);
      return [lift + s * 0.62 * Math.sqrt(v), -0.62 * gx, -0.62 * gy, s * (2 * Math.sqrt(v) + 1e-3), 0.3, 1];
    });
    const mesh = join(side(1), side(-1));
    for (let i = 0; i < mesh.vertices.length; i += 8) for (let k = 0; k < 3; k++) mesh.vertices[i + k] *= scale;
    return mesh;
  }

  // Tube swept along path(t), t in 0..1.
  function tube(path, radius, segments, sides = 14, closed = true) {
    const vertices = [], indices = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments, e = 1e-3;
      const p = path(t), q = path(closed ? (t + e) % 1 : t + e), o = path(closed ? (t - e + 1) % 1 : t - e);
      const dir = unit(sub(q, o));
      const helper = Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const a = unit(cross(dir, helper)), b = cross(a, dir);
      for (let s = 0; s <= sides; s++) {
        const w = (s / sides) * 2 * Math.PI, c = Math.cos(w), v = Math.sin(w);
        const n = [0, 1, 2].map((k) => a[k] * c + b[k] * v);
        vertices.push(p[0] + n[0] * radius, p[1] + n[1] * radius, p[2] + n[2] * radius, ...n, 0.1, 1);
        if (i < segments && s < sides) {
          const m = i * (sides + 1) + s;
          indices.push(m, m + 1, m + sides + 2, m, m + sides + 2, m + sides + 1);
        }
      }
    }
    return { vertices, indices };
  }

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

  // Chain link centred on c, long axis along `angle`, lying flat or standing on edge.
  function link(c, angle, length, width, radius, standing) {
    const straight = (length - width) / 2, r = width / 2;
    return tube((t) => {
      const w = t * 2 * Math.PI;
      const along = Math.cos(w) * r + Math.max(-1, Math.min(1, Math.cos(w) * 3)) * straight, across = Math.sin(w) * r;
      return [
        c[0] + Math.cos(angle) * along - (standing ? 0 : Math.sin(angle) * across),
        c[1] + Math.sin(angle) * along + (standing ? 0 : Math.cos(angle) * across),
        c[2] + (standing ? across : 0),
      ];
    }, radius, 44, 12);
  }

  // Rounded solid: power 2 is an ellipsoid, higher powers approach a box.
  function solid(c, size, power = 2, turn = 0, steps = 40) {
    const vertices = [], indices = [];
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const spin = ([x, y, z]) => [x * cos - y * sin, x * sin + y * cos, z];
    for (let j = 0; j <= steps; j++) for (let i = 0; i <= steps * 2; i++) {
      const a = (j / steps) * Math.PI, b = (i / steps) * Math.PI;
      const dir = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)];
      const l = Math.pow(dir.reduce((s, v) => s + Math.pow(Math.abs(v), power), 0), -1 / power);
      const p = dir.map((v) => v * l);
      const n = unit(spin(p.map((v, k) => (Math.sign(v) * Math.pow(Math.abs(v), power - 1)) / size[k])));
      const q = spin(p.map((v, k) => v * size[k]));
      vertices.push(q[0] + c[0], q[1] + c[1], q[2] + c[2], ...n, 0.3, 1);
      if (j < steps && i < steps * 2) {
        const m = j * (steps * 2 + 1) + i, w = steps * 2 + 1;
        indices.push(m, m + w, m + w + 1, m, m + w + 1, m + 1);
      }
    }
    return { vertices, indices };
  }

  // Highest point of the body's outline at x: where the hardware is fitted.
  function topAt(shape, x) {
    let y = EXTENT;
    while (y > -EXTENT && distance(shape, x, y) > RIM) y -= 0.002;
    return y;
  }

  // Screw eye, connecting link and split ring. `at` is where they meet the body.
  function hardware(at) {
    const [x, y] = at, up = Math.PI / 2, ringR = 0.43;
    const linkY = y + 0.3, ring = [x, linkY + 0.09 + ringR, 0.1];
    const mesh = join(
      solid([x, y + 0.005, 0.15], [0.115, 0.05, 0.115], 3),
      solid([x, y + 0.045, 0.15], [0.06, 0.05, 0.06]),
      link([x, y + 0.155, 0.15], up, 0.2, 0.2, 0.034, false),
      link([x, linkY, 0.135], up, 0.35, 0.2, 0.034, true),
      tube((t) => {
        const w = t * 4 * Math.PI + 2.2;
        return [ring[0] + ringR * Math.cos(w), ring[1] + ringR * Math.sin(w), ring[2] + (t - 0.5) * 0.1];
      }, 0.041, 220, 16, false),
    );
    return { mesh, ring, ringR };
  }

  // Short chain from the split ring to a charm. Returns the chain and the charm's centre.
  function charmChain({ ring, ringR }) {
    const from = -0.22, angle = -0.36;
    const start = [ring[0] + ringR * Math.cos(from), ring[1] + ringR * Math.sin(from)];
    const step = 0.13, links = [];
    for (let i = 0; i < 3; i++) {
      const s = 0.05 + i * step;
      links.push(link([start[0] + Math.cos(angle) * s, start[1] + Math.sin(angle) * s, 0.085], angle, 0.215, 0.135, 0.025, i % 2 === 0));
    }
    const end = 0.05 + 2 * step + 0.075;
    return { mesh: join(...links), end: [start[0] + Math.cos(angle) * end, start[1] + Math.sin(angle) * end], angle };
  }

  function move(mesh, [x, y, z], turn = 0) {
    const c = Math.cos(turn), s = Math.sin(turn), v = mesh.vertices.slice();
    for (let i = 0; i < v.length; i += 8) {
      const [px, py, nx, ny] = [v[i], v[i + 1], v[i + 3], v[i + 4]];
      v[i] = px * c - py * s + x; v[i + 1] = px * s + py * c + y; v[i + 2] += z;
      v[i + 3] = nx * c - ny * s; v[i + 4] = nx * s + ny * c;
    }
    return { vertices: v, indices: mesh.indices };
  }

  function bounds(meshes) {
    const b = [9, 9, -9, -9];
    for (const { vertices: v } of meshes) for (let i = 0; i < v.length; i += 8) {
      b[0] = Math.min(b[0], v[i]); b[1] = Math.min(b[1], v[i + 1]);
      b[2] = Math.max(b[2], v[i]); b[3] = Math.max(b[3], v[i + 1]);
    }
    return b;
  }

  // Outline as an SVG path, for the shape picker.
  function outlinePath(shape) {
    const m = 72, cell = (2 * EXTENT) / m;
    const segments = new Map();
    const at = (i, j) => distance(shape, i * cell - EXTENT, j * cell - EXTENT);
    const key = (p) => p.map((v) => v.toFixed(4)).join();
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const v = corners.map(([a, b]) => at(a, b));
      let enter, leave;
      for (let e = 0; e < 4; e++) {
        const f = (e + 1) % 4;
        if (v[e] < 0 === v[f] < 0) continue;
        const t = v[e] / (v[e] - v[f]);
        const p = [0, 1].map((k) => (corners[e][k] + (corners[f][k] - corners[e][k]) * t) * cell - EXTENT);
        if (v[e] < 0) leave = p; else enter = p;
      }
      if (enter && leave) segments.set(key(leave), [leave, enter]);
    }
    const [first] = segments.values();
    const path = [];
    for (let s = first; s && path.length <= segments.size; s = segments.get(key(s[1]))) {
      path.push(`${s[0][0].toFixed(3)} ${(-s[0][1]).toFixed(3)}`);
      if (s[1] === first[0] || key(s[1]) === key(first[0])) break;
    }
    return `M${path.join("L")}Z`;
  }

  return { body, puff, solid, link, tube, hardware, charmChain, topAt, move, join, bounds, outlinePath, EXTENT };
})();
