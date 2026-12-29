/**
 * Every line of the ship, as SVG paths in the units of hull.js.
 * INVARIANT: no line ends in mid-air, and everything in a room stands on, hangs from or leans against something, inside its
 * walls. scripts/check-drawing.mjs measures both. An end that is meant to be free (a tap, an anchor's arm) says so: `free`.
 * WHY a list: these pictures were drawn from the ship by hand, and a change here does not reach them. public/og/*.jpg,
 * assets/bulkhead-web-banner.svg, the icon (public/favicon.svg, public/apple-touch-icon.png, assets/bulkhead-icon.svg), and
 * the banner in Bulkhead-Studio/.github.
 */
import { bow, deck, HANGING, keel, ROOMS, stern } from './hull.js';

const n = (v) => +v.toFixed(2);
const box = (x, y, w, h) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
const ring = (x, y, r) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
/** Books side by side, standing on y. */
const books = (x, y, sizes) => sizes.reduce(([d, at], [w, h]) => [d + box(at, y - h, w, h), at + w], ['', x])[0];

const steps = (from, to, by, f) => {
  const out = [];
  for (let x = from; by > 0 ? x <= to : x >= to; x += by) out.push(`${n(x)} ${n(f(x))}`);
  return out.join('L');
};
export const HULL = `M${steps(-300, 300, 4, deck)}L${steps(300, -300, -4, keel)}Z`;
export const WALLS = ROOMS.slice(1).map(({ a }) => `M${a} ${n(deck(a))}V74`).join('');
export const FLOORS = `M${n(stern(58))} 58H-196M-196 74H208M208 58H${n(bow(58))}`;
/** The part of a room that can flood, before the hull trims it. */
export const roomShape = ({ a, b, floor }) => `M${a} ${n(Math.min(deck(a), deck(b)) - 4)}H${b}V${floor}H${a}Z`;

/** Below the stern: the rudder on its stock, the propeller on its shaft. */
export const STERN_GEAR = [
  { d: `M-287 ${n(keel(-287))}V44M-283 44H-291L-294 95H-283Z` },
  { d: `M${n(stern(84))} 84H-261M-267 81.5h6v5h-6zM-264 81.5C-268 77 -267 68 -264 66C-261 68 -260 77 -264 81.5ZM-264 86.5C-268 91 -267 100 -264 102C-261 100 -260 91 -264 86.5Z` },
];

/* The mast tapers, so what is tied to it needs to know where its sides are. */
const MAST = { x: 150, foot: deck(150), top: -104 };
const side = (y, s) => n(MAST.x + s * (2.2 - (1.3 * (MAST.foot - y)) / (MAST.foot - MAST.top)));
const rail = (xs, last) => {
  const top = (x) => n(deck(x) - 11);
  return `M${xs[0]} ${n(deck(xs[0]))}V${top(xs[0])}L${steps(xs[0], xs.at(-1), xs[1] - xs[0], top)}${last ?? `V${n(deck(xs.at(-1)))}`}`
    + xs.slice(1, last ? undefined : -1).map((x) => `M${x} ${n(deck(x))}V${top(x)}`).join('');
};
/** On deck. `soft` is thin and pale, for whatever is not the ship itself; `slim` is thin, for lines close together. */
export const ON_DECK = [
  { d: rail([-294, -274, -254, -234], `L-214 ${n(deck(-214) - 11)}`), soft: true },
  { d: rail([216, 234, 252, 270]), soft: true },
  { d: `M${side(-100, -1)} -100L-163 -95M${side(-100, 1)} -100L296 ${n(deck(296))}M${side(-97, -1)} -97L59 -63`, soft: true },
  { d: `M${n(MAST.x - 2.2)} ${n(MAST.foot)}L${n(MAST.x - 0.9)} ${MAST.top}h1.8L${n(MAST.x + 2.2)} ${n(MAST.foot)}`, slim: true },
  { d: `M${side(-21.5, -1)} -21.5L59 -63V-60.6L${side(-18.5, -1)} -18.5`, slim: true },
  { d: `M-214 ${n(deck(-214))}V-50H-100V${n(deck(-100))}` },
  { d: `${box(-222, -53, 130, 3)}M-200 -53V-80H-126V-53${box(-208, -83, 90, 3)}` },
  { d: `M-163 -83V-97${ring(-163, -99, 2)}`, soft: true },
  { d: box(-194.5, -73, 17, 12) + box(-171.5, -73, 17, 12) + box(-148.5, -73, 17, 12), soft: true },
  { d: ring(-199, -30, 5) + ring(-180, -30, 5) + ring(-161, -30, 5) + ring(-111, -30, 5), soft: true },
  { d: `M-143 ${n(deck(-143))}V-38Q-143 -42 -139 -42H-129Q-125 -42 -125 -38V${n(deck(-125))}${ring(-134, -32, 3.4)}${ring(-128.4, -19, 0.9)}`, soft: true },
  { d: `M-78 ${n(deck(-78))}V-38H-60V${n(deck(-60))}${box(-80.5, -41, 23, 3)}` },
  { d: 'M-78 -31H-60M-78 -25H-60', soft: true },
  { d: `M26 ${n(deck(26))}V-10H92V${n(deck(92))}${box(23, -13, 72, 3)}` },
  { d: 'M300 -21H308V-18' },
];
const [CRATE, LAMP, LANTERN] = HANGING;
/** What hangs free, drawn hanging straight down from its point in hull.js. */
export const HANGS = {
  crate: { d: `M59 ${CRATE.y}V-47M59 -47L51 -37M59 -47L67 -37${box(51, -37, 16, 14)}M51 -32.3H67M51 -27.7H67`, paper: true },
  lamp: { d: `M45 ${n(LAMP.y)}V5M36 14L41 5H49L54 14ZM42 14A3 3 0 0 0 48 14`, soft: true, room: 3 },
  lantern: { d: `M242 ${n(LANTERN.y)}V-10M239 -5L240.5 -10H243.5L245 -5ZM239.5 -5V5M244.5 -5V5M238 5H246V7.5H238ZM242 3.5C239.6 3.5 240.6 0 242 -2C243.4 0 244.4 3.5 242 3.5Z`, soft: true, room: 5 },
  anchor: { d: `${ring(308, -16.2, 1.8)}M308 -14.4V4M304 -10.5H312M301.4 -4C301.4 1 304.5 4 308 4C311.5 4 314.6 1 314.6 -4`, free: true },
};

