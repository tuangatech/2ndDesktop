// The hay is a thing on the ground that an animal walks round, not through. Pure. A place is [across, deep] in ground
// units from the middle of the pile (deep grows towards the viewer), and the pile, with room for the body of the one that
// passes, is an ellipse: `a` to each side and `b` to the front and the back, its middle `ahead` of the pile's (towards the
// viewer, 0 if not given).

const TAU = 2 * Math.PI;
/** Radians between two points of the curve round the pile. */
const STEP = 0.15;

/** A place as the ellipse sees it: in shares of its half-axes, from its own middle. */
const unit = ([x, y], { a, b, ahead = 0 }) => [x / a, (y - ahead) / b];
/** And back: the place in ground units. */
const ground = ([u, v], { a, b, ahead = 0 }) => [u * a, v * b + ahead];

export const inPile = (at, pile) => Math.hypot(...unit(at, pile)) < 1 - 1e-9;

/** The place itself, or for one in the pile the nearest way out from its middle (to the front from the very middle). */
export function outOf(at, pile) {
  if (!inPile(at, pile)) return at;
  const [u, v] = unit(at, pile);
  const r = Math.hypot(u, v);
  return ground(r < 1e-6 ? [0, 1] : [u / r, v / r], pile);
}

const lengthOf = (points) =>
  points.reduce(
    (sum, p, i) => (i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0),
    0,
  );

/** Whether the straight line between two places outside the pile stays outside it. */
function clear(from, to, pile) {
  const [px, py] = unit(from, pile);
  const [qx, qy] = unit(to, pile);
  const [dx, dy] = [qx - px, qy - py];
  const along = dx || dy ? Math.min(1, Math.max(0, -(px * dx + py * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px + dx * along, py + dy * along) >= 1 - 1e-6;
}

/**
 * The way from one place to another: a straight line, or when that goes through the pile, round its nearer side (to the
 * edge, along it, and away). One that starts or ends in the pile first steps out of it, or last steps into it.
 * @param {[number, number]} from
 * @param {[number, number]} to
 * @param {{a: number, b: number}} pile
 * @returns {[number, number][]}  the corners of the way, `from` first and `to` last
 */
export function wayRound(from, to, pile) {
  const [start, end] = [outOf(from, pile), outOf(to, pile)];
  const head = start === from ? [from] : [from, start];
  const tail = end === to ? [to] : [end, to];
  if (clear(start, end, pile)) return [...head, ...tail];
  // In the space where the pile is a circle of radius 1: where each end sees the edge.
  const seen = (place) => {
    const [u, v] = unit(place, pile);
    return { angle: Math.atan2(v, u), reach: Math.acos(Math.min(1, 1 / Math.hypot(u, v))) };
  };
  const [s, t] = [seen(start), seen(end)];
  const ways = [1, -1].map((side) => {
    const first = s.angle + side * s.reach;
    const sweep = (((side * (t.angle - side * t.reach - first)) % TAU) + TAU) % TAU;
    const steps = Math.max(1, Math.ceil(sweep / STEP));
    const curve = Array.from({ length: steps + 1 }, (_, i) => {
      const at = first + (side * sweep * i) / steps;
      return ground([Math.cos(at), Math.sin(at)], pile);
    });
    return [...head, ...curve, ...tail];
  });
  return lengthOf(ways[0]) <= lengthOf(ways[1]) ? ways[0] : ways[1];
}

/**
 * The place a share `e` (0 to 1) of the way along, by length, and the direction of the way there.
 * @returns {{at: [number, number], heading: number, length: number}}
 */
export function along(way, e) {
  const length = lengthOf(way);
  let left = Math.min(1, Math.max(0, e)) * length;
  let i = 1;
  let size = Math.hypot(way[1][0] - way[0][0], way[1][1] - way[0][1]);
  while (i < way.length - 1 && (left > size || size < 1e-9)) {
    left -= size;
    i++;
    size = Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]);
  }
  const [p, q] = [way[i - 1], way[i]];
  const f = size > 0 ? Math.min(1, left / size) : 1;
  return {
    at: [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f],
    heading: Math.atan2(q[1] - p[1], q[0] - p[0]),
    length,
  };
}
