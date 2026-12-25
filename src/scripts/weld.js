/**
 * The steel: BULKHEAD welded onto a dark plate, a letter for every flag that goes, then one seam down the middle.
 *
 * Owns: the metal (height and heat, stamped on the CPU), its shading on the GPU, the torch, sparks and lamp, and whatever a
 *       visitor welds. Excludes: when any of it happens; trip.js reads that off the scroll.
 * INVARIANT: heat() here and in LAW are one formula. This one decides which weld wins a texel, the other draws it.
 * INVARIANT: metal cools whether or not anyone is looking (see `on`).
 */
import BLUR from '../shaders/blur.frag.glsl?raw';
import EMBER from '../shaders/spark.frag.glsl?raw';
import GLOW from '../shaders/glow.frag.glsl?raw';
import SPARK from '../shaders/spark.vert.glsl?raw';
import STEEL from '../shaders/steel.frag.glsl?raw';
import WALL from '../shaders/wall.frag.glsl?raw';
import { cells } from './cells.js';

/* Single-stroke capitals, 100 high, and how wide each is drawn. Each is stretched to fill the cell its flag flew in. */
const LETTERS = [
  ['M0 0V100M0 0H46A24 24 0 0 1 46 48H0M46 48H48A26 26 0 0 1 48 100H0', 74],
  ['M0 0V62A38 38 0 0 0 76 62V0', 76],
  ['M0 0V100M0 100H60', 60],
  ['M0 0V100M67 0L0 60M25 37.6L70 100', 70],
  ['M0 0V100M76 0V100M0 49H76', 76],
  ['M0 0V100M0 0H62M0 49H53M0 100H62', 62],
  ['M43 0L0 100M43 0L86 100M14.6 66H71.4', 86],
  ['M0 0V100M0 0H28A50 50 0 0 1 28 100H0', 78],
];

/* Heat reaches REACH bead widths out, the shadow march strides FREE bead widths over bare plate, COLD is long ago. */
const REACH = 4;
const FREE = 3;
const COLD = -60;
const DRIFT = 30;                                          // seconds an idle lamp wanders before it comes to rest
const LAW = `const float REACH=${REACH}.,FREE=${FREE}.;
float heat(float q,float cool){return 1./((1.+.26*q*q+.13*q*q*q*q)*cool);}
float cooling(float age){return 1.+age/1.25;}
vec3 blackbody(float h){float T=mix(560.,2250.,h),k=1./T-.000154;return 24.*pow(h,4.4)*vec3(1.,exp(-2573.*k),exp(-7353.*k));}
`;
const HEAD = '#version 300 es\nprecision highp float;\n';
const FULL = 'void main(){vec2 p=vec2(gl_VertexID<<1&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';