/** What is in each room, in the order of ROOMS. `wall`: it hangs on the wall behind. `cloth`: things may float into it. */
export const FURNITURE = [
  [
    { d: 'M-300 2L-284 12Q-248 50 -212 12L-196 2M-284 12Q-248 36 -212 12M-275.36 17.07C-275 10.5 -262 14.5 -262.4 22.08', cloth: true }, // hammock
  ],
  [
    { d: `${box(-190, 10, 28, 64)}M-190 31H-162M-190 52H-162` },                                                   // bookcase
    { d: books(-188, 31, [[3, 14], [4, 16], [3, 12], [3.5, 15]]) + 'M-174.5 31L-170.5 17.5L-167.5 18.4L-171.3 31' },
    { d: books(-180, 52, [[4, 15], [3, 17], [3, 13], [5, 16]]) + box(-188, 48.5, 8, 3.5) + box(-187.3, 45.5, 6.6, 3) },
    { d: books(-188, 74, [[4, 17], [4, 15], [3.5, 18], [5, 14], [3, 16]]) },
    { d: 'M-181 3H-172L-173.2 10H-179.8ZM-176.5 3C-176.5 -2 -180 -4 -183 -4C-183 0 -181 3 -176.5 3ZM-176.5 3C-176.5 -2 -173 -4 -170 -4C-170 0 -172 3 -176.5 3Z' }, // plant
    { d: 'M-139 54V47Q-139 40 -132 40H-123.5Q-116.5 40 -116.5 47V54M-143 71V57.5Q-143 54 -139.5 54T-136 57.5V63H-119.5V57.5Q-119.5 54 -116 54T-112.5 57.5V71ZM-140 71V74M-115.5 71V74' }, // armchair
    { d: `${box(-111, 73, 11, 1)}M-105.5 73V34M-112 34L-108.5 23H-102.5L-99 34Z` },                                // lamp
    { d: `${box(-141, 9, 21, 15)}M-141 20H-120M-133 20V12L-127 20M-133 12L-136 20`, wall: true },                    // picture
  ],
  [
    { d: `${box(-94, 41, 32, 3)}M-92 44V74M-64 44V74${box(-88, 54, 20, 15)}M-85 54V57H-71V54${ring(-85, 49, 1.3)}${ring(-78, 49, 1.3)}${ring(-71, 49, 1.3)}` }, // stove
    { d: `M-71 41V${n(deck(-71))}M-67 41V${n(deck(-67))}` },                                                       // its pipe, to the funnel
    { d: 'M-90 31V39Q-90 41 -88 41H-78Q-76 41 -76 39V31ZM-91 31H-75V29H-91ZM-84.5 29V27H-81.5V29M-90 33.5H-92.5V36H-90M-76 33.5H-73.5V36H-76' }, // pot
    { d: `${box(-60, 41, 48, 3)}M-58 44V74M-14 44V74M-36 44V74${ring(-39.5, 57, 1)}${ring(-32.5, 57, 1)}` },         // counter
    { d: 'M-51 41V32Q-51 27.5 -46.5 27.5T-42 32V34.5H-44.5V32Q-44.5 30 -46.5 30T-48.5 32V41' },                      // tap
    { d: 'M-31 34.5H-17Q-17 41 -24 41T-31 34.5ZM-28.5 34.5A3 3 0 0 1 -23 33.6A3 3 0 0 1 -18.8 34.5' },              // bowl of fruit
    { d: `${box(-56, 14, 44, 2)}M-52 16V21L-47 16M-16 16V21L-21 16`, wall: true },                                  // shelf
    { d: 'M-52 14V7H-46V14M-46 8.5H-43.5V12H-46M-39 14V7H-33V14M-33 8.5H-30.5V12H-33M-25 14V6H-17V14M-26 6H-16V4H-26Z' }, // mugs and a jar
  ],
  [
    { d: `${box(18, 46, 66, 3)}${box(21, 49, 3, 25)}${box(62, 49, 19, 25)}M62 57.3H81M62 65.7H81${ring(71.5, 53, 1)}${ring(71.5, 61.5, 1)}${ring(71.5, 70, 1)}` }, // desk
    { d: `${box(31, 20, 28, 19)}${box(33, 22, 24, 15)}M43 39V44M47 39V44${box(38, 44, 14, 2)}` },                    // screen
    { d: 'M21 46V39H27V46M22 39L21 31H22.6L23.6 39M24.6 39L25.6 30H27.1L26 39' },                                   // pencils
    { d: `${box(89, 57, 14, 2.5)}M100.5 57L102 35H104.5L103 57M91 59.5V74M101 59.5V74` },                           // chair
  ],
  [
    { d: `${box(118, 14, 2.5, 60)}${box(172.5, 14, 2.5, 60)}${box(120.5, 36, 52, 3)}${box(120.5, 60, 52, 3)}M175 16H184V74M175 26H184M175 36H184M175 46H184M175 56H184M175 66H184` }, // bunks and ladder
    { d: 'M120.5 31H172.5M124 31C123 25 125 25.5 127 25.5H134C136 25.5 138 25 137 31M145 31C146 26 149 27 152 26.5C158 25 166 26 172.5 27.5' },
    { d: 'M120.5 55H172.5M124 55C123 49 125 49.5 127 49.5H134C136 49.5 138 49 137 55M141 55C142 51 145 51.5 148 51.5H166C169 51.5 172 52 172.5 53' },
  ],
  [
    { d: `${box(235, 40, 20, 18)}M235 44.5H255M235 53.5H255M235 53.5L255 44.5` },                                  // crate
  ],
];

