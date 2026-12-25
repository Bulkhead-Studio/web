/**
 * The water: a tank on one side of a wall that can be dragged. It never leaks, and it never loses a drop.
 *
 * Owns: the sloshing, the splashes, the letters that bend under water, the wall and its handle, and where the links sit.
 * INVARIANT: once the tank has filled, surface plus loose drops is always VOL, so the level is VOL / wall position (see shape).
 * WHY modes and not a grid of columns: sloshing modes of a closed basin (linear potential flow, finite depth) let long waves
 *     outrun short ones, as they do at sea. Units: the stage has area 1, lengths are fractions of sqrt(width * height).
 */
import FRAG from '../shaders/water.frag.glsl?raw';
import { cells } from './cells.js';
import GLYPHS from './glyphs.json';

const VERT = 'void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0,1);}';
const VOL = 0.29, MIN = 0.33, MAX = 0.92, G = 1.7, STEP = 1 / 120;
const N = 96, M = 200, MOST = 14;                          // modes, columns, loose drops
/* The entrance: a beat, then a surge that steepens as it runs from the left edge into the wall. */
const BEAT = 0.4, RUN = 0.58, FACE = 0.15;

const { PI, abs, ceil, cos, exp, floor, hypot, max, min, random, round, sin, sqrt, tanh } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
const smooth = (f, times) => {
  while (times--) {
    for (let j = 1, a = f[0]; j < f.length - 1; j++) {
      const h = f[j];
      f[j] = (a + 2 * h + f[j + 1]) / 4;
      a = h;
    }
  }
};

const COS = new Float32Array(M * N), SIN = new Float32Array(M * N), PUSH = new Float32Array(N);
for (let n = 0; n < N; n++) {
  PUSH[n] = (2 * (n & 1 ? 1 : -1)) / ((n + 1) * PI) ** 2;  // what a moving right-hand wall feeds each mode
  for (let j = 0; j < M; j++) {
    const a = ((n + 1) * PI * j) / (M - 1);
    COS[j * N + n] = cos(a);
    SIN[j * N + n] = sin(a);
  }
}

/* A letter whose ink is as wide as asked, in 1/1000 em, blended from the three widths traced by scripts/build-type.py. */
function outline({ c, p, w }, want) {
  const k = want > w[1] ? 1 : 0, t = clamp((want - w[k]) / (w[k + 1] - w[k]), 0, 1);
  const v = p[k].map((n, i) => n + (p[k + 1][i] - n) * t), path = new Path2D();
  let i = 0;
  for (const op of c) {
    if (op === 'M') path.moveTo(v[i++], -v[i++]);
    else if (op === 'L') path.lineTo(v[i++], -v[i++]);
    else if (op === 'Q') path.quadraticCurveTo(v[i++], -v[i++], v[i++], -v[i++]);
    else path.closePath();
  }
  return [path, w[k] + (w[k + 1] - w[k]) * t];
}

