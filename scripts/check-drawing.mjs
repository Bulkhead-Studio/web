#!/usr/bin/env node
/**
 * Measures the ship, so that nobody has to find a loose line by eye.
 * 1. Every end of every open line meets another line, unless the drawing marks it `free`.
 * 2. Everything in a room is inside its walls, floor, ceiling and hull, and touches one of them or another thing.
 * 3. Nothing loose runs into the furniture, wherever the water lifts it.
 * 4. What hangs free swings when the ship moves, and never into anything.
 * 5. With any one or two rooms flooded, the deck stays dry.
 * usage: node scripts/check-drawing.mjs [--self-test] [--swings]
 */
import * as drawing from '../src/data/drawing.js';
import { bow, deck, HANGING, keel, LOOSE, ROOMS, stern } from '../src/data/hull.js';
import { launch, swell } from '../src/scripts/afloat.js';

const NEAR = 0.35;                                          // less than half the thinnest line, at the largest size

/** A path as polylines: [{ points, closed }]. Knows the commands the drawing uses. */
function trace(d) {
  const out = [], argc = { M: 2, L: 2, H: 1, V: 1, Q: 4, T: 2, C: 6, A: 7, Z: 0 };
  let x = 0, y = 0, sub, bend, i = 0, op = '';
  const words = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g);
  const curve = (at) => { for (let k = 1; k <= 24; k++) sub.points.push(at(k / 24)); [x, y] = sub.points.at(-1); };
  while (i < words.length) {
    if (/[a-zA-Z]/.test(words[i])) op = words[i++]; else if (op === 'M') op = 'L'; else if (op === 'm') op = 'l';
    const C = op.toUpperCase(), rel = op !== C, a = words.slice(i, (i += argc[C])).map(Number);
    if (argc[C] === undefined || a.length < argc[C]) throw new Error(`cannot read ${op} in ${d}`);
    if (rel && C !== 'A') a.forEach((v, k) => (a[k] = v + (C === 'V' || (C !== 'H' && k % 2) ? y : x)));
    const [x0, y0] = [x, y], was = bend;
    bend = null;
    if (C === 'M') { sub = { points: [[(x = a[0]), (y = a[1])]], closed: false }; out.push(sub); }
    else if (C === 'Z') { sub.closed = true; sub.points.push(sub.points[0]); [x, y] = sub.points[0]; }
    else if (C === 'L') sub.points.push([(x = a[0]), (y = a[1])]);
    else if (C === 'H') sub.points.push([(x = a[0]), y]);
    else if (C === 'V') sub.points.push([x, (y = a[0])]);
    else if (C === 'C') curve((t) => [0, 1].map((k) => (1 - t) ** 3 * [x0, y0][k] + 3 * (1 - t) ** 2 * t * a[k] + 3 * (1 - t) * t * t * a[k + 2] + t ** 3 * a[k + 4]));
    else if (C === 'Q' || C === 'T') {
      const c = C === 'Q' ? a.slice(0, 2) : was ? [2 * x0 - was[0], 2 * y0 - was[1]] : [x0, y0], e = a.slice(-2);
      curve((t) => [0, 1].map((k) => (1 - t) ** 2 * [x0, y0][k] + 2 * (1 - t) * t * c[k] + t * t * e[k]));
      bend = c;
    } else {                                                // circular arcs only
      const [r0, , , large, sweep] = a, ex = a[5] + (rel ? x : 0), ey = a[6] + (rel ? y : 0), half = Math.hypot(ex - x, ey - y) / 2, r = Math.max(r0, half);
      const h = Math.sqrt(r * r - half * half) * (large === sweep ? -1 : 1), cx = (x + ex) / 2 - (h * (ey - y)) / (2 * half), cy = (y + ey) / 2 + (h * (ex - x)) / (2 * half);
      const from = Math.atan2(y - cy, x - cx);
      let turn = Math.atan2(ey - cy, ex - cx) - from;
      if (sweep && turn <= 0) turn += 2 * Math.PI;
      if (!sweep && turn >= 0) turn -= 2 * Math.PI;
      curve((t) => [cx + r * Math.cos(from + turn * t), cy + r * Math.sin(from + turn * t)]);
    }
  }
  return out;
}