const spoke = (deg) => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return `M${n(4 * c)} ${n(4 * s - 7.6)}L${n(7.6 * c)} ${n(7.6 * s - 7.6)}`;
};
/** The loose things. Each stands on 0,0; the plain pages set one afloat too. */
export const THINGS = {
  ring: { d: ring(0, -7.6, 7.6) + ring(0, -7.6, 4) + [31, 59, 121, 149, 211, 239, 301, 329].map(spoke).join('') },
  boat: { d: 'M-7.8 -6L-4.8 0H4.8L7.8 -6L3.7 -4.2L0 -11L-3.7 -4.2ZM-3.7 -4.2L0 -2.4L3.7 -4.2M0 -11V-2.4' },
  bucket: { d: 'M-5.5 -10H5.5L4 0H-4ZM-5.5 -10A5.5 5.5 0 0 1 5.5 -10M-5.1 -7.33H5.1' },
  duck: { d: 'M7.8 -8.2C5.6 -6.6 3 -6.6 0.6 -7C3.2 -9.5 2 -14.6 -2 -14.6C-5.6 -14.6 -6.6 -11.8 -5.9 -9.8L-9 -8.6L-5.4 -7.4C-7.8 -5 -7 0 -1.5 0C4.5 0 7.6 -3 7.8 -8.2ZM-0.8 -4.6C1 -2.6 4.4 -2.8 5.2 -5M-2.9 -11.6a0.6 0.6 0 1 0 -1.2 0a0.6 0.6 0 1 0 1.2 0z', free: true },
  ball: { d: ring(0, -6.5, 6.5) + 'M0 -13C-4.5 -9 -4.5 -4 0 0M0 -13C4.5 -9 4.5 -4 0 0' },
  barrel: { d: 'M-5.5 0C-8 -6 -8 -11 -5.5 -17H5.5C8 -11 8 -6 5.5 0ZM-6.91 -4.34H6.91M-6.91 -12.66H6.91' },
};
