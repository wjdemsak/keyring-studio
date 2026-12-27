"use strict";

/*
 * A small WebGL2 product renderer: a white table, a studio light rig and one shader per surface type.
 * Every reflection comes from the same virtual softboxes, so all the parts sit in one room.
 */
const SURFACE = { silicone: 0, jelly: 1, pearl: 2, satin: 3, metal: 4, gloss: 5, eightBall: 6 };

// Half-size of the square, centred on the body, that the engraving texture covers.
const ENGRAVED_AREA = 0.9;

const Renderer = (() => {
  const VERTEX = `#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec2 extra;
    uniform mat4 view;
    out vec3 p; out vec3 n; out vec2 x;
    void main() { p = position; n = normal; x = extra; gl_Position = view * vec4(position, 1.); }`;

  const FRAGMENT = `#version 300 es
    precision highp float;
    in vec3 p; in vec3 n; in vec2 x;
    uniform vec3 eye, colorA, colorB, ink, center;
    uniform vec2 fade;
    uniform int surface;
    uniform float engraved;
    uniform sampler2D engraving, engravingSoft;
    out vec4 color;

    const vec3 KEY = vec3(-.5, .56, .66);

    float hash(vec3 q) { q = fract(q * .3183099 + .1); q *= 17.; return fract(q.x * q.y * q.z * (q.x + q.y + q.z)); }
    float noise(vec3 q) {
      vec3 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }

    // A rectangular softbox seen in direction d.
    float softbox(vec3 d, vec3 c, vec2 size, float blur) {
      c = normalize(c);
      float f = dot(d, c);
      vec3 u = normalize(cross(vec3(.13, 1., .05), c)), v = cross(c, u);
      vec2 q = abs(vec2(dot(d, u), dot(d, v)) / max(f, .05)) - size;
      vec2 e = 1. - smoothstep(-blur, blur + .02, q);
      return f > 0. ? e.x * e.y : 0.;
    }
    // What the room looks like in direction d, blurred by the surface's roughness.
    vec3 room(vec3 d, float rough) {
      float b = .03 + rough;
      float sky = mix(.16, .62, smoothstep(.05, 1., d.z));
      float table = .8;
      float l = mix(table, sky, smoothstep(-.06 - b * .5, .06 + b * .5, d.z));
      l *= 1. - .5 * (1. - smoothstep(0., .22 + b, abs(d.z - .16)));
      float dim = 1. / (1. + rough * 2.2);
      l += 2.6 * dim * softbox(d, KEY, vec2(.42, .3), b);
      l += 1.5 * dim * softbox(d, vec3(.95, .1, .5), vec2(.14, .75), b);
      l += .9 * dim * softbox(d, vec3(.1, -.95, .55), vec2(.8, .1), b);
      return vec3(l) * vec3(1., 1., 1.015);
    }
    float light(vec3 m, float wrap) {
      vec3 k = normalize(KEY);
      return .40 + .12 * m.z + .66 * max(0., (dot(m, k) + wrap) / (1. + wrap)) + .1 * max(0., dot(m, normalize(vec3(.95, .1, .4))));
    }

    void main() {
      vec3 m = normalize(n), v = normalize(eye - p), k = normalize(KEY);
      if (dot(m, v) < 0. && surface != 4) m = normalize(m - 1.02 * dot(m, v) * v);
      vec3 base = mix(colorA, colorB, smoothstep(fade.x, fade.y, p.y + .12 * sin(p.x * 2.6)));
      float shade = x.y;

      // Engraving: a recess pressed into the surface, with paint on its floor.
      float cut = 0., recess = 1., gloss = 1.;
      if (engraved > .5) {
        vec2 uv = (p.xy - center.xy) / (2. * ${ENGRAVED_AREA.toFixed(2)}) + .5;
        vec2 e = vec2(1.5 / 1024., 0.);
        float s = texture(engravingSoft, uv).r;
        vec2 g = vec2(texture(engravingSoft, uv + e.xy).r - texture(engravingSoft, uv - e.xy).r,
                      texture(engravingSoft, uv + e.yx).r - texture(engravingSoft, uv - e.yx).r);
        cut = smoothstep(.35, .65, texture(engraving, uv).r);
        m = normalize(m + vec3(g * 3.6, 0.));
        float toward = texture(engravingSoft, uv + k.xy * .017).r;
        recess = 1. - cut * .55 * (1. - smoothstep(.15, .95, toward));
        base = mix(base, ink, cut * .94);
        shade *= 1. - .22 * s * (1. - cut);
        gloss = 1. - .75 * smoothstep(.1, .6, s);
      }

      float nv = max(dot(m, v), 0.);
      vec3 r = reflect(-v, m);
      float fres = pow(1. - nv, 5.);
      vec3 c;

      if (surface == 0) {
        // Soft-touch silicone: no sharp highlight, light wraps round it, a powdery bloom at the edges.
        float grain = noise(p * 170.) - .5;
        vec3 t = normalize(m + grain * .05);
        c = base * light(t, .55) * (1. + grain * .05);
        c += mix(base, vec3(1.), .45) * pow(1. - nv, 2.4) * .3;
        c += room(r, .9).x * .02;
        c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .97);
      } else if (surface == 1) {
        // Jelly: light is absorbed with depth, gathers on the side away from the key, and passes over a wet surface.
        vec3 q = refract(-v, m, .72);
        float depth = x.x * 1.35 / max(-q.z, .35);
        vec3 through = exp(-(1.02 - pow(base, vec3(.7))) * depth * 3.7);
        float gather = smoothstep(-.35, .95, dot(normalize(m.xy + 1e-4), -normalize(k.xy)) * length(m.xy));
        float back = .5 + .3 * room(normalize(vec3(q.xy * 1.6, .55)), .35).x;
        c = through * (back + .75 * gather) + base * (.2 + .3 * gather);
        c += base * pow(1. - nv, 2.) * .35;
        // A few trapped air bubbles, offset by the refraction so that they sit inside.
        vec3 inside = (p + q * .16) * 7.5;
        vec2 cell = floor(inside.xy), f = fract(inside.xy) - .5;
        float seed = hash(vec3(cell, 4.));
        vec2 o = f - (vec2(hash(vec3(cell, 1.)), hash(vec3(cell, 2.))) - .5) * .7;
        float size = .035 + .06 * hash(vec3(cell, 3.)), rr = length(o) / size;
        if (seed > .72 && cut < .5) c += (smoothstep(1., .8, rr) * smoothstep(.45, .95, rr) * .28 - smoothstep(1., .7, rr) * .04 + .5 * smoothstep(.35, .1, length(o / size + vec2(.35, -.35)))) * shade;
        c = mix(c, base * light(m, .3), cut * .75);
        c += room(r, .0) * (.05 + .95 * fres) * .95 * gloss;
        shade = mix(shade, 1., .45);
      } else if (surface == 2) {
        // Pearl resin: flakes in slow swirls shift hue with the viewing angle, under a clear polished coat.
        vec3 w = p * 1.7;
        w += 1.5 * vec3(noise(w * .8 + 3.1), noise(w * .8 + 7.7), 0.);
        float flow = noise(w * vec3(.8, 1.5, 1.)) + .22 * noise(w * vec3(2., 4.6, 2.));
        float ridge = smoothstep(.0, .5, abs(fract(flow * 2.2) - .5));
        vec3 film = .5 + .5 * cos(6.2832 * (flow * .85 + (1. - nv) * 1.15 + vec3(0., .36, .68)));
        float sheen = pow(max(0., dot(m, normalize(k + v))), 5.);
        float bright = dot(base, vec3(.3, .59, .11));
        vec3 mica = mix(base, vec3(1.), (.05 + .16 * smoothstep(0., .3, bright)) * (.7 + .5 * ridge) * (1. - cut));
        c = mica * light(m, .25) * mix(vec3(1.), .62 + film * .76, .62 * (1. - cut));
        c += (film * .6 + .4) * mix(base, vec3(1.), .5) * sheen * (1. - .8 * cut) * .42 * (.55 + .45 * ridge);
        c += step(.985, hash(floor(p * 210.))) * .22 * sheen;
        c += room(r, .015) * (.045 + .955 * fres) * .95 * gloss;
      } else if (surface == 3) {
        // Satin rubberised plastic: a fine moulded texture spreads the softboxes into broad, defined highlights.
        float grit = noise(p * 120.) - .5;
        vec3 t = normalize(m + grit * .045);
        vec3 rs = reflect(-v, t);
        c = base * light(t, .0) * .86;
        c += room(rs, .3) * (.13 + .6 * fres) * 1.25 * gloss;
      } else if (surface == 4) {
        vec3 l = room(r, .02);
        l = l * l * .62 + l * .42;
        l *= mix(.3, 1., smoothstep(-.75, .05, r.z)); // the table is in shadow right beside the part
        c = l * mix(vec3(.93, .94, .96), vec3(1.), fres);
      } else {
        if (surface == 6) {
          vec3 q = normalize(n);
          vec3 a = normalize(vec3(-.18, -.05, 1.));
          vec3 u = normalize(vec3(.95, .3, .17)), w = cross(a, u);
          vec2 s = vec2(dot(q, u), dot(q, w));
          float disc = smoothstep(.51, .49, length(s)) * step(0., dot(q, a));
          float eight = min(abs(length(s - vec2(0., .13)) - .1), abs(length(s + vec2(0., .13)) - .125));
          base = mix(vec3(.012), mix(vec3(.9, .89, .86), vec3(.012), smoothstep(.058, .042, eight)), disc);
        }
        c = base * light(m, .1);
        c += room(r, .01) * (.05 + .95 * fres);
      }
      c *= shade * recess;
      c = c / (1. + max(c - .8, 0.) * .75);
      color = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
    }`;

  const SHADOW_VERTEX = `#version 300 es
    layout(location=0) in vec3 position;
    uniform vec4 area; uniform vec2 slide;
    void main() { gl_Position = vec4((position.xy + slide * position.z - area.xy) / area.zw, 0., 1.); }`;
  const SHADOW_FRAGMENT = `#version 300 es
    precision mediump float; out vec4 color; void main() { color = vec4(1.); }`;

  const SCREEN_VERTEX = `#version 300 es
    const vec2 c[3] = vec2[3](vec2(-1., -1.), vec2(3., -1.), vec2(-1., 3.));
    out vec2 uv; void main() { gl_Position = vec4(c[gl_VertexID], 0., 1.); uv = c[gl_VertexID] * .5 + .5; }`;
  const BLUR_FRAGMENT = `#version 300 es
    precision highp float; in vec2 uv; uniform sampler2D source; uniform vec2 step_; out vec4 color;
    void main() {
      vec4 sum = vec4(0.); float total = 0.;
      for (int i = -8; i <= 8; i++) { float w = exp(-float(i * i) / 24.); sum += w * texture(source, uv + step_ * float(i)); total += w; }
      color = sum / total;
    }`;

  // The table itself is transparent, so the page background is the studio backdrop.
  const TABLE_VERTEX = `#version 300 es
    uniform mat4 view; uniform vec4 area; out vec2 uv;
    void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); uv = q; gl_Position = view * vec4(area.xy + (q * 2. - 1.) * area.zw, 0., 1.); }`;
  const TABLE_FRAGMENT = `#version 300 es
    precision highp float; in vec2 uv; uniform sampler2D contact, thrown; uniform vec4 glow; out vec4 color;
    void main() {
      float a = texture(contact, uv).r, b = texture(thrown, uv).r;
      float dark = 1. - (1. - .5 * a * a) * (1. - .3 * smoothstep(0., 1., b));
      vec2 e = smoothstep(vec2(0.), vec2(.06), uv) * smoothstep(vec2(0.), vec2(.06), 1. - uv);
      dark *= e.x * e.y;
      color = vec4(mix(vec3(.05, .05, .07), glow.rgb, glow.a) * dark, dark);
    }`;

  const TABLE = 2.9; // half-size of the shadow area

  function create(canvas) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) return null;

    function program(vertex, fragment) {
      const id = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source.trim());
        gl.compileShader(shader);
        gl.attachShader(id, shader);
      }
      gl.linkProgram(id);
      if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getProgramInfoLog(id) + gl.getAttachedShaders(id).map((s) => gl.getShaderInfoLog(s)).join("\n"));
      }
      const at = {};
      for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(id, i);
        at[name] = gl.getUniformLocation(id, name);
      }
      return { id, at };
    }

    const main = program(VERTEX, FRAGMENT);
    const flat = program(SHADOW_VERTEX, SHADOW_FRAGMENT);
    const blurring = program(SCREEN_VERTEX, BLUR_FRAGMENT);
    const table = program(TABLE_VERTEX, TABLE_FRAGMENT);
    const empty = gl.createVertexArray();

    function target(size) {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [name, value] of [["MIN_FILTER", gl.LINEAR], ["MAG_FILTER", gl.LINEAR], ["WRAP_S", gl.CLAMP_TO_EDGE], ["WRAP_T", gl.CLAMP_TO_EDGE]]) {
        gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], value);
      }
      const frame = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      return { texture, frame, size };
    }
    const contact = target(512), cast = target(512), spare = target(512);
    const engraving = target(1024), engravingSoft = target(1024), engravingSpare = target(1024);

    function blur(from, via, to, radius) {
      gl.useProgram(blurring.id);
      gl.bindVertexArray(empty);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(blurring.at.source, 0);
      for (const [a, b, x, y] of [[from, via, radius, 0], [via, to, 0, radius]]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, b.frame);
        gl.viewport(0, 0, b.size, b.size);
        gl.bindTexture(gl.TEXTURE_2D, a.texture);
        gl.uniform2f(blurring.at.step_, x / a.size, y / a.size);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }

    // Mesh data goes to the GPU once and is reused.
    const uploaded = new WeakMap();
    function upload(mesh) {
      if (uploaded.has(mesh)) return uploaded.get(mesh);
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.vertices), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.indices), gl.STATIC_DRAW);
      for (const [slot, size, offset] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]]) {
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 32, offset);
      }
      const item = { vao, count: mesh.indices.length };
      uploaded.set(mesh, item);
      return item;
    }
    function drawMesh(mesh) {
      const { vao, count } = upload(mesh);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    }

    function setEngraving(image) {
      gl.bindTexture(gl.TEXTURE_2D, engraving.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
      blur(engraving, engravingSpare, engravingSoft, 1.5);
    }

    function setShadows(parts, [x, y]) {
      const area = [x, y, TABLE, TABLE];
      for (const [to, slide, radius] of [[contact, [0.06, -0.08], 1.3], [cast, [0.62, -0.7], 4.2]]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
        gl.viewport(0, 0, to.size, to.size);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(flat.id);
        gl.uniform4fv(flat.at.area, area);
        gl.uniform2fv(flat.at.slide, slide);
        for (const part of parts) drawMesh(part.mesh);
        blur(to, spare, to, radius);
        blur(to, spare, to, radius * 0.6);
      }
    }

    // Camera above the table, looking at `focus`; `half` is the area that must stay in frame.
    function camera({ focus, half, yaw, pitch }, aspect) {
      const distance = 9;
      const slope = Math.max(half[1], half[0] / aspect) / distance;
      const back = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      const eye = focus.map((f, i) => f + back[i] * distance);
      const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
      const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const near = 4, far = 16, sx = 1 / (slope * aspect), sy = 1 / slope;
      const a = -(far + near) / (far - near), b = (-2 * far * near) / (far - near);
      const e = [-dot(right, eye), -dot(up, eye), -dot(back, eye)];
      const view = [];
      for (let i = 0; i < 3; i++) view.push(sx * right[i], sy * up[i], a * back[i], -back[i]);
      view.push(sx * e[0], sy * e[1], a * e[2] + b, -e[2]);
      return { eye, view };
    }

    // Draws parts into a viewport of the canvas. Shadows are optional, for thumbnails.
    function draw(parts, shot, { viewport = [0, 0, canvas.width, canvas.height], shadows = true, glow = [0, 0, 0, 0] } = {}) {
      const { eye, view } = camera(shot, viewport[2] / viewport[3]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(...viewport);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(...viewport);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.SCISSOR_TEST);

      if (shadows) {
        gl.disable(gl.DEPTH_TEST);
        gl.useProgram(table.id);
        gl.bindVertexArray(empty);
        gl.uniformMatrix4fv(table.at.view, false, view);
        gl.uniform4f(table.at.area, shot.focus[0], shot.focus[1], TABLE, TABLE);
        gl.uniform4fv(table.at.glow, glow);
        [contact, cast].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.texture); });
        gl.uniform1i(table.at.contact, 0);
        gl.uniform1i(table.at.thrown, 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(main.id);
      gl.uniformMatrix4fv(main.at.view, false, view);
      gl.uniform3fv(main.at.eye, eye);
      [engraving, engravingSoft].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.texture); });
      gl.uniform1i(main.at.engraving, 0);
      gl.uniform1i(main.at.engravingSoft, 1);
      for (const part of parts) {
        const color = part.color ?? [1, 1, 1];
        gl.uniform1i(main.at.surface, part.surface);
        gl.uniform3fv(main.at.colorA, color);
        gl.uniform3fv(main.at.colorB, part.colorTop ?? color);
        gl.uniform2fv(main.at.fade, part.fade ?? [-0.55, 0.5]);
        gl.uniform1f(main.at.engraved, part.ink ? 1 : 0);
        gl.uniform3fv(main.at.ink, part.ink ?? color);
        gl.uniform3f(main.at.center, 0, 0, 0);
        drawMesh(part.mesh);
      }
    }

    return { draw, setShadows, setEngraving };
  }

  return { create };
})();