const { PI, abs, ceil, cos, exp, floor, hypot, max, min, random, round, sin, sqrt } = Math;
const clamp = (x, a, b) => min(b, max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const rand = (n) => {
  const x = sin(n * 127.1 + 311.7) * 43758.5453;
  return x - floor(x);
};
/* A slow, never quite repeating wobble: no hand is steady. */
const wave = (s, k) => 0.5 * sin(s * 0.83 + k) + 0.32 * sin(s * 1.91 + k * 2.3) + 0.18 * sin(s * 4.3 + k * 5.1);
const span = (lo, hi, k, n) => [clamp(floor(lo * k), 0, n), clamp(ceil(hi * k) + 1, 0, n)];

export function weld(stage) {
  const canvas = stage.querySelector('canvas');
  const words = stage.querySelector('.steel-words');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let gl = null;

  /* ---- The metal ----
     Two pictures. metal: its height, at S texels per px. heat, at half that: time welded, closeness to that weld, closeness to
     any weld, closeness to any metal. */
  let W = 0, H = 0, U = 10, S = 1;                         // stage px, half a bead's width in px, texels per px
  let mw = 1, mh = 1, tw = 1, th = 1, metal, heatMap;
  let clock = 0, epoch = 0, dirty = null;

  const heat = (c, age) => {
    const q = REACH * (1 - c), k = q * q;
    return 1 / ((1 + 0.26 * k + 0.13 * k * k) * (1 + max(0, age) / 1.25));
  };
  function mark(x0, y0, x1, y1) {
    dirty = dirty ? [min(dirty[0], x0), min(dirty[1], y0), max(dirty[2], x1), max(dirty[3], y1)] : [x0, y0, x1, y1];
  }

  /* Heat around a length of bead a-b of half width u, welded between ta and tb. */
  function warm(ax, ay, bx, by, u, ta, tb, stain) {
    ta = max(ta - epoch, COLD);
    tb = max(tb - epoch, COLD);
    const q = S / 2, R = u * REACH, F = U * FREE, far = max(R, u + F);
    const ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey || 1e-6;
    const l = min(ax, bx) - far, r = max(ax, bx) + far, t = min(ay, by) - far, b = max(ay, by) + far;
    const [x0, x1] = span(l, r, q, tw), [y0, y1] = span(t, b, q, th);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const px = (x + 0.5) / q - ax, py = (y + 0.5) / q - ay, k = clamp((px * ex + py * ey) / L2, 0, 1);
        const dx = px - ex * k, dy = py - ey * k, dist = sqrt(dx * dx + dy * dy);
        if (dist >= far) continue;
        const i = (y * tw + x) * 4, near = 1 - max(0, dist - u) / F, c = 1 - dist / R;
        if (near > heatMap[i + 3]) heatMap[i + 3] = near;
        if (c <= 0) continue;
        if (stain && c > heatMap[i + 2]) heatMap[i + 2] = c;
        const when = ta + (tb - ta) * k;                   // new heat takes over only where it is hotter than the old
        if (!(heatMap[i + 1] > 0) || heat(c, 0.1) >= heat(heatMap[i + 1], when - heatMap[i] + 0.1)) {
          heatMap[i] = when;
          heatMap[i + 1] = c;
        }
      }
    }
    mark(l, t, r, b);
  }

  /* The metal itself, a-b. na and nb bisect the joints, so neighbouring lengths meet without overlap.
     Each ripple is a coin lying on the one before it: a short steep edge at its back, then a long gentle fall. */
  function lay(ax, ay, bx, by, na, nb, sa, sb, u, seed, first, last) {
    const ex = bx - ax, ey = by - ay, L = hypot(ex, ey) || 1e-3, tx = ex / L, ty = ey / L;
    const [x0, x1] = span(min(ax, bx) - u * 1.1, max(ax, bx) + u * 1.1, S, mw);
    const [y0, y1] = span(min(ay, by) - u * 1.1, max(ay, by) + u * 1.1, S, mh);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const px = (x + 0.5) / S - ax, py = (y + 0.5) / S - ay, al = px * tx + py * ty, k = clamp(al / L, 0, 1);
        let d = hypot(px - ex * k, py - ey * k) / u;
        if (d >= 1.08) continue;
        const a = px * na[0] + py * na[1], b = (ex - px) * nb[0] + (ey - py) * nb[1];
        if ((a < 0 && !first) || (b <= 0 && !last)) continue;
        const s = (a < 0 || b <= 0 ? sa + al : sa + ((sb - sa) * a) / (a + b)) / u;
        const lat = clamp((py * tx - px * ty) / u, -1, 1) + 0.1 * wave(s * 0.6, seed + 9);
        const phase = (s + 0.66 * (1 - lat * lat)) / 0.5 + 0.75 * wave(s * 0.62, seed + 3);
        const n = floor(phase), fr = phase - n, coin = rand(n + seed * 13);
        const rise = fr < 0.22 ? (fr / 0.22) ** 2 * (3 - (2 * fr) / 0.22) : 1 - (fr - 0.22) / 0.78;
        d *= 1 + 0.06 * (1 - rise) * lat * lat - 0.07 * (coin - 0.5);
        if (d >= 1) continue;
        const i = y * mw + x, old = metal[i], depth = b <= 0 ? 0.05 : 0.105 + 0.05 * coin;
        let h = (1 - d * d) ** 0.9 * (1 - depth * (1 - rise)) * (1 + 0.06 * (coin - 0.5));
        if (last) h *= 1 - 0.2 * exp(-((px - ex) ** 2 + (py - ey) ** 2) / (u * u * 0.2)); // the crater where the arc broke off
        h *= 1 + 0.32 * min(1, old);                       // a bead over a bead stands higher
        const q = 0.1 * min(1, old * 5), g = max(0, q - abs(old - h));
        metal[i] = max(old, h) + (q ? (g * g) / (4 * q) : 0);
      }
    }
  }

  /* A single drop: a tack with its rings, or a fleck of spatter. */
  function drop(cx, cy, u, high, t, tack) {
    const [x0, x1] = span(cx - u, cx + u, S, mw), [y0, y1] = span(cy - u, cy + u, S, mh);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const d = hypot((x + 0.5) / S - cx, (y + 0.5) / S - cy) / u;
        if (d >= 1) continue;
        const i = y * mw + x, dome = (1 - d * d) ** 0.8, old = metal[i];
        const rings = tack ? 0.9 + 0.1 * ((d * 3.1) % 1) - 0.22 * exp(-d * d * 10) : 1;
        metal[i] = max(old, high * dome * rings + (tack ? 0.3 * min(1, old) * dome : 0));
      }
    }
    warm(cx, cy, cx, cy, u, t, t, tack);
  }

  /* ---- Strokes ----
     A stroke is a polyline in stage px with its running length. While it is open it may still grow, so its newest segment waits:
     only a closed stroke gets its end. */
  const probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const pitch = () => max(3, U * 0.34);
  const stroke = (seed, rad = 1) => ({ seed, rad, x: [], y: [], l: [], laid: 0, s: 0, closed: false });
  const total = (st) => st.l[st.l.length - 1] || 0;
  function add(st, x, y) {
    const n = st.x.length, d = n ? hypot(x - st.x[n - 1], y - st.y[n - 1]) : 0;
    if (n && d < 0.01) return;
    st.x.push(x);
    st.y.push(y);
    st.l.push(n ? st.l[n - 1] + d : 0);
  }
  function lettering() {
    const g = cells(W, H), bw = g.w * 0.62, bh = g.h * 0.64, out = [];
    LETTERS.forEach(([d, wide], letter) => {
      const [cx, cy] = g.at(letter), ox = cx + (g.w - bw) / 2, oy = cy + (g.h - bh) / 2 - g.h * 0.012;
      const kx = bw / wide, ky = bh / 100;
      d.match(/M[^M]+/g).forEach((part, j) => {
        probe.setAttribute('d', part);
        const len = probe.getTotalLength(), n = max(1, round((len * max(kx, ky)) / pitch())), st = stroke(letter * 7 + j * 3 + 1);
        for (let i = 0; i <= n; i++) {
          const p = probe.getPointAtLength((len * i) / n);
          add(st, ox + p.x * kx, oy + p.y * ky);
        }
        out.push(Object.assign(st, { letter, closed: true }));
      });
    });
    return out;
  }
  function rod() {
    const st = stroke(77, 0.6), L = H + U * 2, n = ceil(L / pitch());
    for (let i = 0; i <= n; i++) add(st, W / 2, -U + (L * i) / n);
    st.closed = true;
    return st;
  }
  /* Lay every whole segment up to length s. The torch reached s at time t, moving at speed v px/s. */
  function run(st, s = Infinity, t = clock, v = Infinity) {
    const n = st.x.length - 1, end = min(s, total(st)), when = (i) => t - max(0, end - st.l[i]) / v;
    const unit = (x, y) => {
      const m = hypot(x, y) || 1;
      return [x / m, y / m];
    };
    const dir = (i) => {
      const a = clamp(i, 0, n - 1);
      return unit(st.x[a + 1] - st.x[a], st.y[a + 1] - st.y[a]);
    };
    const half = (a, b) => unit(a[0] + b[0], a[1] + b[1]);
    for (; st.laid < (st.closed ? n : n - 1) && st.l[st.laid + 1] <= end + 1e-6; st.laid++) {
      const k = st.laid, c = dir(k), u = U * st.rad * (1 + 0.05 * wave((st.l[k] / U) * 0.4, st.seed));
      const [ax, ay, bx, by] = [st.x[k], st.y[k], st.x[k + 1], st.y[k + 1]];
      lay(ax, ay, bx, by, half(dir(k - 1), c), half(c, dir(k + 1)), st.l[k], st.l[k + 1], u, st.seed, k === 0, k === n - 1);
      warm(ax, ay, bx, by, u, when(k), when(k + 1), true);
      const r = rand(st.seed * 91 + k);                    // a fleck of spatter now and then
      if (r < 0.05) {
        const q = U * (1.5 + 4 * rand(r) ** 2), z = U * (0.07 + 0.13 * rand(r + 5));
        drop(ax + cos(r * 9e3) * q, ay + sin(r * 9e3) * q, z, (z / U) * 1.6, t, false);
      }
    }
  }
  function point(st, s) {
    const n = st.l.length;
    if (n < 2) return [st.x[0], st.y[0]];
    let k = min(st.laid, n - 2);
    while (k > 0 && st.l[k] > s) k--;
    while (k < n - 2 && st.l[k + 1] < s) k++;
    const q = clamp((s - st.l[k]) / (st.l[k + 1] - st.l[k] || 1), 0, 1);
    return [mix(st.x[k], st.x[k + 1], q), mix(st.y[k], st.y[k + 1], q)];
  }

  /* ---- Work: the letters, the seam, and what visitors add ---- */
  const torch = { x: 0, y: 0, gx: 0, gy: 0, power: 0, flicker: 1, level: 1, on: false }; // gx, gy: where its light on the wall is
  const lamp = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, gain: 0, held: false, free: 9, phase: 0 };
  const seam = { goal: 0, s: 0, st: null, runs: 0, idle: 0, on: false, rush: false };
  const visitors = [];                                     // beads as fractions of the stage, so they survive a resize
  const SPARKS = 120, sparks = [], sparkData = new Float32Array(SPARKS * 6);
  let gate = 0, queue = null, lettered = false;            // gate: how many letters have their flag out of the way
  let hand = null, press = null, seeds = 100, flash = 0, lastHot = -99;

  function spit(n, kick = 1) {
    for (; n > 0 && sparks.length < SPARKS; n--) {
      const a = -PI / 2 + (random() + random() - 1) * 2.7, v = U * (8 + 64 * random() ** 1.8) * kick;
      const spark = { x: torch.x, y: torch.y, vx: cos(a) * v, vy: sin(a) * v, t: 0 };
      sparks.push({ ...spark, life: 0.22 + 0.8 * random() ** 1.6, r: 0.5 + 0.6 * random() ** 2 });
    }
  }
  function strike(x, y, power, n, kick) {
    torch.x = torch.gx = x;
    torch.y = torch.gy = y;
    torch.power = power;
    lastHot = clock;
    spit(n, kick);
  }
  function aim(st, s) {
    [torch.x, torch.y] = point(st, s);
    lastHot = clock;
  }

  /* Lettering and seam take their own time, so whoever is waiting for them is told. */
  const tell = () => stage.dispatchEvent(new Event('progress'));

  function begin() {
    const s = lettering(), len = s.reduce((a, st) => a + total(st), 0);
    queue = { s, i: 0, at: 0, wait: 0.02, hold: 0, struck: false, scratched: false, rush: false, lx: 0, ly: 0, speed: len / 2.45 };
  }
  function end() {
    lettered = true;
    queue = null;
    torch.on = false;
    tell();
  }
  /* Laying it all at once takes longer than a frame, so a rushed queue goes down over the next few. */
  function rush(budget) {
    for (const t0 = performance.now(); queue && performance.now() - t0 < budget; ) {
      const st = queue.s[queue.i];
      run(st);
      aim(st, total(st));
      torch.on = true;
      if (++queue.i >= queue.s.length) end();
    }
  }
  function letters(left) {
    const GAP = 0.03;
    while (left > 1e-6 && queue) {
      const q = queue, st = q.s[q.i], len = total(st);
      if (st.letter >= gate) {                             // wait for the next flag; strike again when it goes
        torch.on = q.struck = false;
        q.scratched = true;
        q.wait = 0.02;
        q.hold = 0;
        return;
      }
      const spend = (k) => {
        const use = min(left, q[k]);
        q[k] -= use;
        left -= use;
      };
      if (q.wait > 0) {                                    // before the strike, or on the way to the next stroke
        const [x, y] = [st.x[0], st.y[0]];
        if (!q.scratched) {                                // the first scratch does not catch
          q.scratched = true;
          strike(x, y, 0.5, 6, 0.7);
        }
        spend('wait');
        if (q.struck) {
          const k = 1 - q.wait / GAP;
          torch.x = mix(q.lx, x, k);
          torch.y = mix(q.ly, y, k);
          torch.level = 0.6;
        } else if (q.wait <= 0) {
          q.struck = torch.on = true;
          q.hold = 0.06;
          strike(x, y, 1.5, 16);
        }
        continue;
      }
      torch.level = 1;
      lastHot = clock;
      if (q.hold > 0) {
        spend('hold');
        continue;
      }
      const e = sin(PI * clamp((q.i + q.at / len) / q.s.length, 0, 1)), v = q.speed * mix(0.66, 1.14, max(0, e) ** 0.5);
      const ds = min(len - q.at, v * left);
      q.at += ds;
      left -= ds / v;
      run(st, q.at, clock - left, v);
      aim(st, q.at);
      if (q.at < len - 1e-6) continue;
      run(st, Infinity, clock - left);
      q.lx = torch.x;
      q.ly = torch.y;
      q.at = 0;
      q.wait = GAP;
      if (++q.i >= q.s.length) end();
    }
  }
  /* The last joint, at the pace of the scroll. Run a second time, the seam only heats up again. */
  function joint(dt) {
    if (flash > 0) {
      torch.level = 0.75;
      if ((flash -= dt) <= 0) torch.on = false;
    }
    if (queue || hand) return;                             // letters first
    const to = seam.goal * (H + U * 2);
    if (to <= seam.s + 0.5) {
      if (seam.on && (seam.idle += dt) > 0.16) seam.on = torch.on = false;
      if (seam.on) lastHot = clock;
      return;
    }
    seam.st ??= rod();
    if (!seam.on) {
      seam.on = true;
      strike(W / 2, seam.s - U, 1.5, 18);
    }
    const v = clamp((to - seam.s) * 12, U * 14, H / (seam.rush ? 0.28 : 0.62)), from = seam.s;
    seam.s = min(to, from + v * dt);
    if (from < H + U * 1.6 && seam.s >= H + U * 1.6) tell();
    if (seam.runs) warm(W / 2, from - U, W / 2, seam.s - U, U * 0.6, clock - dt, clock, false);
    else run(seam.st, seam.s, clock, v);
    seam.idle = 0;
    torch.on = true;
    torch.level = 1;
    torch.x = W / 2;
    torch.y = seam.s - U;
    lastHot = clock;
  }
  /* The torch in a visitor's hand: it follows the exact path, but metal takes time. */
  function byHand(dt) {
    const { st } = hand, v = clamp((total(st) - st.s) * 26, U * 4, U * 80);
    st.s = min(total(st), st.s + v * dt);
    run(st, st.s, clock, v);
    aim(st, st.s);
    torch.on = true;
    torch.level = 1;
    if (!hand.up || total(st) - st.s > 0.5) return;
    const tack = total(st) < U * 0.6;
    if (tack) drop(st.x[0], st.y[0], U * 1.3, 1.1, clock, true);
    else {
      st.closed = true;
      run(st);
    }
    visitors.push({ seed: st.seed, tack, p: st.x.map((x, i) => [x / W, st.y[i] / H]) });
    if (visitors.length > 500) visitors.shift();
    hand = null;
    torch.on = false;
  }
  /* After a resize: everything that was finished, cold. */
  function restore() {
    if (lettered) for (const st of lettering()) run(st, Infinity, -1e9);
    if (seam.runs || seam.s > H / 2) run(rod(), Infinity, -1e9);
    for (const m of visitors) {
      if (m.tack) drop(m.p[0][0] * W, m.p[0][1] * H, U * 1.3, 1.1, -1e9, true);
      else {
        const st = stroke(m.seed);
        m.p.forEach(([x, y]) => add(st, x * W, y * H));
        st.closed = true;
        run(st, Infinity, -1e9);
      }
    }
  }

  /* ---- The GPU ---- */
  let prog = {}, tex = {}, gw = 8, gh = 8, quality = 1, quiet = [], frames = 0;
  const boxes = new Float32Array(32);

  function program(vs, fs) {
    const p = gl.createProgram(), u = { p };
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, HEAD + source);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'the wall did not link');
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--; ) {
      const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[name] = gl.getUniformLocation(p, name);
    }
    return u;
  }
  const cover = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  function smooth() {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  function field(format, w, h) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    smooth();
    return t;
  }
  function target(w, h) {
    const t = field(gl.RGBA16F, w, h), b = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, b);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { t, b };
  }
  function boot() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) return;
    prog = { wall: program(FULL, LAW + WALL), spark: program(SPARK, EMBER) };
    if (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) {
      prog.glow = program(FULL, LAW + GLOW);
      prog.blur = program(FULL, BLUR);
    }
    tex = { steel: gl.createTexture(), glow: [], vao: gl.createVertexArray(), sparks: gl.createVertexArray(), buffer: gl.createBuffer() };
    // The plate's own relief is drawn once, on the GPU.
    const N = 1024, steel = program(FULL, STEEL), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex.steel);
    gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, N, N);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.steel, 0);
    gl.viewport(0, 0, N, N);
    gl.useProgram(steel.p);
    gl.bindVertexArray(tex.vao);
    cover();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    gl.deleteProgram(steel.p);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.bindVertexArray(tex.sparks);
    gl.bindBuffer(gl.ARRAY_BUFFER, tex.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, sparkData.byteLength, gl.DYNAMIC_DRAW);
    for (const [i, n, offset] of [[0, 4, 0], [1, 2, 16]]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 24, offset);
      gl.vertexAttribDivisor(i, 1);
    }
  }
  /* Send only the rectangle that changed. */
  function upload() {
    if (!dirty) return;
    const [x0, y0, x1, y1] = dirty;
    dirty = null;
    for (const [t, k, w, h, format, data] of [[tex.metal, S, mw, mh, gl.RED, metal], [tex.heat, S / 2, tw, th, gl.RGBA, heatMap]]) {
      const [a, b] = span(x0 - 1, x1 + 1, k, w), [c, d] = span(y0 - 1, y1 + 1, k, h);
      if (b <= a || d <= c) continue;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, w);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, a);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, c);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, a, c, b - a, d - c, format, gl.FLOAT, data);
    }
  }
  /* Where the words are: the wall holds its light back behind them. */
  function measure() {
    const range = document.createRange(), s = stage.getBoundingClientRect();
    quiet = [...words.querySelectorAll('p, a')].map((el) => {
      range.selectNodeContents(el);
      const b = range.getBoundingClientRect();
      return [b.left - s.left + b.width / 2, b.top - s.top + b.height / 2, b.width / 2, b.height / 2];
    });
    quiet.forEach((b, i) => boxes.set(b, i * 4));
  }

  const glowing = () => clock - lastHot < 9;
  function draw() {
    upload();
    const u = prog.wall, now = clock - epoch, scale = canvas.width / W, hot = prog.glow && glowing();
    const power = torch.power < 0.004 ? 0 : torch.power * torch.flicker;
    const bind = (n, t, at) => {
      gl.activeTexture(gl.TEXTURE0 + n);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(at, n);
    };
    gl.disable(gl.BLEND);
    gl.bindVertexArray(tex.vao);
    if (hot) {
      const { glow, blur } = prog;
      gl.viewport(0, 0, gw, gh);
      gl.useProgram(glow.p);
      bind(0, tex.heat, glow.uF);
      gl.uniform3f(glow.uC, gw, gh, now);
      gl.bindFramebuffer(gl.FRAMEBUFFER, tex.glow[0].b);
      cover();
      gl.useProgram(blur.p);
      for (const i of [0, 1]) {
        bind(0, tex.glow[i].t, blur.uG);
        gl.uniform2f(blur.uD, 1 - i, i);
        gl.bindFramebuffer(gl.FRAMEBUFFER, tex.glow[1 - i].b);
        cover();
      }
    } else if (tex.hot) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, tex.glow[0].b);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    tex.hot = hot;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(u.p);
    bind(0, tex.heat, u.uF);
    bind(1, tex.metal, u.uH);
    bind(2, tex.steel, u.uM);
    bind(3, prog.glow ? tex.glow[0].t : null, u.uG);
    gl.uniform3f(u.uS, W, H, scale);
    gl.uniform4f(u.uL, lamp.x, lamp.y, U * 5.5, lamp.gain * (1 - 0.62 * min(1, torch.power)));
    gl.uniform4f(u.uA, torch.gx, torch.gy, U * 2.2, power);
    gl.uniform3f(u.uC, torch.x, torch.y, power);
    gl.uniform4f(u.uK, U, now, mix(0.55, 1, lamp.gain), (frames++ % 64) * 1.37);
    gl.uniform4fv(u.uT, boxes);
    gl.uniform1i(u.uN, quiet.length);
    cover();
    if (!sparks.length) return;
    sparks.forEach((s, i) => {                             // they go out where they would pass behind words
      const k = s.t / s.life, x = s.x - s.vx * 0.03, y = s.y - s.vy * 0.03;
      const gap = (p, q, mid, half) => min(abs(p - mid), abs(q - mid)) - half;
      const clear = quiet.reduce((a, b) => min(a, max(gap(s.x, x, b[0], b[2]), gap(s.y, y, b[1], b[3])) / U - 0.6), 1);
      sparkData.set([x, y, s.x, s.y, s.r * mix(1.5, 0.8, k) * max(1, U / 11), (1 - k) ** 0.7 * clamp(clear, 0, 1)], i * 6);
    });
    gl.useProgram(prog.spark.p);
    gl.uniform3f(prog.spark.uS, W, H, scale);
    gl.bindVertexArray(tex.sparks);
    gl.bindBuffer(gl.ARRAY_BUFFER, tex.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, sparkData, 0, sparks.length * 6);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sparks.length);
  }

  /* ---- Time ---- */
  const settle = (dt, tau) => 1 - exp(-dt / tau);
  function simulate(dt) {
    clock += dt;
    if (queue) queue.rush ? rush(8) : letters(dt);
    if (hand) byHand(dt);
    joint(dt);
    // The arc flickers, never strobes. Its light on the wall glides after it: a light that swept up and down with every
    // stroke would flash the wall more than three times a second.
    torch.flicker = mix(torch.flicker, 0.86 + 0.28 * random(), settle(dt, 0.025));
    torch.power += ((torch.on ? torch.level : 0) - torch.power) * settle(dt, torch.on ? 0.033 : 0.062);
    const glide = settle(dt, queue ? 0.12 : 0.015);
    torch.gx += (torch.x - torch.gx) * glide;
    torch.gy += (torch.y - torch.gy) * glide;
    if (torch.on && random() < dt * 60) spit(1 + floor(random() * 3));
    for (let i = sparks.length; i--; ) {
      const s = sparks[i], k = exp(-dt * 1.3);
      s.t += dt;
      s.vx *= k;
      s.vy = s.vy * k + U * 118 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.t > s.life || s.y > H + 20) sparks.splice(i, 1);
    }
    // The lamp: held, or left to drift. It comes up once the letters are done.
    if (!lamp.held) {
      lamp.free += dt;
      if (lamp.free > 0.6) lamp.phase += dt * 0.2 * clamp((DRIFT - lamp.free) / 6, 0, 1);
      lamp.tx = W * (0.5 - 0.3 * cos(lamp.phase));
      lamp.ty = H * (0.36 + 0.1 * sin(lamp.phase * 1.7 + 0.4) - 0.08 * cos(lamp.phase));
    }
    const om = lamp.held ? 13 : 1.1, n = max(1, ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) {
      lamp.vx += (om * om * (lamp.tx - lamp.x) - 2 * om * lamp.vx) * h;
      lamp.x += lamp.vx * h;
      lamp.vy += (om * om * (lamp.ty - lamp.y) - 2 * om * lamp.vy) * h;
      lamp.y += lamp.vy * h;
    }
    lamp.gain += ((lettered ? 1 : 0) - lamp.gain) * settle(dt, 1.1);
  }
  const working = () => (queue && (queue.rush || queue.s[queue.i].letter < gate)) || hand || flash > 0 || seam.on || seam.goal * (H + U * 2) > seam.s + 0.5;
  /* Something is changing fast enough to need every frame. The lamp only counts once it is lit. */
  const moving = () => working() || torch.power > 0.004 || sparks.length || glowing()
    || (lettered && (lamp.gain < 0.996 || hypot(lamp.tx - lamp.x, lamp.ty - lamp.y) > 0.3 || hypot(lamp.vx, lamp.vy) > 1));
  const drifting = () => lettered && !lamp.held && lamp.free < DRIFT;

  let raf = 0, prev = 0, on = false, inView = true, slept = 0, pace = 0, paced = 0, retries = 2;
  const awake = () => on && inView && !document.hidden;
  function wake() {
    if (!raf && gl && W && awake() && !calm.matches) raf = requestAnimationFrame(frame);
  }
  function frame(t) {
    raf = 0;
    if (!gl) return;
    // Read here, not only on `change`: Chrome does not announce a change that has already been read, and this loop reads it.
    if (calm.matches) return still();
    const live = moving();
    if (!prev) prev = t - 16;
    if (!live && t - prev < 30) return wake();             // a drifting lamp needs only half the frames
    const ms = t - prev;
    prev = t;
    if (live && ms < 120) {                                // too slow for this machine: fewer pixels, and later another try
      const tune = (k) => {
        quality = clamp(quality * k, 0.5, 1);
        pace = paced = 0;
      };
      pace = mix(pace || ms, ms, 0.06);
      if (++paced > 50 && pace > 23 && quality > 0.5) tune(0.8);
      else if (paced > 400 && pace < 17.6 && quality < 1 && retries-- > 0) tune(1.25);
    }
    pixels(live ? quality : quality * 1.4);
    simulate(min(0.1, ms / 1000));
    draw();
    if (!glowing() && clock - epoch > 40) reset();
    if (live || drifting()) return wake();
    prev = 0;
    if (quality < 1) {                                     // settled: one last frame, sharp
      pixels(1);
      draw();
    }
  }
  /* Half floats lose precision as the clock grows, so once everything is cold it starts over. */
  function reset() {
    if (lastHot >= epoch) {
      for (let i = 0; i < heatMap.length; i += 4) heatMap[i] = COLD;
      mark(0, 0, W, H);
    }
    epoch = clock;
  }
  /* Reduced motion: the finished wall, one lamp, one frame. */
  function still() {
    if (!lettered) {
      if (!queue) begin();
      rush(Infinity);
      reset();
    }
    Object.assign(lamp, { gain: 1, x: W * 0.2, y: H * 0.28 });
    torch.power = 0;
    lastHot = -99;
    draw();
  }
  const show = () => {
    if (!gl || !W || !awake()) return;
    if (calm.matches) still();
    else wake();
  };
  /* On, off, on screen or not. Time passes for the metal while nobody watches. */
  let was = false;
  function power() {
    const is = awake(), now = performance.now();
    if (is === was) return;
    was = is;
    prev = 0;
    if (is) {
      if (slept) clock += min(30, (now - slept) / 1000);
      show();
    } else {
      slept = now;
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  /* ---- Size ---- */
  function pixels(k) {
    k = min(devicePixelRatio || 1, 1.5) * min(1, k);
    const w = round(W * k), h = round(H * k);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }
  function size() {
    const { width: w, height: h } = stage.getBoundingClientRect();
    if (!w || !h) return;
    if (queue && (queue.i || queue.at)) end();             // half a word cannot be moved: finish it
    const waiting = !!queue;
    queue = hand = press = null;
    torch.on = false;
    sparks.length = 0;
    lamp.x *= w / (W || w);
    lamp.y *= h / (H || h);
    const progress = W ? seam.s / (H + U * 2) : 0, g = cells(w, h);
    W = w;
    H = h;
    U = min(g.w, g.h) * 0.04;
    pixels(1);
    S = min(2.4, sqrt(3.2e6 / (W * H)));
    mw = round(W * S);
    mh = round(H * S);
    tw = ceil(mw / 2);
    th = ceil(mh / 2);
    metal = new Float32Array(mw * mh);
    heatMap = new Float32Array(tw * th * 4);
    dirty = null;
    gl.deleteTexture(tex.metal);
    gl.deleteTexture(tex.heat);
    tex.metal = field(gl.R16F, mw, mh);
    tex.heat = field(gl.RGBA16F, tw, th);
    if (prog.glow) {
      for (const g of tex.glow) {
        gl.deleteTexture(g.t);
        gl.deleteFramebuffer(g.b);
      }
      gw = max(8, round(W / 7));
      gh = max(8, round(H / 7));
      tex.glow = [target(gw, gh), target(gw, gh)];
    }
    measure();
    restore();
    if (progress > 0.5) seam.runs = max(1, seam.runs);
    seam.st = null;
    seam.s = progress * (H + U * 2);
    if (waiting) begin();
    draw();
  }

  /* ---- Hands ---- */
  const here = (e) => {
    const b = stage.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  function carry(x, y) {
    lamp.held = true;
    lamp.tx = x;
    lamp.ty = y;
    wake();
  }
  function release() {
    if (!lamp.held) return;
    lamp.held = false;
    lamp.free = 0;
    lamp.phase = Math.acos(clamp((0.5 - lamp.x / (W || 1)) / 0.3, -1, 1));
    wake();
  }
  /* The hand is smoothed into curves through the midpoints of what the pointer reports. */
  function trace(x, y, last) {
    const { raw, st } = hand, n = raw.length;
    if (!n) {
      raw.push([x, y]);
      add(st, x, y);
      return;
    }
    const [px, py] = raw[n - 1];
    if (!last && hypot(x - px, y - py) < U * 0.3) return;
    const [ax, ay] = n > 1 ? [(raw[n - 2][0] + px) / 2, (raw[n - 2][1] + py) / 2] : [px, py];
    const [bx, by] = last ? [x, y] : [(px + x) / 2, (py + y) / 2];
    const m = max(1, ceil((hypot(px - ax, py - ay) + hypot(bx - px, by - py)) / pitch()));
    for (let i = 1; i <= m; i++) {
      const t = i / m, a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t;
      add(st, ax * a + px * b + bx * c, ay * a + py * b + by * c);
    }
    raw.push([x, y]);
  }
  function start(p) {
    press = null;
    clearTimeout(p.timer);
    hand = { id: p.id, st: stroke(++seeds), raw: [], up: false };
    trace(p.x, p.y);
    strike(p.x, p.y, 1.4, 14);
    wake();
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || !gl || calm.matches || hand || press || seam.on) return;
    if (queue) {                                           // a press during the lettering finishes it, and does nothing else
      if (gate >= 8 && e.pointerType === 'mouse') queue.rush = true;
      return;
    }
    const [x, y] = here(e), p = (press = { id: e.pointerId, x, y });
    carry(x, y);
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    // A finger may only be scrolling past: wait for a hold, or a move that is not the scroll of the page.
    if (e.pointerType !== 'touch') start(p);
    else p.timer = setTimeout(() => press === p && !p.scrolling && start(p), 260);
  });
  stage.addEventListener('pointermove', (e) => {
    const [x, y] = here(e);
    if (e.pointerType !== 'touch' || press || hand) carry(x, y);
    if (press?.id === e.pointerId) {
      const dx = abs(x - press.x), dy = abs(y - press.y);
      press.scrolling = dy > 4 && dy >= dx;
      if (!press.scrolling && hypot(dx, dy) > 6) start(press);
    }
    if (hand?.id === e.pointerId && !hand.up) {
      const all = e.getCoalescedEvents?.() ?? [];
      for (const p of all.length ? all : [e]) trace(...here(p));
    }
  }, { passive: true });
  const lift = (e) => {
    const lost = e.type === 'pointercancel';
    if (press?.id === e.pointerId) {
      if (lost) {
        clearTimeout(press.timer);
        press = null;
      } else start(press);
    }
    if (hand?.id === e.pointerId && !hand.up) {
      if (!lost) trace(...here(e), true);
      hand.up = true;
    }
    if (e.pointerType !== 'mouse') release();
  };
  stage.addEventListener('pointerup', lift);
  stage.addEventListener('pointercancel', lift);
  stage.addEventListener('pointerleave', () => (!hand || hand.up) && release());
  // Keyboard: the lamp goes to whatever has focus.
  stage.addEventListener('focusin', (e) => {
    if (!W || !e.target.matches('a:focus-visible')) return;
    const b = e.target.getBoundingClientRect(), s = stage.getBoundingClientRect();
    carry(b.left - s.left + b.width / 2, b.top - s.top - U);
  });
  stage.addEventListener('focusout', release);

  /* ---- Start ---- */
  function ready() {
    try {
      boot();
    } catch (error) {
      console.error(error);
      gl = null;
    }
    if (gl) size();
  }
  ready();
  lamp.x = lamp.tx = W * 0.34;
  lamp.y = lamp.ty = H * 0.3;
  document.fonts.ready.then(() => W && measure());
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    gl = null;
    stage.dispatchEvent(new Event('lost', { bubbles: true }));
  });
  canvas.addEventListener('webglcontextrestored', () => {
    ready();
    show();
  });
  let resizing = 0;
  new ResizeObserver(() => {
    const b = stage.getBoundingClientRect();
    if (!gl || (abs(b.width - W) < 0.5 && abs(b.height - H) < 0.5)) return;
    clearTimeout(resizing);
    resizing = setTimeout(() => {
      if (!gl) return;
      size();
      show();
    }, W ? 120 : 0);
  }).observe(stage);
  new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    power();
  }).observe(stage);
  document.addEventListener('visibilitychange', power);
  calm.addEventListener('change', show);

  return {
    get ok() {
      return !!gl;
    },
    /* The seam has reached the bottom: it may open. */
    get sealed() {
      return calm.matches || !gl || seam.s >= H + U * 1.6;
    },
    get lettered() {
      return lettered;
    },
    /* This many flags are out of the way: weld as many letters. */
    letters(n) {
      if (n <= gate) return;
      gate = n;
      if (!queue && !lettered && !calm.matches) begin();
      wake();
    },
    /* Nobody waits for lettering they have already scrolled past. */
    finish() {
      if (lettered || calm.matches) return;
      gate = 8;
      if (!queue) begin();
      queue.rush = true;
      wake();
    },
    seam(progress, hurry) {
      seam.rush = hurry;
      if (progress === seam.goal) return;
      if (!progress && seam.s) {
        if (seam.s > H / 2) seam.runs++;
        seam.s = 0;
        seam.st = null;
      }
      seam.goal = progress;
      wake();
    },
    /* A flicker of someone at work behind the flags. */
    tease(fx, fy) {
      if (queue || lettered || hand || !gl || calm.matches) return;
      const cold = lastHot;
      strike(W * fx, H * fy, 0.95, 12, 0.8);
      lastHot = cold;                                      // no metal is laid, so there is nothing to watch cool
      torch.on = true;
      flash = 0.26;
      wake();
    },
    set on(value) {
      if (value === on) return;
      on = value;
      power();
    },
  };
}
