/**
 * The flags: BULKHEAD in the International Code of Signals (Pub. 102, page 22), eight compartments of cloth.
 *
 * Owns: the springs that open a flag, the cloth (folds, ripples, unfurling) on its WebGL canvas, and turning the pilot flag, H,
 *       "I have a pilot on board", into a page and back.
 * Excludes: when the flags are struck and what the address bar says (trip.js); what the page says (agent-page.js); the flat
 *       flags underneath (signals.css).
 * INVARIANT: one set of springs drives both the DOM grid and the cloth, so words and fabric cannot drift apart.
 * INVARIANT: without WebGL the flat CSS flags are the page, and complete.
 */
import FRAG from '../shaders/cloth.frag.glsl?raw';
import VERT from '../shaders/cloth.vert.glsl?raw';
import { cells } from './cells.js';

const PILOT = 4;                                           // H
const A = 6;                                               // the flag that carries the studio's name when the stage is tall
const CALM = 0.13;                                         // fold depth of cloth at rest
const NX = 60, NY = 52, CELLS = NX * NY;                   // the membrane each flag ripples on
/* Tracks: four columns, four rows, the gap between compartments, and where the pilot flag divides. */
const COL = 0, ROW = 4, GAP = 8, SPLIT = 9, TRACKS = 10;
/* Set width of "Bulkhead" in em at each font-stretch, so the name can be squeezed by the same walls as its flag. */
const BULK = [[62, 3.0], [75, 3.48], [87.5, 3.95], [100, 4.42], [112.5, 4.96], [125, 5.5]];

const { abs, ceil, exp, floor, hypot, max, min, random, round, sin, sqrt, PI } = Math;
const clamp = (n, a, b) => min(b, max(a, n));
const css = (el, name, value) => el.style.setProperty(name, value);
const px = (n) => n.toFixed(2) + 'px';

