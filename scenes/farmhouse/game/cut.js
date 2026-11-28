// The part of a rectangle that is not covered by other rectangles, as a list of rectangles. Pure. The scene uses it to draw a
// lit window only where nothing stands in front of it (the porch roof, rails and columns), because the lit glass is drawn
// over the grade and so over everything.

/** The rectangles of `obstacles` that overlap `r`, cut to `r`. */
function within(r, obstacles) {
  const out = [];
  for (const o of obstacles) {
    const x0 = Math.max(r.x, o.x);
    const y0 = Math.max(r.y, o.y);
    const x1 = Math.min(r.x + r.w, o.x + o.w);
    const y1 = Math.min(r.y + r.h, o.y + o.h);
    if (x1 > x0 && y1 > y0) out.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }
  return out;
}

/**
 * @param {{x: number, y: number, w: number, h: number}} r
 * @param {{x: number, y: number, w: number, h: number}[]} obstacles
 * @returns {{x: number, y: number, w: number, h: number}[]}  rectangles that together are `r` minus the obstacles, without
 *   overlaps, and with the bands that have the same free spans joined (so there is no seam between two of them)
 */
export function visibleParts(r, obstacles) {
  const hits = within(r, obstacles);
  const ys = [...new Set([r.y, r.y + r.h, ...hits.flatMap((o) => [o.y, o.y + o.h])])].sort(
    (a, b) => a - b,
  );
  const bands = [];
  for (let i = 0; i + 1 < ys.length; i++) {
    const y0 = ys[i];
    const y1 = ys[i + 1];
    const spans = hits
      .filter((o) => o.y < y1 && o.y + o.h > y0)
      .map((o) => [o.x, o.x + o.w])
      .sort((a, b) => a[0] - b[0]);
    let at = r.x;
    const free = [];
    for (const [a, b] of spans) {
      if (a > at) free.push([at, a]);
      at = Math.max(at, b);
    }
    if (at < r.x + r.w) free.push([at, r.x + r.w]);
    const key = JSON.stringify(free);
    const last = bands[bands.length - 1];
    if (last && last.key === key) last.y1 = y1;
    else bands.push({ y0, y1, free, key });
  }
  return bands.flatMap((b) =>
    b.free.map(([x0, x1]) => ({ x: x0, y: b.y0, w: x1 - x0, h: b.y1 - b.y0 })),
  );
}

/** The part of `a` that is inside `b`, or null. */
export function clipRect(a, b) {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
