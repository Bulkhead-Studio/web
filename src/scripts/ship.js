/**
 * Click a room and it floods; the others stay dry.
 * INVARIANT: water stands only above a room's floor and never higher than the sea outside.
 * With reduced motion nothing moves by itself: a click shows the ship as it comes to rest.
 */
import { deck, HANGING, LOOSE, ROOMS, WATER } from '../data/hull.js';
import { launch, swell } from './afloat.js';

const SAYS = [`${matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click'} a room to flood it.`, 'The others stay dry.', 'Still afloat.'];
const all = (selector) => [...document.querySelectorAll(selector)];
const [svg, sea, surface, vessel, hint] = ['.ship', '.sea', '.surface', '.vessel', '.hint'].map((s) => document.querySelector(s));
const floods = all('.flood').map((g) => g.children), loose = all('.loose'), hanging = all('.hanging'), rooms = all('.room');

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const waves = (x, t) => (calm.matches ? 0 : swell(x, t));
const ship = launch(waves);
const wet = [];

const line = (from, to, by, f) => {
  let d = '';
  for (let x = from; x <= to + 0.01; x += by) d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${f(x).toFixed(2)}`;
  return d;
};

function draw() {
  const { t, sunk, tilt } = ship, degrees = (tilt * 180) / Math.PI, moving = calm.matches ? 0 : 1;
  const top = line(-1300, 1300, 20, (x) => WATER + waves(x, t));
  surface.setAttribute('d', top);
  sea.setAttribute('d', `${top}V1400H-1300Z`);
  vessel.setAttribute('transform', `translate(0 ${sunk.toFixed(3)}) rotate(${degrees.toFixed(3)})`);
  HANGING.forEach(({ x, y }, i) => hanging[i].setAttribute('transform', `rotate(${((ship.hang[i] * 180) / Math.PI - degrees).toFixed(2)} ${x} ${y})`));

  ROOMS.forEach(({ a, b, floor }, i) => {
    const { level, wet: shown } = ship.water(i), ripple = (x) => moving * ship.filled[i] * 0.7 * Math.sin(t * 1.7 + x * 0.09);
    const [water, top] = floods[i];
    const d = shown ? line(a, b, (b - a) / 12, (x) => Math.min(floor, Math.max(deck(x), level - tilt * x + ripple(x)))) : '';
    top.setAttribute('d', d);
    water.setAttribute('d', d && `${d}V${floor}H${a}Z`);

    const { x, y } = LOOSE[i], at = ship.height(i, ripple(x));
    const rock = y - at > 0.5 ? 6 * moving * Math.sin(t * 1.3 + x) - degrees : 0;
    loose[i].setAttribute('transform', `translate(${x} ${at.toFixed(2)}) rotate(${rock.toFixed(1)})`);
  });
}

function toggle(i) {
  const at = wet.indexOf(i);
  if (at >= 0) wet.splice(at, 1);
  else wet.push(i);
  if (wet.length > 2) wet.shift();                          // she is built to float with two rooms open, no more
  ROOMS.forEach((_, k) => ship.flood(k, wet.includes(k)));
  rooms.forEach((room, k) => room.setAttribute('aria-pressed', ship.open[k]));
  hint.textContent = SAYS[wet.length];
  if (calm.matches) rest();
}
function rest() {
  ship.settle();
  draw();
}

rooms.forEach((room, i) => {
  room.setAttribute('role', 'button');
  room.setAttribute('tabindex', '0');
  room.setAttribute('aria-pressed', 'false');
  room.setAttribute('aria-label', `Flood the ${ROOMS[i].name}`);
  room.addEventListener('click', () => toggle(i));
  room.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (!e.repeat) toggle(i);
  });
});
hint.textContent = SAYS[0];
svg.classList.add('ready');

let last = 0;
function frame(now) {
  const dt = Math.min(0.04, (now - last) / 1000);
  last = now;
  if (calm.matches) return;                                 // starts again when the setting changes
  ship.step(dt / 2);
  ship.step(dt / 2);
  draw();
  requestAnimationFrame(frame);
}
const start = () => (calm.matches ? rest() : requestAnimationFrame((now) => { last = now; frame(now); }));
calm.addEventListener('change', start);
start();
