/**
 * The trip down the home page: one pinned stage, three scenes, and the scroll decides what happens.
 *
 *   screens down   0.15 to 1.55   the flags are struck one after another, each letter is welded where its flag flew
 *                  2.05 to 2.65   the torch runs one seam down the middle
 *                  2.72 to 3.45   the seam opens: it is the wall, and there is water behind it
 *
 * Owns: that timeline, loading, the address bar (/ and /agent-os are one document), and which scene may be seen or focused.
 * INVARIANT: no flag is struck before there is something behind it. Without WebGL there never is, and the flags are the page.
 * INVARIANT: this loop runs only while the opening is catching up with the scroll. Steel that finishes later wakes it.
 * WHY lazy: the first screen needs only the flags, so steel and water load once those are up, or at the first sign of a scroll.
 */
import { PAGES } from '../data/pages.js';
import { signals } from './signals.js';

const FLYING = new Array(8).fill(1);

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ramp = (x, a, b) => clamp((x - a) / (b - a), 0, 1);
const ease = (t) => t * t * (3 - 2 * t);
/* Where the light of the torch shows between the flags: two notches and the crossing. */
const SPOTS = [[0.243, 0.27], [0.745, 0.74], [0.5, 0.5]];

export function start() {
  const trip = document.querySelector('.trip');
  const [pin, steel, tank, sheet] = ['.pin', '.steel', '.water', '.agent'].map((s) => trip.querySelector(s));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const flags = signals(trip.querySelector('.signals'));
  let weld = null, water = null, loading = null, printing = null;
  let s = 0, height = 0;                                     // screens down, and how tall a screen was when that was measured
  let open = 0, flooded = false, raf = 0, last = 0, moved = false;
  let reading = flags.view === 'agent-os', travelling = false, opener = null;
  trip.classList.add('long');

  /* ---- The scenes under the flags ---- */
  function load() {
    loading ??= Promise.all([import('./weld.js'), import('./water.js')])
      .then(([a, b]) => {
        weld = a.weld(steel);
        water = b.water(tank);
        if (!weld.ok || !water.ok) throw new Error('no WebGL');
        wake();
      })
      .catch(ground);
  }
  /* Nothing to scroll to, or no longer: back to the flags, which carry both links. */
  function ground() {
    if (weld) weld.on = false;
    if (water) water.on = false;
    weld = water = null;
    steel.hidden = tank.hidden = true;
    trip.classList.remove('long');
    flags.strike(FLYING);
  }
  steel.addEventListener('progress', wake);
  trip.addEventListener('lost', () => setTimeout(() => weld && !(weld.ok && water.ok) && ground(), 1500)); // most contexts come back

  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    if (!weld || reading) return;
    if (flags.over) return wake();                           // the pilot flag is still on its way down
    // A phone that is turned keeps its place on the trip, not its distance in pixels.
    const tall = pin.clientHeight;
    if (height && tall !== height) scrollTo({ top: s * tall, behavior: 'instant' });
    height = tall;
    s = scrollY / tall;

    const goals = FLYING.map((_, i) => 1 - ease(ramp(s, 0.15 + i * 0.15, 0.5 + i * 0.15)));
    flags.strike(goals);
    weld.letters(goals.filter((g) => g < 0.5).length);
    if (s > 2) weld.finish();
    weld.seam(ramp(s, 2.05, 2.65), s > 2.7);

    const want = weld.sealed ? ramp(s, 2.72, 3.45) : 0;
    open += (want - open) * (calm.matches ? 1 : 1 - Math.exp(-dt * 11));
    if (Math.abs(want - open) < 8e-4) open = want;
    const W = pin.clientWidth, half = Math.max(6, 0.007 * W) / 2;
    tank.style.setProperty('clip-path', open >= 1 ? 'none' : `inset(0 ${((W / 2 - half) * (1 - open ** 1.7)).toFixed(2)}px)`);

    // What cannot be seen is stopped, and cannot be tabbed to.
    weld.on = open < 1 && (s > 0.1 || !weld.lettered);
    flooded = open > 0.16 || (flooded && open > 0);          // the water comes in once the seam is wide enough to see it
    water.on = flooded;
    tank.classList.toggle('open', open > 0);
    steel.inert = open > 0 || !weld.lettered || goals[7] > 0.5;
    tank.inert = open < 0.5;

    if (open !== want) wake();
    else last = 0;
  }
  function wake() {
    raf ||= requestAnimationFrame(tick);
  }

  /* ---- Agent OS: a page of its own, printed on the pilot flag ----
     While it is up there is nothing to scroll, so the document is one screen and the place on the trip is kept for the way back. */
  function print() {
    printing ??= import('./agent-page.js').then(({ markup, equip }) => {
      if (!sheet.firstElementChild) sheet.innerHTML = markup('h2');
      equip(sheet, flags.stir);
    });
    return printing;
  }
  trip.addEventListener('turn', ({ detail: next }) => {
    const { path, title } = PAGES[next];
    reading = next === 'agent-os';
    document.title = title;
    if (!travelling) history.pushState(null, '', path);
    trip.classList.toggle('reading', reading);
    if (reading) steel.inert = tank.inert = true;
    else {
      load();
      scrollTo({ top: s * pin.clientHeight, behavior: 'instant' });
    }
    requestAnimationFrame(arrive);
  });
  /* Once the page that was asked for is up: give it the focus. On the way back, the focus returns to the link that led away. */
  function arrive() {
    if (reading) {
      if (!flags.covering) return void requestAnimationFrame(arrive);
      if (weld) weld.on = water.on = false;
      return sheet.querySelector('.agent-name').focus({ preventScroll: true });
    }
    if (flags.over) return void requestAnimationFrame(arrive);
    wake();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const back = opener?.closest('[inert]') === null ? opener : trip.querySelector('.name');
      back.focus({ preventScroll: true });
    }));
  }
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-turn]');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    const next = link.dataset.turn;
    if (next === 'agent-os') opener = link;
    print().then(() => flags.turn(next), () => location.assign(link.href)); // the address works without this script, too
  });
  addEventListener('popstate', () => {
    const next = location.pathname.startsWith(PAGES['agent-os'].path) ? 'agent-os' : 'home';
    print().then(() => {
      travelling = true;
      flags.turn(next);
      travelling = false;
    }, () => location.reload());
  });

  /* ---- Start ---- */
  addEventListener('scroll', () => {
    if (scrollY > 4) moved = true;
    load();
    wake();
  }, { passive: true });
  new ResizeObserver(wake).observe(pin);
  if (reading) print().catch(() => {});                     // without it the page is still complete, only not at one press
  else setTimeout(load, scrollY > 4 ? 0 : 1500);

  /* Until someone scrolls, now and then there is a flash of work behind the flags. It shows in the notches and the seams. */
  function tease(n = 0) {
    setTimeout(() => {
      if (moved || !trip.classList.contains('long')) return;
      if (weld && !reading && !document.hidden) weld.tease(...SPOTS[n % SPOTS.length]);
      tease(n + 1);
    }, n ? 7000 : 3400);
  }
  tease();
}