const toLine = ([px, py], [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
/** Distance from a point to a set of polylines, ignoring its own end of its own line. */
const distance = (p, lines, own, end) => {
  let best = Infinity;
  for (const line of lines) {
    const last = line.points.length - 2;
    for (let k = 0; k <= last; k++) if (!(line === own && (end ? k === last : k === 0))) best = Math.min(best, toLine(p, line.points[k], line.points[k + 1]));
  }
  return best;
};
/** Do two pieces of line cross, away from the point where one of them hangs? */
const cross = (a, b, c, d, pin) => {
  const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
  if (!den) return false;
  const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 && Math.hypot(a[0] + t * (b[0] - a[0]) - pin[0], a[1] + t * (b[1] - a[1]) - pin[1]) > 1.5;
};
const place = (lines, x, y) => lines.map((l) => ({ ...l, points: l.points.map(([a, b]) => [a + x, b + y]) }));
const say = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`;

function inspect({ rises, swings, HULL, WALLS, FLOORS, STERN_GEAR, ON_DECK, HANGS, FURNITURE, THINGS }) {
  const errors = [], shell = [HULL, WALLS, FLOORS].flatMap(trace), items = [];
  const add = (name, { d, ...rest }, x = 0, y = 0) => items.push({ name, ...rest, lines: place(trace(d), x, y) });
  STERN_GEAR.forEach((item, i) => add(`stern gear ${i + 1}`, item));
  ON_DECK.forEach((item, i) => add(`on deck ${i + 1}`, item));
  HANGING.forEach(({ thing }) => add(thing, HANGS[thing]));
  FURNITURE.forEach((list, room) => list.forEach((item, i) => add(`${ROOMS[room].name} ${i + 1}`, { ...item, room })));
  LOOSE.forEach(({ thing, x, y }, room) => add(thing, { ...THINGS[thing], room }, x, y));

  const all = [...shell, ...items.flatMap((item) => item.lines)];
  const loose = (name, lines) => {
    for (const line of lines) if (!line.closed) for (const end of [0, 1]) {
      const p = line.points.at(end ? -1 : 0), gap = distance(p, all, line, end);
      if (gap > NEAR) errors.push(`${name}: a line ends in mid-air at ${say(p)}, ${gap.toFixed(1)} from the nearest`);
    }
  };
  loose('walls and floors', shell);
  for (const { name, lines, free, room, wall } of items) {
    if (!free) loose(name, lines);
    if (room === undefined) continue;
    const { a, b, floor } = ROOMS[room], points = lines.flatMap((l) => l.points);
    const out = points.find(([x, y]) => x < Math.max(a, stern(Math.min(y, 91))) - NEAR && x < 0 || x < a - NEAR || x > b + NEAR || (x > 0 && x > bow(Math.min(y, 91)) + NEAR) || y > floor + NEAR || y < deck(x) - NEAR || y > keel(x) + NEAR);
    if (out) errors.push(`${name}: pokes out of the ${ROOMS[room].name} at ${say(out)}`);
    const others = [...shell, ...items.filter((o) => o.room === room && o.name !== name).flatMap((o) => o.lines)];
    if (!wall && Math.min(...points.map((p) => distance(p, others))) > NEAR) errors.push(`${name}: hangs in the air in the ${ROOMS[room].name}`);
  }
  const span = ({ points }) => [0, 1].flatMap((k) => [Math.min(...points.map((p) => p[k])), Math.max(...points.map((p) => p[k]))]);
  LOOSE.forEach(({ thing, y }, i) => {
    const it = items.find(({ name }) => name === thing), [l, r, top, b] = span({ points: it.lines.flatMap((line) => line.points) }), t = top - (y - rises[i]);
    for (const other of items) if (other !== it && other.room === it.room && !other.cloth) for (const line of other.lines) {
      const [ol, or, ot, ob] = span(line);
      if (Math.min(r, or) - Math.max(l, ol) > NEAR && Math.min(b, ob) - Math.max(t, ot) > NEAR) { errors.push(`${thing}: runs into ${other.name}, at rest or afloat`); break; }
    }
  });
  HANGING.forEach(({ thing, x, y }, i) => {
    const it = items.find(({ name }) => name === thing), others = [...shell, ...items.filter((o) => o !== it && o.room === it.room).flatMap((o) => o.lines)];
    for (let k = 0; k <= 8; k++) {
      const a = swings[i].from + ((swings[i].to - swings[i].from) * k) / 8, [c, s] = [Math.cos(a), Math.sin(a)];
      const lines = it.lines.map((l) => l.points.map(([px, py]) => [x + (px - x) * c - (py - y) * s, y + (px - x) * s + (py - y) * c]));
      const hit = lines.some((p) => others.some(({ points: q }) => p.some((_, m) => m && q.some((_, o) => o && cross(p[m - 1], p[m], q[o - 1], q[o], [x, y])))));
      if (hit) return errors.push(`${thing}: swings into something at ${((a * 180) / Math.PI).toFixed(1)} degrees`);
    }
  });
  return { errors, count: all.length };
}

function sinkings() {
  const errors = [], rises = LOOSE.map(({ y }) => y);
  let least = Infinity;
  for (let i = 0; i < ROOMS.length; i++) for (let j = i; j < ROOMS.length; j++) {
    const ship = launch();
    ship.flood(i, true);
    ship.flood(j, true);
    ship.settle();
    least = Math.min(least, ship.freeboard());
    rises.forEach((y, k) => (rises[k] = Math.min(y, ship.height(k))));
    if (ship.freeboard() < 8) errors.push(`flooding the ${ROOMS[i].name} and the ${ROOMS[j].name} leaves the deck ${ship.freeboard().toFixed(1)} above water`);
  }
  return { errors, least, rises };
}

/** How far each hanging thing swings, seen from the ship, while rooms flood and drain in a swell. */
function voyage() {
  const errors = [], swings = HANGING.map(() => ({ from: 0, to: 0, idle: 0, after: 0 })), degrees = 180 / Math.PI;
  for (let i = 0; i < ROOMS.length; i++) for (let j = i; j < ROOMS.length; j++) {
    const ship = launch(swell);
    for (let k = 0; k < 40 * 60; k++) {
      if (k === 15 * 60) ship.flood(i, true);
      if (k === 18 * 60) ship.flood(j, true);
      if (k === 32 * 60) [i, j].forEach((room) => ship.flood(room, false));
      ship.step(1 / 60);
      if (k > 5 * 60) swings.forEach((s, h) => {
        const angle = ship.hang[h] - ship.tilt, away = Math.abs(ship.hang[h]) * degrees;
        s.from = Math.min(s.from, angle);
        s.to = Math.max(s.to, angle);
        if (k < 15 * 60) s.idle = Math.max(s.idle, away); else s.after = Math.max(s.after, away);
      });
    }
  }
  swings.forEach(({ idle, after }, h) => { if (idle < 1 || after < 3) errors.push(`${HANGING[h].thing}: barely swings (${idle.toFixed(1)} degrees in the swell, ${after.toFixed(1)} after a flood)`); });
  return { errors, swings };
}

const sea = sinkings(), ride = voyage(), measured = { rises: sea.rises, swings: ride.swings };
const { errors, count } = inspect({ ...drawing, ...measured });
errors.push(...sea.errors, ...ride.errors);
if (process.argv.includes('--swings')) console.table(ride.swings.map(({ from, to, idle, after }, i) => ({ thing: HANGING[i].thing, ...Object.fromEntries(Object.entries({ from: (from * 180) / Math.PI, to: (to * 180) / Math.PI, idle, after }).map(([k, v]) => [k, +v.toFixed(1)])) })));
if (process.argv.includes('--self-test')) {
  const change = (key, edit) => { const copy = structuredClone({ ...drawing, ...measured, roomShape: null }); edit(copy[key]); return inspect(copy).errors; };
  const controls = [
    ['a stay that misses the mast', 'mid-air', change('ON_DECK', (list) => (list[2].d = list[2].d.replace('L-163 -95', 'L-163 -90L-150 -92')))],
    ['a chair leg short of the floor', 'mid-air', change('FURNITURE', (rooms) => (rooms[3][3].d = rooms[3][3].d.replace('M91 59.5V74', 'M91 59.5V72')))],
    ['a bookcase through the floor', 'pokes out', change('FURNITURE', (rooms) => (rooms[1][0].d = 'M-190 10h28v70h-28z'))],
    ['a pot above the stove', 'hangs in the air', change('FURNITURE', (rooms) => (rooms[2][2].d = 'M-90 25h12v8h-12z'))],
    ['a paper boat too big for its place', 'runs into', change('THINGS', (things) => (things.boat.d = 'M-12 -6H12V0H-12Z'))],
    ['a clock where the ball floats up', 'runs into', change('FURNITURE', (rooms) => rooms[4].push({ d: 'M190 20h12v12h-12z', wall: true }))],
    ['a screen in the way of the lamp', 'swings into', change('FURNITURE', (rooms) => rooms[3].push({ d: 'M31 13h28v7h-28z' }))],
  ];
  for (const [name, reason, found] of controls) if (!found.some((e) => e.includes(reason))) errors.push(`self-test missed ${name}`);
}
if (errors.length) {
  console.error(errors.slice(0, 12).join('\n'));
  process.exit(1);
}
console.log(`drawing ok (${count} lines, no loose ends, nothing swings into anything, deck at least ${sea.least.toFixed(1)} above water)`);