export function signals(stage) {
  const $ = (s) => stage.querySelector(s);
  const grid = $('.flags'), agent = $('.agent'), name = $('.name'), canvas = $('canvas');
  const flags = [...stage.querySelectorAll('.flag')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- Layout ---- */
  let W = 1, H = 1, tall = false, seam = 3, gx = 2.3, gy = 1.4, namePad = 12, nameSize = 16;
  let view = stage.classList.contains('agent-os') ? 'agent-os' : 'home';
  let open = -1, turning = false, laid = false;
  const x = new Float64Array(TRACKS), v = new Float64Array(TRACKS), to = new Float64Array(TRACKS);
  const rect = flags.map(() => [0, 0, 1, 1]);              // x, y, w, h of each compartment in px
  const cols = () => (tall ? 2 : 4), rows = () => (tall ? 4 : 2);
  const cell = (i) => (tall ? [i & 1, i >> 1] : [i & 3, i >> 2]);

  function measure() {
    const b = stage.getBoundingClientRect();
    if (!b.width) return;
    W = b.width;
    H = b.height;
    tall = W < H;
    seam = cells(W, H).seam;
    const g = getComputedStyle(grid), n = getComputedStyle(name);
    gx = +g.getPropertyValue('--gx');
    gy = +g.getPropertyValue('--gy');
    nameSize = parseFloat(n.fontSize);
    namePad = parseFloat(n.paddingLeft);
  }
  function aim() {
    const home = view === 'home', hit = home ? open : PILOT, [c, r] = hit < 0 ? [-1, -1] : cell(hit);
    const share = (base, n, k, grow) => {
      const big = home ? grow : 1, rest = home ? 1 : 0, sum = k < 0 ? n : rest * (n - 1) + big;
      for (let j = 0; j < 4; j++) to[base + j] = j < n ? (j === k ? big : rest) / sum : 0;
    };
    share(COL, cols(), c, gx);
    share(ROW, rows(), r, gy);
    to[GAP] = home ? 1 : 0;
    to[SPLIT] = home || !tall ? 0.5 : 0.72;
    // No room left for the name, even at its narrowest.
    name.classList.toggle('tight', home && (((W - seam * (cols() - 1)) * to[COL]) / 2 - namePad * 1.3) / nameSize < 2.95);
    laid = false;
  }
  function spring(dt) {
    const [k, d] = turning ? [82, 17.4] : [150, 21];
    let busy = false;
    for (let s = 0; s < 4; s++) {
      for (let i = 0; i < TRACKS; i++) {
        v[i] += (((to[i] - x[i]) * k - v[i] * d) * dt) / 4;
        x[i] += (v[i] * dt) / 4;
      }
    }
    for (let i = 0; i < TRACKS; i++) busy ||= abs(to[i] - x[i]) > 0.0004 || abs(v[i]) > 0.002;
    return busy;
  }
  function snap() {
    x.set(to);
    v.fill(0);
  }
  function place(done) {
    const gap = seam * max(0, x[GAP]), d = devicePixelRatio || 1, q = done ? (n) => round(n * d) / d : (n) => n;
    const lay = (n, base, size) => {
      const at = [], len = [];
      let sum = 0, p = 0;
      for (let j = 0; j < n; j++) sum += max(0, x[base + j]);
      for (let j = 0; j < n; j++) {
        at[j] = p;
        len[j] = (max(0, x[base + j]) / sum) * (size - gap * (n - 1));
        p += len[j] + gap;
      }
      return [at, len];
    };
    const [cx, cw] = lay(cols(), COL, W), [ry, rh] = lay(rows(), ROW, H);
    css(grid, 'grid-template-columns', cw.map(px).join(' '));
    css(grid, 'grid-template-rows', rh.map(px).join(' '));
    css(grid, 'gap', px(gap));
    css(flags[PILOT], '--split', (x[SPLIT] * 100).toFixed(2) + '%');
    for (let i = 0; i < 8; i++) {
      const [a, b] = cell(i), l = q(cx[a]), t = q(ry[b]);
      rect[i] = [l, t, q(cx[a] + cw[a]) - l, q(ry[b] + rh[b]) - t];
    }
    const room = (cw[0] / 2 - namePad * 1.8) / nameSize;
    let k = 1;
    while (k < BULK.length - 1 && BULK[k][1] < room) k++;
    const [s0, w0] = BULK[k - 1], [s1, w1] = BULK[k];
    css(name, 'font-stretch', clamp(s0 + ((room - w0) / (w1 - w0)) * (s1 - s0), 62, 125).toFixed(1) + '%');
    // Agent OS is printed on the pilot flag: revealed by its compartment, its black type only ever on the white half.
    const [l, t, w, h] = rect[PILOT], full = x[GAP] < 0.002;
    css(agent, 'clip-path', full ? 'none' : `inset(${px(t)} ${px(W - l - w)} ${px(H - t - h)} ${px(l)})`);
    css(agent, '--cut', full ? '0px' : `calc(100% - ${px(l + w * x[SPLIT])})`);
  }

  /* ---- Wind: folds that travel while it blows, and a small damped membrane per flag for ripples ---- */
  const hgt = new Float32Array(CELLS * 8), vel = new Float32Array(CELLS * 8);
  // a, b: fold depth at the hoist and the fly. p: how far unfurled, on its way to goal.
  const wind = flags.map((_, i) => ({ a: CALM, b: CALM, phase: i * 2.1, puff: 0, p: 1, pv: 0, goal: 1, wait: 0, live: 0 }));
  let gust = null, hoisting = false, leaving = false, held = new Array(8).fill(1);

  const size = (i) => sqrt(rect[i][2] * rect[i][3]);
  /* Squeezed cloth has slack and folds deeper; an open flag is drawn taut, which also keeps the ground flat behind its words. */
  const slack = (i) => CALM + clamp((1 - rect[i][2] / (W / cols())) * 0.9, -0.07, 0.5) + max(0, 1 - wind[i].p) * 0.9;
  const breeze = (at) => {
    const s = gust ? (gust.t * 1.45 - at) / 0.62 : 0;
    return s > 0 && s < 1 ? gust.s * sin(PI * s) ** 2 : 0;
  };
  /* Push the cloth away at a point, harder ahead of the movement than behind it. */
  function poke(i, atX, atY, dx, dy, s, wide = 0.1) {
    const [l, t, w, h] = rect[i];
    if (w < 9 || h < 9) return;
    const R = wide * size(i), o = i * CELLS, sx = w / NX, sy = h / NY, len = hypot(dx, dy) || 1;
    const cx = (atX - l) / sx, cy = (atY - t) / sy, ex = (2.6 * R) / sx, ey = (2.6 * R) / sy;
    for (let r = max(0, floor(cy - ey)); r < min(NY, cy + ey); r++) {
      for (let c = max(1, floor(cx - ex)); c < min(NX, cx + ex); c++) {
        const a = ((c + 0.5 - cx) * sx) / R, b = ((r + 0.5 - cy) * sy) / R, d = a * a + b * b;
        // It sums to nothing: it makes waves, it does not move the sheet.
        vel[o + r * NX + c] += s * exp(-d) * (0.8 * (d - 1) + (1.1 * (a * dx + b * dy)) / len);
      }
    }
    wind[i].live = 1;
  }
  function hush(i) {
    vel.fill(0, i * CELLS, (i + 1) * CELLS);
    hgt.fill(0, i * CELLS, (i + 1) * CELLS);
    wind[i].live = 0;
  }
  /* One step of the membrane: held at the hoist, free on the other three sides. */
  function ripple(i, dt) {
    const [, , w, h] = rect[i], o = i * CELLS;
    if (w < 9 || h < 9) return hush(i);
    const c = 0.85 * size(i) * dt, keep = exp(-2.1 * dt);
    const ax = min(0.42, ((c * NX) / w) ** 2) / dt, ay = min(0.42, ((c * NY) / h) ** 2) / dt;
    for (let r = 0, k = o; r < NY; r++, k++) {
      for (let q = 1; q < NX; q++) {
        const z = hgt[++k], right = q < NX - 1 ? hgt[k + 1] : z, up = r ? hgt[k - NX] : z, down = r < NY - 1 ? hgt[k + NX] : z;
        vel[k] += (hgt[k - 1] + right - 2 * z) * ax + (up + down - 2 * z) * ay - z * 5 * dt;
      }
    }
    let most = 0;
    for (let k = o; k < o + CELLS; k++) {
      vel[k] *= keep;
      hgt[k] += vel[k] * dt;
      most = max(most, abs(hgt[k]) + abs(vel[k]) * 0.1);
    }
    if (most < 0.012) hush(i);                             // below what the eye can see
  }
  function blow(dt) {
    let busy = !!gust;
    if (gust && (gust.t += dt) > 1.7) gust = null;
    for (let i = 0; i < 8; i++) {
      const f = wind[i], [l, , w] = rect[i], lag = cell(i)[1] * 0.07, base = slack(i);
      f.puff *= exp(-1.7 * dt);
      if (f.puff < 0.01) f.puff = 0;
      const a = base + breeze(l / W + lag) + f.puff * 0.5, b = base + breeze((l + w) / W + lag) + f.puff;
      f.a += (a - f.a) * (1 - exp(-dt * (a > f.a ? 7 : 2.2)));
      f.b += (b - f.b) * (1 - exp(-dt * (b > f.b ? 7 : 2.2)));
      f.phase += dt * 13 * max(0, f.b - base);             // folds travel only while there is wind to carry them
      if (f.puff || abs(a - f.a) + abs(b - f.b) > 0.008) busy = true;
      else {
        f.a = a;
        f.b = b;
      }
      if (f.wait > 0) {
        f.wait -= dt;
        busy = true;
      } else if (f.p !== f.goal || f.pv) {                 // unfurl from the hoist, or be struck back to it
        const before = f.p;
        for (let n = 0; n < 4; n++) {
          f.pv += (((f.goal - f.p) * 130 - f.pv * 15) * dt) / 4;
          f.p += (f.pv * dt) / 4;
        }
        if (f.p < 0) {
          f.p = 0;
          f.pv = max(0, f.pv);
        }
        if (before < 1 && f.p >= 1) f.puff = 0.6;          // the cloth fills as it runs out
        if (abs(f.goal - f.p) + abs(f.pv) * 0.1 < 0.002) {
          f.p = f.goal;
          f.pv = 0;
        }
        busy = true;
      }
      if (!f.live) continue;
      if (gl) {
        ripple(i, dt / 2);
        if (f.live) ripple(i, dt / 2);
      } else hush(i);
      busy = true;
    }
    return busy;
  }

  /* ---- Cloth: eight quads, one shader ---- */
  let gl = null, U = {}, fine = 1, slow = 0;
  const rects = new Float32Array(32), folds = new Float32Array(32), rippled = new Float32Array(8);

  function rig() {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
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
    U = Object.fromEntries(['V', 'R', 'A', 'L', 'P', 'S', 'px', 'N', 'M'].map((k) => [k, gl.getUniformLocation(p, k)]));
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, NX, NY * 8);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);                             // between and behind the flags is the wall
    const style = getComputedStyle(stage), linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const palette = ['--red', '--white', '--yellow', '--blue', '--black'].flatMap((k) => {
      const n = parseInt(style.getPropertyValue(k).trim().slice(1), 16);
      return [n >> 16, (n >> 8) & 255, n & 255].map((c) => linear(c / 255));
    });
    gl.uniform3fv(U.P, palette);
  }
  /* Moving frames at 1.5x and 4 Mpx at most, less on a slow GPU; the still one that stays up at 2x. */
  function draw(done) {
    if (!gl) return flags.forEach((f, i) => css(f, '--p', wind[i].p));
    const dpr = devicePixelRatio || 1, k = done ? min(dpr, 2) : min(dpr, 1.5, sqrt(4e6 / (W * H))) * fine;
    const cw = round(W * k), ch = round(H * k);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
      gl.viewport(0, 0, cw, ch);
    }
    wind.forEach((f, i) => {
      rects.set(f.p < 0.012 ? [0, 0, 0, 0] : rect[i].map((n) => n * k), i * 4);
      folds.set([f.a, f.b, f.phase, f.p], i * 4);
      rippled[i] = f.live;
    });
    if (rippled.some((n) => n)) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NX, NY * 8, gl.RED, gl.FLOAT, hgt);
    gl.uniform2f(U.V, cw, ch);
    gl.uniform4fv(U.R, rects);
    gl.uniform4fv(U.A, folds);
    gl.uniform1fv(U.L, rippled);
    gl.uniform1f(U.S, x[SPLIT]);
    gl.uniform1f(U.px, max(1, k * 0.8));
    gl.uniform1f(U.M, namePad * 0.66 * k);
    gl.uniform1f(U.N, 1 + 0.7 * (1 - clamp(x[GAP], 0, 1))); // a bigger flag has more folds
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 8);
  }

  /* ---- Loop: runs only while something moves, then sleeps until the next gust. Struck flags need no wind. ---- */
  let raf = 0, last = 0, timer = 0, inView = true;
  const alive = () => gl && !calm.matches;
  const awake = () => inView && !document.hidden;
  function wake() {
    if (raf || !awake()) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  }
  function sleep() {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    raf = 0;
  }
  function frame(now) {
    const ms = last ? now - last : 16, dt = min(0.034, ms / 1000);
    last = now;
    raf = 0;
    if (calm.matches) {                                    // Chrome does not announce a change that has already been read
      finish();
      return settle();
    }
    slow = max(0, slow + (ms > 24 ? 1 : -1));
    if (slow > 12 && fine > 0.6) {
      fine *= 0.75;
      slow = 0;
    }
    let busy = false;
    if (!laid) {
      if (spring(dt)) {
        busy = true;
        place(false);
      } else {
        snap();
        place(true);
        laid = true;
      }
    }
    if (blow(dt)) busy = true;
    if (hoisting) {
      const [shown, enough] = view === 'home' ? [tall ? A : PILOT, 0.8] : [PILOT, 0.97];
      if (wind[shown].p > enough) stage.classList.remove('hoisting');
      hoisting = wind.some((f) => f.p !== f.goal);
      if (!hoisting) {
        stage.classList.remove('hoisting');
        fine = 1;                                          // a busy page load is not a slow GPU
      }
    }
    if (leaving && wind[PILOT].p < 0.03) landed();
    draw(!busy);
    if (busy) raf = requestAnimationFrame(frame);
    else if (alive() && wind.some((f) => f.p > 0.012)) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        gust = { t: 0, s: view === 'home' ? 0.6 : 0.35 };
        wake();
      }, 4500 + random() * 4000);
    }
  }
  /* Straight to the final picture: first paint, resize, reduced motion. */
  function settle() {
    aim();
    snap();
    place(true);
    laid = true;
    wind.forEach((f, i) => {
      hush(i);
      f.puff = 0;
      f.a = f.b = slack(i);
    });
    draw(true);
  }
  function move() {
    clearTimeout(timer);
    if (calm.matches) return settle();
    aim();
    wake();
  }
  /* First load: each flag unfurls from its hoist, in reading order. Any input finishes it at once. */
  function hoist() {
    hoisting = true;
    stage.classList.add('hoisting');
    wind.forEach((f, i) => {
      f.p = f.pv = 0;
      f.wait = view === 'home' ? i * 0.07 : 0;
    });
  }
  function finish() {
    if (!hoisting) return;
    hoisting = false;
    stage.classList.remove('hoisting');
    for (const f of wind) {
      f.p = f.goal;
      f.pv = f.wait = 0;
    }
    wake();
  }

  /* ---- Opening a flag: pointing, tabbing or tapping ---- */
  function mark() {
    flags.forEach((f, i) => {
      f.classList.toggle('open', i === open);
      if (f.localName === 'button') f.setAttribute('aria-expanded', i === open);
    });
  }
  function show(i) {
    if (i === open || view !== 'home') return;
    open = i;
    turning = false;
    mark();
    move();
  }
  const at = (e) => flags.indexOf(e.target.closest?.('.flag'));
  const under = (a, b) => rect.findIndex(([l, t, w, h]) => a >= l && a < l + w && b >= t && b < t + h);
  const spot = (e) => {
    const b = stage.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  let mx = -1, my = -1, travel = 0, before = -1, touch = false;

  stage.addEventListener('pointermove', (e) => {
    const [a, b] = spot(e), fresh = mx < 0, dx = fresh ? 0 : a - mx, dy = fresh ? 0 : b - my, d = hypot(dx, dy);
    if (!fresh && !d) return;
    const ox = mx, oy = my;
    mx = a;
    my = b;
    if (hoisting) {                                        // a nudge is not input; a move is
      if ((travel += d) < 24) return;
      finish();
    }
    if (e.pointerType !== 'touch' && at(e) >= 0) show(at(e));
    if (!alive() || !d || d > W / 2) return;
    // A fast sweep leaves an unbroken wake.
    const n = min(8, ceil(d / (0.12 * size(max(0, under(a, b))))));
    for (let s = 1; s <= n; s++) {
      const sx = ox + (dx * s) / n, sy = oy + (dy * s) / n, i = under(sx, sy);
      if (i >= 0) poke(i, sx, sy, dx, dy, min(9, (d / n / size(i)) * 80));
    }
    wake();
  });
  stage.addEventListener('pointerleave', (e) => {
    mx = -1;
    if (e.pointerType !== 'touch') show(flags.findIndex((f) => f.matches(':focus-visible')));
  });
  stage.addEventListener('pointerdown', (e) => {
    finish();
    touch = e.pointerType === 'touch';
    before = open;
    [mx, my] = spot(e);
    const i = under(mx, my);
    if (!alive() || i < 0 || view !== 'home') return;
    poke(i, mx, my, 0, 0, 26, 0.11);
    wake();
  });
  addEventListener('wheel', finish, { passive: true });
  addEventListener('keydown', (e) => {
    finish();
    if (e.key !== 'Escape') return;
    if (view === 'home') show(-1);
    else turn('home');
  });
  grid.addEventListener('focusin', (e) => {
    const i = at(e);
    if (i < 0 || !e.target.matches(':focus-visible')) return;
    wind[i].puff = 0.45;                                   // no pointer to stir it, so it catches a puff
    show(i);
  });
  grid.addEventListener('focusout', (e) => mx < 0 && !grid.contains(e.relatedTarget) && show(-1));
  stage.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const i = at(e), tapped = touch && e.detail > 0, link = e.target.closest('[data-turn]');
    if (tapped && i >= 0 && before !== i) {                // the first tap opens, the second follows
      e.preventDefault();
      e.stopPropagation();
      show(i);
    } else if (!link && i >= 0 && flags[i].localName === 'button' && (tapped || !e.detail)) show(open === i ? -1 : i);
  });

  /* ---- Struck by the scroll ---- */
  /* How much of each flag still flies, 1 to 0. The hoist works as one: once the first flag moves, none of them opens. */
  function strike(goals) {
    held = goals;
    if (view !== 'home' || leaving) return;
    grid.inert = goals.some((g) => g < 1);
    if (grid.inert) show(-1);
    let changed = false;
    wind.forEach((f, i) => {
      if (f.goal === goals[i]) return;
      f.goal = goals[i];
      if (calm.matches) f.p = f.goal;
      changed = true;
    });
    stage.classList.toggle('struck', goals[tall ? A : PILOT] < 0.985);
    if (!changed) return;
    if (calm.matches) settle();
    else wake();
  }

  /* ---- Agent OS ---- */
  function face(next) {
    const reading = next === 'agent-os';
    view = next;
    open = -1;
    mark();
    stage.classList.toggle('agent-os', reading);
    grid.inert = reading;
    agent.inert = !reading;
  }
  /* With the flags up, the pilot flag grows until it is the page, and back. */
  function grow(next) {
    face(next);
    turning = true;
    if (next === 'agent-os') wind[PILOT].puff = 0.45;
    move();
  }
  /* From further down it unfurls over whatever is on the screen, and is struck again on the way back. */
  function unfurl() {
    face('agent-os');
    turning = false;
    wind.forEach((f, i) => {
      f.goal = i === PILOT ? 1 : 0;
      f.p = calm.matches ? f.goal : 0;
      f.pv = f.wait = 0;
    });
    hoisting = !calm.matches;
    stage.classList.toggle('hoisting', hoisting);
    settle();
    wake();
  }
  function fold() {
    stage.classList.remove('agent-os', 'hoisting');
    agent.inert = true;
    hoisting = false;
    leaving = true;
    wind[PILOT].goal = 0;
    if (calm.matches) landed();
    else wake();
  }
  function landed() {
    leaving = false;
    wind.forEach((f, i) => {
      f.p = f.goal = held[i];
      f.pv = 0;
    });
    face('home');
    settle();
    strike(held);
  }
  function turn(next) {
    if (leaving) landed();
    if (next === view) return;
    finish();
    const flying = wind.every((f) => f.goal === 1);        // what is really up, which `held` may only be about to be
    stage.dispatchEvent(new CustomEvent('turn', { detail: next, bubbles: true }));
    if (flying) grow(next);
    else if (next === 'agent-os') unfurl();
    else fold();
  }

  /* ---- Start ---- */
  const refresh = () => {
    if (awake()) wake();
    else sleep();
  };
  rig();
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    gl = null;
    stage.classList.remove('gl');
    finish();
    draw(true);                                            // the flat flags take over exactly where the cloth was
  });
  canvas.addEventListener('webglcontextrestored', () => {
    rig();
    stage.classList.toggle('gl', !!gl);
    settle();
    wake();
  });
  mark();
  measure();
  face(view);
  if (!calm.matches) hoist();
  settle();
  stage.classList.toggle('gl', !!gl);
  stage.classList.add('ready');
  wake();
  new ResizeObserver(() => {
    const [w, h] = [W, H];
    measure();
    if (W === w && H === h) return;
    settle();
    wake();
  }).observe(stage);
  new IntersectionObserver((e) => {
    inView = e[e.length - 1].isIntersecting;
    refresh();
  }).observe(stage);
  document.addEventListener('visibilitychange', refresh);
  calm.addEventListener('change', () => {
    finish();
    settle();
    wake();
  });

  return {
    strike,
    turn,
    get view() {
      return view;
    },
    /* The pilot flag is unfurled over the page, or on its way back down. */
    get over() {
      return view !== 'home' || leaving;
    },
    /* It covers everything: whatever is under it can stop. */
    get covering() {
      return view !== 'home' && laid && !hoisting;
    },
    /* Copying sends a gust through the red, from the pointer or, by keyboard, from its middle. */
    stir(keyed) {
      if (!alive()) return;
      const [l, t, w, h] = rect[PILOT];
      wind[PILOT].puff = 1.15;
      poke(PILOT, keyed ? l + w * 0.75 : mx, keyed ? t + h * 0.7 : my, 1, 0, 12, 0.18);
      wake();
    },
  };
}
