// The canoe and its fisher (DESIGN.md 4.3, scenes/lake/CAST.md): a small canoe far out on the lake, close to the far shore, with
// one fisher in a vest and a broad hat who holds a bent rod over the bow. The picture is of the canoe seen from the side with its
// bow to the left (the scene mirrors it for the other way); it is painted once and used for the canoe and, cut in rows, for its
// reflection. It is drawn around the middle of the hull at the water line (0, 0), in design units, a canoe about 92 units long
// (a hen near it is about 33 units, so a canoe is about three hens: far enough to be small, near enough to read as a boat).
// Pure: no Pixi, no clock; the colours are the day's light's (the scene tints it).
import { n } from '../../../shared/draw-ops.js';
import { makePicture } from '../../../shared/picture/paint.js';

/** Design units for each unit of the drawing below (the hull is 104 units long and 6 to 10 high there). */
const U = 0.885;
/** The half length of the hull in the drawing's own units, and the size of the picture around the water line (its units). */
const HALF = 52;
const WIDE = 150;
const ABOVE = 62;
const BELOW = 18;
/** The picture is painted at this many pixels for each design unit: it is shown small, on a screen that may be a 4K one. */
export const CANOE_RESOLUTION = 4;

/** The gunwale: low in the middle, lifted at both ends. `x` is in the drawing's units. */
const sheer = (x) => -3.4 - 6.6 * Math.abs(x / HALF) ** 2.4;
/** Where the hull meets the water: the ends lift out of it. */
const keel = (x) => -0.2 - 5.5 * Math.abs(x / HALF) ** 3.2;
/** How far the far gunwale stands over the near one in the middle (the canoe is seen a little from above). */
const FAR = 2.5;
const farSheer = (x) => sheer(x) - FAR * (1 - Math.abs(x / HALF) ** 1.6);

const along = (fn, a, b, steps = 26) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const x = a + ((b - a) * i) / steps;
    return [x, fn(x)];
  });
