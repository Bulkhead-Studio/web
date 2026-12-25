/**
 * The grid all three scenes are built on: eight cells, four by two, or two by four when the stage is taller than it is wide.
 * A letter is welded, and later set, exactly where its flag flew.
 */
export function cells(W, H) {
  const columns = W < H ? 2 : 4;
  const rows = 8 / columns;
  const seam = Math.max(3, 0.004 * W);                     // the same as --seam in signals.css
  const w = (W - seam * (columns - 1)) / columns;
  const h = (H - seam * (rows - 1)) / rows;
  return { columns, seam, w, h, at: (i) => [(i % columns) * (w + seam), Math.floor(i / columns) * (h + seam)] };
}