export function water(stage) {
  const $ = (s) => stage.querySelector(s);
  const canvas = $('canvas'), grip = $('.grip'), nav = $('.water-links'), movers = stage.querySelectorAll('.back, .wall, .ring, .grip');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- The tank ---- */
  const eta = new Float64Array(N), phi = new Float64Array(N); // surface height and surface potential of each mode
  const raw = new Float32Array(M), lean = new Float32Array(M), top = new Float32Array(M);
  const wall = { x: 0.5, v: 0, to: 0.5, aim: 0, om: 30, ze: 1 }; // x and to are fractions of the width, v is units per second
  const drops = [];
  let W = 0, H = 0, unit = 0, A = 0, B = 0, dpr = 1;       // stage in px, a unit in px, the stage in units
  let area = VOL, lift = 0, rms = 0, steep = 0, brake = 0, spray = 0, hush = 0, shove = 0;
  let pour = -1;                                           // seconds into the entrance, or -1 when the tank is live

  const mean = (f) => {
    let m = -(f[0] + f[M - 1]) / 2;
    for (let j = 0; j < M; j++) m += f[j];
    return m / (M - 1);
  };
  const height = (x) => {
    const f = clamp(x / (wall.x * A), 0, 0.9999) * (M - 1), i = floor(f);
    return top[i] + (top[i + 1] - top[i]) * (f - i);
  };
  function step(dt) {
    const p = wall.x * A, before = wall.v, k2 = wall.om * wall.om;
    const knock = shove * 25 * dt;                         // WHY: a force, not a jump in speed, or the water would not feel it
    shove -= knock;
    const weight = 0.012 * k2 * (top[M - 1] - area / p);
    const pull = k2 * (wall.to * A - p) - 2 * wall.ze * wall.om * (wall.v - 0.6 * wall.aim) + weight;
    wall.v = clamp(wall.v + pull * dt + knock, -1.5, 1.5);
    wall.x += (wall.v * dt) / A;
    wall.aim *= exp(-18 * dt);
    brake *= exp(-0.9 * dt);
    const X = wall.x * A, D = area / X, push = (wall.v - before) * X;
    let e = 0;
    for (let n = 0; n < N; n++) e += eta[n] * eta[n];
    rms = sqrt(e / 2);
    // Big seas and steep ones lose energy as if they broke; the last invisible swell is put to bed.
    const drag = 0.7 + brake + 7 * rms + (rms * unit < 0.7 ? 3 : 0), thick = 1.4e-4 + 5e-4 * min(steep, 3);
    for (let n = 0; n < N; n++) {
      const k = ((n + 1) * PI) / X;
      phi[n] = (phi[n] - G * eta[n] * dt - push * PUSH[n]) * exp(-(drag + thick * k * k) * dt);
      eta[n] += k * tanh(k * D) * phi[n] * dt;
    }
  }
  /* Push the surface: w lifts a bump of width s at x, u drags it sideways. */
  function kick(x, s, w, u) {
    const X = wall.x * A, D = max(area / X, 0.05);
    for (let n = 0; n < N; n++) {
      const k = ((n + 1) * PI) / X, bump = ((5.013 * s) / X) * exp((-k * k * s * s) / 2);
      phi[n] += (bump * (w * cos(k * x) - u * k * s * sin(k * x))) / (k * tanh(k * D));
    }
  }
  /* The deckhead and the bottom are soft: slack() is the slope of limit(). */
  const limit = (y) => {
    if (y > 0.86 * B) return 0.99 * B - 0.13 * B * exp((0.86 * B - y) / (0.13 * B));
    return y < 0.06 * B ? 0.06 * B * exp(y / (0.06 * B) - 1) : y;
  };
  const slack = (y) => {
    if (y > 0.86 * B) return exp((0.86 * B - y) / (0.13 * B));
    return y < 0.06 * B ? exp(y / (0.06 * B) - 1) : 1;
  };
  /* Modes to columns, then lift the whole surface until its mean is the level again. */
  function shape() {
    const X = wall.x * A, D = drops.reduce((sum, d) => sum - PI * d.r * d.r, area) / X, dx = X / (M - 1);
    steep = 0;
    for (let j = 0, q = 0; j < M; j++) {
      let h = 0, l = 0;
      for (let n = 0; n < N; n++, q++) {
        h += eta[n] * COS[q];
        l -= eta[n] * SIN[q];
      }
      raw[j] = h;
      lean[j] = l / dx;
      if (j) steep = max(steep, lean[j - 1] - lean[j]);
    }
    // Real crests are drawn together. Never so far that the surface folds over itself.
    const draw = steep > 0.7 ? 0.7 / steep : 1;
    for (let j = 0, i = 0; j < M; j++) {
      while (i < M - 2 && i + 1 + draw * lean[i + 1] < j) i++;
      const a = i + draw * lean[i], b = i + 1 + draw * lean[i + 1];
      top[j] = D + raw[i] + (raw[i + 1] - raw[i]) * clamp((j - a) / (b - a), 0, 1);
    }
    smooth(top, 2);
    for (let i = 0; i < 5; i++) {
      let m = 0, s = 0;
      for (let j = 0; j < M; j++) {
        const c = j % (M - 1) ? 1 : 0.5;
        m += c * limit(top[j] + lift);
        s += c * slack(top[j] + lift);
      }
      lift -= (m / (M - 1) - D) / max(0.15, s / (M - 1));
    }
    for (let j = 0; j < M; j++) top[j] = limit(top[j] + lift);
  }
  /* A wall driven hard into the water stores up a splash. The crest spends it: a few round drops thrown back over the tank. */
  function splash(dt) {
    const X = wall.x * A;
    spray = min(spray + max(0, -wall.v - 0.55) * 16 * dt, 7);
    if (spray < 1 || drops.length >= MOST || wall.v < -0.85 || (hush -= dt) > 0) return;
    let j = 0;
    for (let i = 1; i < M; i++) if (top[i] >= top[j]) j = i;
    const crest = top[j];
    if (crest < 0.6 * B || crest - area / X < 0.14) {
      spray *= exp(-4 * dt);
      return;
    }
    while (j && top[j] > crest - 0.025) j--;               // the leading shoulder
    spray--;
    hush = 0.03 + random() * 0.05;
    const r = 0.006 + 0.013 * random() ** 1.6, x = clamp((X * j) / (M - 1), r, X - r - 0.008);
    const u = 0.6 * min(wall.v, 0) - 0.15 - random() * 0.7;
    const v = min(0.2 + random() * 0.5, sqrt(2 * G * max(0.004, 0.95 * B - crest)));
    drops.push({ x, y: height(x) - r, r, u, v });
  }
  /* Drops stay on the wet side and give the surface a knock when they come back. */
  function fly(dt) {
    const X = wall.x * A;
    for (let i = drops.length; i--; ) {
      const d = drops[i];
      d.v -= G * dt;
      d.y += d.v * dt;
      d.x += d.u * dt;
      if (d.x > X - d.r - 0.006) {
        d.x = X - d.r - 0.006;
        d.u = min(d.u, wall.v, 0);
      }
      if (d.x < d.r) {
        d.x = d.r;
        d.u = -d.u * 0.3;
      }
      if (d.v >= 0 || d.y >= height(d.x) - d.r * 0.5) continue;
      kick(d.x, d.r * 1.5 + 0.008, d.v * d.r * 10, 0);
      drops.splice(i, 1);
    }
  }

  /* ---- The entrance ----
     What would pass the wall is folded back, so it climbs instead of leaking. When the crest is on the wall the tank takes over
     its shape and its speed. */
  function surge(z, u) {
    if (z <= 0) return 0;
    const face = FACE + 0.13 * (1 - u), crest = 0.5 + 0.16 * u, toe = 0.01 * min(1, z / 0.04);
    return B * (z < face ? toe + (crest - toe) * (z / face) ** 2.2 : 0.47 + (crest - 0.47) * exp(-(((z - face) / 0.14) ** 1.3)));
  }
  function flood(t) {
    const X = wall.x * A, run = max(0, (t - BEAT) / RUN), h = new Float64Array(M);
    for (let j = 0; j < M; j++) {
      const x = (X * j) / (M - 1), y = surge(X * run - x, min(1, run)) + surge(X * (run - 2) + x, min(1, run));
      h[j] = y > 0.5 * B ? limit(y) : y;
    }
    smooth(h, 4);
    return h;
  }
  function handover() {
    const h = flood(pour), g = flood(pour - 0.01), X = wall.x * A;
    for (let n = 0; n < N; n++) {
      const k = ((n + 1) * PI) / X, part = (f) => 2 * mean(f.map((v, j) => v * COS[j * N + n]));
      eta[n] = part(h);
      phi[n] = (eta[n] - part(g)) / 0.01 / (k * tanh(k * 0.5 * B));
    }
    area = max(mean(h) * X, 0.001);
    brake = 2.4;
    spray = 5 * min(1, area / VOL);
    pour = -1;
    if (!touched) {                                        // the wall takes the blow, and holds
      spring(17, 0.4);
      shove = 0.22;
    }
    setTimeout(nudge, 4400);
  }

  /* ---- Paint ---- */
  let gl = null, at = {}, soaked = false, links = 0;
  const strip = new Float32Array(M * 4), blobs = new Float32Array(MOST * 3);

  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) return;
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\n' + source);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      gl = null;
      return;
    }
    gl.useProgram(p);
    gl.bindVertexArray(gl.createVertexArray());
    at = Object.fromEntries(['surf', 'type', 'size', 'drop', 'wall', 'drops'].map((n) => [n, gl.getUniformLocation(p, n)]));
    for (const [slot, filter] of [[1, gl.LINEAR], [0, gl.NEAREST]]) {
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.uniform1i(at.surf, 0);
    gl.uniform1i(at.type, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, M, 1, 0, gl.RGBA, gl.FLOAT, null);
  }
  /* The box each letter fills: most of the cell its flag flew in. */
  function boxes() {
    const g = cells(W, H), w = g.w * 0.895, h = g.h * 0.885;
    return { columns: g.columns, w, h, em: h / 688, at: (i) => g.at(i).map((n, k) => n + (k ? (g.h - h) / 2 : (g.w - w) / 2)) };
  }
  function compose() {
    if (!gl) return;
    const c = document.createElement('canvas'), k = c.getContext('2d'), b = boxes();
    c.width = canvas.width;
    c.height = canvas.height;
    k.fillRect(0, 0, c.width, c.height);
    k.fillStyle = '#fff';
    GLYPHS.forEach((glyph, i) => {
      const [x, y] = b.at(i), [path, wide] = outline(glyph, b.w / b.em);
      k.setTransform(b.em * dpr, 0, 0, b.em * dpr, (x + (b.w - wide * b.em) / 2) * dpr, (y + b.h) * dpr);
      k.fill(path);
    });
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c);
  }
  /* The links are cut into letters that stay dry: the foot of the L, or two bars of the E when the stage is tall. */
  function engrave() {
    const b = boxes(), tall = b.columns < 4, [x, y] = b.at(tall ? 5 : 2), base = y + b.h, pad = max(8, b.w * 0.04);
    const [first, second] = nav.children, foot = base - (tall ? 85 : 94) * b.em;
    const put = (el, left, middle) => {
      el.style.setProperty('left', left.toFixed(1) + 'px');
      el.style.setProperty('top', middle.toFixed(1) + 'px');
    };
    links = x + pad;
    if (tall) {
      put(first, links, foot);
      put(second, links, base - 602 * b.em);
    } else if (first.offsetWidth + second.offsetWidth + pad * 4 > b.w) {
      put(first, links, foot - first.offsetHeight * 0.52);
      put(second, links, foot + first.offsetHeight * 0.52);
    } else {
      put(first, links, foot);
      put(second, x + b.w - pad - second.offsetWidth, foot);
    }
  }
  /* Blur one channel of the strip into the next: the deeper you look, the less of the chop you see. Slopes change sign in a
     mirror. INVARIANT: the blur is wider than the bend it feeds (q in the shader), so letters flow and never tear. */
  function soften(from, r) {
    for (let j = 0; j < M; j++) {
      let s = 0;
      for (let i = -r; i <= r; i++) {
        let k = j + i, g = 1 + r - abs(i);
        if (k < 0) {
          k = -k;
          g = -g;
        } else if (k >= M) {
          k = 2 * M - 2 - k;
          g = -g;
        }
        s += g * strip[k * 4 + from];
      }
      strip[j * 4 + from + 1] = s / (r + 1) ** 2;
    }
  }
  function paint() {
    const X = wall.x * W, wet = X > links - 28;            // blending costs a pass, so it is on only while water can reach the links
    for (const el of movers) el.style.setProperty('--x', X.toFixed(2) + 'px');
    if (wet !== soaked) stage.classList.toggle('soaked', (soaked = wet));
    if (!gl) return;
    const w = canvas.width, h = canvas.height, k = unit * dpr, dx = (wall.x * A) / (M - 1);
    for (let j = 0; j < M; j++) {
      const r = min(j + 1, M - 1), l = max(j - 1, 0);
      strip[j * 4] = h - top[j] * k;
      strip[j * 4 + 1] = (top[r] - top[l]) / (dx * (r - l));
    }
    soften(1, round(0.028 / dx));
    soften(2, round(0.075 / dx));
    drops.forEach((d, i) => blobs.set([d.x * k, h - d.y * k, d.r * k], i * 3));
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, M, 1, gl.RGBA, gl.FLOAT, strip);
    gl.uniform3f(at.size, w, h, k);
    gl.uniform1f(at.wall, X * dpr);
    gl.uniform3fv(at.drop, blobs);
    gl.uniform1i(at.drops, drops.length);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ---- Time ---- */
  let raf = 0, last = 0, rest = 0, busy = 0, touched = false, hold = null, on = false, inView = true;
  const awake = () => on && inView && !document.hidden;
  function surface() {
    if (pour >= 0) top.set(flood(pour));
    else shape();
  }
  function advance(dt) {
    busy -= dt;
    for (rest += dt; rest >= STEP; rest -= STEP) {
      if (pour >= 0) {
        pour += STEP;
        if ((pour - BEAT) / RUN >= 1 + FACE / (wall.x * A)) handover();
      } else {
        area += (VOL - area) * 5 * STEP;
        if (abs(area - VOL) < 1e-5) area = VOL;
        step(STEP);
      }
      fly(STEP);
    }
    splash(dt);
    surface();
  }
  const still = () => busy < 0 && pour < 0 && !hold && !drops.length && area === VOL
    && rms * unit < 0.04 && abs(wall.v) * unit < 0.2 && abs(wall.to - wall.x) * W < 0.02;
  function frame(now) {
    raf = 0;
    if (calm.matches) return settle();                     // Chrome does not announce a change that has already been read
    const dt = min((now - last) / 1000, 0.05);
    last = now;
    if (dt > 0) advance(dt);
    if (still()) return settle();
    paint();
    raf = requestAnimationFrame(frame);
  }
  function wake() {
    busy = 0.5;                                            // WHY: a push has no height yet, and must not be mistaken for calm
    if (raf || !W || !awake()) return;
    if (calm.matches) return settle();
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function sleep() {
    cancelAnimationFrame(raf);
    raf = 0;
  }
  const refresh = () => {
    if (awake()) wake();
    else sleep();
  };
  /* Everything where it belongs, flat, on whole pixels, and nothing left running. */
  function settle() {
    sleep();
    eta.fill(0);
    phi.fill(0);
    drops.length = 0;
    area = VOL;
    pour = -1;
    lift = rms = spray = shove = wall.v = wall.aim = 0;
    wall.x = round(wall.to * W * dpr) / dpr / W;
    shape();
    paint();
  }
  function resize() {
    if (!stage.clientWidth || !stage.clientHeight) return;
    const first = !W;
    W = stage.clientWidth;
    H = stage.clientHeight;
    unit = sqrt(W * H);
    A = W / unit;
    B = H / unit;
    dpr = min(devicePixelRatio || 1, 2);
    canvas.width = round(W * dpr);
    canvas.height = round(H * dpr);
    engrave();
    compose();
    if (first && !calm.matches) pour = 0;                  // the tank stays dry until the scene is on
    if (calm.matches || (!first && !raf && still())) return settle();
    surface();
    paint();
    wake();
  }

  /* ---- Hands ---- */
  const spring = (om, ze) => Object.assign(wall, { om, ze });
  /* Any input takes over from the entrance. */
  function claim() {
    touched = true;
    if (pour >= 0) handover();
  }
  /* Nobody has touched it yet: the wall gives itself away, once. */
  function nudge() {
    if (touched || calm.matches) return;
    if (!awake()) return void setTimeout(nudge, 4000);
    spring(11, 0.5);
    shove = -0.6;
    wake();
  }
  function set(x) {
    wall.to = clamp(x, MIN, MAX);
    const percent = round(wall.to * 100);
    grip.setAttribute('aria-valuenow', percent);
    grip.setAttribute('aria-valuetext', `Wall at ${percent}%, water at ${round((VOL / wall.to) * 100)}%`);
  }
  const spot = (e) => {
    const r = stage.getBoundingClientRect();
    return [(e.clientX - r.left) / W, (r.bottom - e.clientY) / unit];
  };
  grip.addEventListener('pointerdown', (e) => {
    if (e.button || !W) return;
    grip.setPointerCapture(e.pointerId);
    claim();
    spring(30, 1);
    hold = { off: wall.x - spot(e)[0], t: e.timeStamp };
    wake();
  });
  grip.addEventListener('pointermove', (e) => {
    if (!hold) return;
    const from = wall.to, dt = max(e.timeStamp - hold.t, 4) / 1000;
    hold.t = e.timeStamp;
    set(spot(e)[0] + hold.off);
    wall.aim += (((wall.to - from) * A) / dt - wall.aim) * 0.5;
    wake();
  });
  const release = () => {
    if (!hold) return;
    hold = null;
    wall.aim = 0;
    spring(17, 0.55);
    wake();
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) grip.addEventListener(type, release);
  grip.addEventListener('keydown', (e) => {
    const keys = { ArrowLeft: -0.04, ArrowDown: -0.04, ArrowRight: 0.04, ArrowUp: 0.04, PageDown: -0.16, PageUp: 0.16, Home: -1, End: 1 };
    const by = keys[e.key];
    if (!by || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    claim();
    spring(13, 0.75);
    set(wall.to + by);
    wake();
  });
  /* A pointer pulled through the surface ruffles it. */
  let hand = null;
  stage.addEventListener('pointerleave', () => (hand = null));
  stage.addEventListener('pointermove', (e) => {
    const from = hand, to = (hand = W ? spot(e) : null);
    if (!from || !to || hold || pour >= 0 || calm.matches) return;
    const dx = (to[0] - from[0]) * A, dy = to[1] - from[1], n = min(12, ceil(hypot(dx, dy) / 0.02));
    for (let i = 1; i <= n; i++) {
      const x = from[0] * A + (dx * i) / n, y = from[1] + (dy * i) / n;
      const near = x < wall.x * A ? 1 - abs(y - height(x)) / 0.045 : 0;
      if (near <= 0) continue;
      kick(x, 0.026, clamp(dy / n, -0.02, 0.02) * near * 5, clamp(dx / n, -0.02, 0.02) * near * 5);
      wake();
    }
  });

  /* ---- Start ---- */
  set(0.5);
  setup();
  resize();
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    gl = null;
    stage.dispatchEvent(new Event('lost', { bubbles: true }));
  });
  canvas.addEventListener('webglcontextrestored', () => {
    setup();
    resize();
  });
  calm.addEventListener('change', () => W && calm.matches && settle());
  document.addEventListener('visibilitychange', refresh);
  document.fonts.ready.then(() => W && engrave());
  new ResizeObserver(() => (stage.clientWidth !== W || stage.clientHeight !== H) && resize()).observe(stage);
  new IntersectionObserver((e) => {
    inView = e[e.length - 1].isIntersecting;
    refresh();
  }, { threshold: 0.15 }).observe(stage);

  return {
    get ok() {
      return !!gl;
    },
    set on(value) {
      if (value === on) return;
      on = value;
      refresh();
    },
  };
}