const text = (points) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x * U)} ${n(y * U)}`).join('');
const shape = (points, fill, alpha) => ({
  t: 'path',
  d: `${text(points)}Z`,
  fill,
  ...(alpha === undefined ? {} : { alpha }),
});
const line = (points, stroke, width, alpha) => ({
  t: 'path',
  d: text(points),
  stroke,
  width: n(width * U),
  cap: 'round',
  ...(alpha === undefined ? {} : { alpha }),
});
const oval = (x, y, rx, ry, fill) => ({
  t: 'ellipse',
  x: n(x * U),
  y: n(y * U),
  rx: n(rx * U),
  ry: n(ry * U),
  fill,
});

/** Where the fisher's float lies on the water, in the picture's design units (the line falls from the tip of the rod to it). */
export const FLOAT = Object.freeze({ x: n(-47.5 * U), y: n(-0.6 * U) });
/** Where the stern is (the wake starts behind it), in design units. */
export const STERN = Object.freeze({ x: n(HALF * U), y: 0 });
/** The picture's strip, so that a sprite can be anchored at the water line. */
export const CANOE_ANCHOR = Object.freeze({ x: 0.5, y: ABOVE / (ABOVE + BELOW) });

/** The size of the picture in design units. */
export const CANOE_SIZE = Object.freeze({ width: n(WIDE * U), height: n((ABOVE + BELOW) * U) });

/**
 * The picture of the canoe and its fisher.
 * @returns {ReturnType<typeof makePicture>}
 */
export function canoePicture() {
  const ops = [];
  // the inside, between the near and the far gunwale
  ops.push(shape([...along(farSheer, -HALF, HALF), ...along(sheer, HALF, -HALF)], '#262720'));
  ops.push(line(along(farSheer, -HALF, HALF), '#a58559', 0.5));
  // a thwart (a cross seat) seen end-on, and the load in the bow: a pack and a rolled coat
  ops.push(
    shape(
      [
        [-14, sheer(-14)],
        [-14, sheer(-14) - 1.4],
        [-12.9, sheer(-14) - 1.4],
        [-12.9, sheer(-14)],
      ],
      '#8c7350',
    ),
  );
  ops.push(
    shape(
      [
        [-31, sheer(-31) + 0.5],
        [-31, sheer(-31) - 5.2],
        [-24, sheer(-24) - 5.8],
        [-23, sheer(-23) + 0.5],
      ],
      '#5f5a46',
    ),
  );
  ops.push(
    shape(
      [
        [-31, sheer(-31) - 5.2],
        [-24, sheer(-24) - 5.8],
        [-24.6, sheer(-24) - 6.8],
        [-30.4, sheer(-31) - 6],
      ],
      '#7c7358',
    ),
  );
  ops.push(oval(-19, sheer(-19) - 1.8, 3.2, 1.7, '#9b4f3f'));

  // the fisher: aft of the middle, leaning a little toward the line
  const X0 = 9;
  const hip = sheer(X0) + 0.2;
  const shoulder = [X0 - 3.6, hip - 15.5];
  const [sx, sy] = shoulder;
  ops.push(
    shape(
      [
        [X0 + 3.6, hip],
        [X0 - 3.2, hip],
        [sx - 3.8, sy + 1.5],
        [sx + 2.2, sy - 1.1],
        [sx + 5.2, sy + 0.4],
      ],
      '#34413a',
    ),
  ); // the shirt
  ops.push(
    shape(
      [
        [X0 + 3.4, hip],
        [X0 - 2.6, hip],
        [sx - 3.1, sy + 1.9],
        [sx + 1.9, sy - 0.6],
        [sx + 4.6, sy + 0.9],
      ],
      '#c4893a',
    ),
  ); // the vest
  ops.push(
    shape(
      [
        [X0 + 3.4, hip],
        [X0 + 1.2, hip],
        [sx + 2.4, sy + 0.2],
        [sx + 4.6, sy + 0.9],
      ],
      '#a56f2c',
    ),
  ); // its shade, on his back
  const elbow = [sx - 1.5, sy + 6.5];
  const hand = [sx - 8.5, sy + 5];
  ops.push(line([[sx + 0.6, sy + 1.2], elbow, hand], '#b57a30', 2.5)); // the arm to the rod
  ops.push(oval(hand[0] - 0.6, hand[1], 1.35, 1.35, '#d9b18c'));
  const hx = sx - 0.4;
  const hy = sy - 4.3;
  ops.push(oval(hx, hy, 3, 3, '#d9b18c')); // the head
  ops.push(oval(hx + 0.5, hy - 0.4, 3.1, 1.6, '#3d3c33')); // the hair at the back of the neck
  ops.push(oval(hx - 0.3, hy - 2, 6, 1.15, '#7a6c4c')); // the brim of the hat
  ops.push({
    t: 'path',
    d: `M${n((hx - 3.2) * U)} ${n((hy - 2.2) * U)}Q${n((hx - 3.2) * U)} ${n((hy - 6.6) * U)} ${n((hx - 0.3) * U)} ${n((hy - 6.6) * U)}Q${n((hx + 2.8) * U)} ${n((hy - 6.6) * U)} ${n((hx + 2.8) * U)} ${n((hy - 2.2) * U)}Z`,
    fill: '#7a6c4c',
  });
  ops.push(
    shape(
      [
        [hx - 3.1, hy - 3.5],
        [hx + 2.7, hy - 3.5],
        [hx + 2.7, hy - 2.6],
        [hx - 3.1, hy - 2.6],
      ],
      '#3a3426',
    ),
  ); // the band

  // the rod: from the hand out over the bow, bending a little; the line falls from its tip to the float
  const butt = [hand[0] + 1.5, hand[1] + 1.2];
  const tip = [-43, sy - 21];
  const ctrl = [(butt[0] + tip[0]) / 2 + 2, (butt[1] + tip[1]) / 2 + 1];
  const rodAt = (t) => [
    (1 - t) ** 2 * butt[0] + 2 * (1 - t) * t * ctrl[0] + t * t * tip[0],
    (1 - t) ** 2 * butt[1] + 2 * (1 - t) * t * ctrl[1] + t * t * tip[1],
  ];
  for (let i = 0; i < 12; i++) {
    ops.push(
      line(
        [rodAt(i / 12), rodAt((i + 1) / 12)],
        i < 3 ? '#4a3a2a' : '#2f2a25',
        0.85 - 0.6 * (i / 12),
      ),
    );
  }
  ops.push(
    shape(
      [
        [butt[0] - 0.6, butt[1] - 0.6],
        [butt[0] + 1.8, butt[1] - 0.6],
        [butt[0] + 1.8, butt[1] + 0.6],
        [butt[0] - 0.6, butt[1] + 0.6],
      ],
      '#3a3a3a',
    ),
  );
  ops.push({
    t: 'path',
    d: `M${n(tip[0] * U)} ${n(tip[1] * U)}Q${n((tip[0] - 4.5) * U)} ${n(((tip[1] - 0.6) / 2) * U)} ${n(-47.5 * U)} ${n(-0.6 * U)}`,
    stroke: '#ebeee6',
    width: n(0.2 * U),
    alpha: 0.75,
  });

  // the near side of the hull: green, shaded toward the water, with a pale stripe and a darker wet line at the water
  const hull = [...along(sheer, -HALF, HALF), ...along(keel, HALF, -HALF)];
  ops.push({
    t: 'path',
    d: `${text(hull)}Z`,
    fill: {
      y0: n(-10 * U),
      y1: 0,
      stops: [
        [0, '#5d7152', 1],
        [0.55, '#43563f', 1],
        [1, '#2b3a2e', 1],
      ],
    },
  });
  const wet = (x) => Math.max(sheer(x), keel(x) - 1.4);
  ops.push(shape([...along(wet, -HALF, HALF), ...along(keel, HALF, -HALF)], '#0e1814', 0.55));
  ops.push(
    line(
      along((x) => sheer(x) + 1.7, -HALF + 1, HALF - 1),
      '#e0d6b0',
      0.45,
      0.55,
    ),
  );
  ops.push(line(along(sheer, -HALF, HALF), '#b4905c', 0.95)); // the gunwale
  ops.push(
    line(
      along((x) => sheer(x) - 0.35, -HALF + 3, HALF - 3),
      '#e6cf9f',
      0.28,
    ),
  );
  // a paddle laid across the gunwales behind the fisher, its blade over the side
  ops.push(
    line(
      [
        [22, sheer(22) - 3.4],
        [37, sheer(37) + 0.4],
      ],
      '#8f7447',
      0.65,
    ),
  );
  ops.push(
    shape(
      [
        [36, sheer(36) + 0.2],
        [41.5, sheer(41) + 1.8],
        [42.5, sheer(41) + 4],
        [37.6, sheer(37) + 2.6],
      ],
      '#8f7447',
    ),
  );

  return makePicture(
    {
      x: n((-WIDE / 2) * U),
      y: n(-ABOVE * U),
      width: n(WIDE * U),
      height: n((ABOVE + BELOW) * U),
      resolution: CANOE_RESOLUTION,
    },
    ops,
  );
}
