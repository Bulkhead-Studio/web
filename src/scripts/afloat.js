/**
 * How the ship floats: slices of hull push up, a flooded room pushes less, and the ship sinks and tilts until it balances.
 * What hangs free hangs from a moving point: it stays behind when the ship moves, and swings until that dies away.
 * INVARIANT: with any two rooms flooded the deck stays above water, or "Still afloat." would be a lie (check-drawing.mjs).
 */
import { deck, HANGING, keel, LOOSE, ROOMS, WATER } from '../data/hull.js';

const SOAK = 0.78;                                          // how much of a room water can fill; the rest is furniture
const SLICES = [];
for (let x = -297; x <= 297; x += 6) SLICES.push({ x, top: deck(x), bottom: keel(x), room: ROOMS.findIndex(({ b }) => x < b) });
const lift = SLICES.map(({ bottom }) => Math.max(0, bottom - WATER));
const WEIGHT = lift.reduce((sum, h) => sum + h, 0);
const CENTRE = SLICES.reduce((sum, { x }, i) => sum + x * lift[i], 0) / WEIGHT;

const PULL = 200;                                           // gravity, for what hangs: a lamp takes 1.5 s to swing, the crate 2.4 s
const DRAG = 0.45;
const LEVER = 450;                                          // how far the ship's tilting throws them. Exaggerated, or it would not show
const JOLT = 0.02;                                          // the sea coming in

/** A long swell that the whole ship rides, and a shorter one across it. How far the sea is below its level at x. */
export const swell = (x, t) => 4.2 * Math.sin(x * 0.0062 + t * 0.9) + 1.1 * Math.sin(x * 0.021 - t * 0.63);

/** @param {(x: number, t: number) => number} sea a swell, or a flat sea by default */
export function launch(sea = () => 0) {
  const ship = {
    t: 0, sunk: 0, tilt: 0,
    filled: ROOMS.map(() => 0),                             // 0 dry, 1 level with the sea
    open: ROOMS.map(() => false),
    hang: HANGING.map(() => 0),                             // angle from straight down, clockwise
    step(dt) {
      let up = 0, turn = 0;
      ship.t += dt;
      for (const { x, top, bottom, room } of SLICES) {
        const drop = ship.sunk + x * ship.tilt, low = bottom + drop;
        const high = Math.max(WATER + sea(x, ship.t), top + drop), floor = Math.min(low, ROOMS[room].floor + drop);
        const push = Math.max(0, low - high) - ship.filled[room] * SOAK * Math.max(0, floor - high);
        up += push;
        turn += push * (x - CENTRE);
      }
      fall += (((WEIGHT - up) / WEIGHT) * 26 - fall * 1.5) * dt;
      spin += (-turn / (WEIGHT * 1000) - spin * 1.4) * dt;
      ship.sunk += fall * dt;
      ship.tilt += spin * dt;
      HANGING.forEach(({ length }, i) => {
        swing[i] += (LEVER * (spin - spun) - (PULL * ship.hang[i] + DRAG * length * swing[i]) * dt) / length;
        ship.hang[i] += swing[i] * dt;
      });
      spun = spin;
      ship.filled = ship.filled.map((f, i) => f + Math.max(-dt * 0.42, Math.min(dt * 0.42, (ship.open[i] ? 1 : 0) - f)));
    },
    /** Open a room to the sea, or pump it dry. Either way she feels it. */
    flood(i, open) {
      if (ship.open[i] === open) return;
      ship.open[i] = open;
      spin += ((open ? JOLT : -JOLT / 2) * ((ROOMS[i].a + ROOMS[i].b) / 2 - CENTRE)) / 300;
    },
    settle() {
      for (let i = 0; i < 1500; i++) ship.step(1 / 60);
      swing.fill(0);
      ship.hang.fill(0);
    },
    /**
     * The water in a room, seen from the tilted ship: its surface is at `level - tilt * x`, and `dry` is where that starts.
     * Full means level with the sea outside; a room whose floor is above the sea stays dry.
     */
    water(i) {
      const { a, b, floor } = ROOMS[i], dry = floor + Math.max(ship.tilt * a, ship.tilt * b), full = Math.min(dry, WATER - ship.sunk);
      const level = dry + (full - dry) * ship.filled[i];
      return { level, wet: ship.filled[i] > 0.002 && dry - level > 0.2 };
    },
    /** Where the loose thing of a room stands or floats. */
    height(i, ripple = 0) {
      const { x, y, draught } = LOOSE[i], { level, wet } = ship.water(i);
      return wet ? Math.min(y, Math.max(deck(x) + 20, level - ship.tilt * x + ripple + draught)) : y;
    },
    /** The least height of the deck above a flat sea. */
    freeboard: () => Math.min(...SLICES.map(({ x, top }) => WATER - (top + ship.sunk + x * ship.tilt))),
  };
  const swing = HANGING.map(() => 0);
  let fall = 0, spin = 0, spun = 0;
  return ship;
}
