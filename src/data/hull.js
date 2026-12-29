/**
 * The ship's shape, shared by the drawing, the floating and the check. Units: x from -300 (stern) to 300 (bow), y down,
 * 0 at the deck amidships. The page scales them.
 */
export const DEPTH = 92;                                    // from the deck to the flat of the bottom
export const WATER = 42;                                    // where the sea stands on the hull, all rooms dry

export const deck = (x) => -16 * (x / 300) ** 2 - (x > 60 ? 10 * ((x - 60) / 240) ** 2 : 0);
export const keel = (x) => {
  if (x < -205) return DEPTH - 74 * ((-205 - x) / 95) ** 1.6;
  if (x > 222) return DEPTH - 104 * ((x - 222) / 78) ** 1.7;
  return DEPTH;
};
/** Where the hull stands at a given depth, at the stern and at the bow. */
export const stern = (y) => -205 - 95 * ((DEPTH - y) / 74) ** (1 / 1.6);
export const bow = (y) => 222 + 78 * ((DEPTH - y) / 104) ** (1 / 1.7);

/** Six rooms between watertight walls. Below their floors is the bilge, which never floods. */
export const ROOMS = [
  { name: 'hammock room', a: -300, b: -196, floor: 58 },
  { name: 'library', a: -196, b: -98, floor: 74 },
  { name: 'galley', a: -98, b: 8, floor: 74 },
  { name: 'studio', a: 8, b: 112, floor: 74 },
  { name: 'cabin', a: 112, b: 208, floor: 74 },
  { name: 'store', a: 208, b: 300, floor: 58 },
];

/** What hangs free, from which point, and how far down its weight is. A longer one swings slower. */
export const HANGING = [
  { thing: 'crate', x: 59, y: -60.6, length: 30 },          // from the derrick, over the studio's hatch
  { thing: 'lamp', x: 45, y: deck(45), length: 12 },
  { thing: 'lantern', x: 242, y: deck(242), length: 19 },
  { thing: 'anchor', x: 308, y: -18, length: 16 },
];

/** One loose thing in each room: where it rests, and how deep it sits once it floats. */
export const LOOSE = [
  { thing: 'ring', x: -209, y: 58, draught: 5 },
  { thing: 'boat', x: -152.5, y: 74, draught: 2 },
  { thing: 'bucket', x: -2, y: 74, draught: 5 },
  { thing: 'duck', x: 72, y: 46, draught: 3 },
  { thing: 'ball', x: 197, y: 74, draught: 4 },
  { thing: 'barrel', x: 222, y: 58, draught: 8 },
];
