// The fish of the lake (docs/scenes/lake-cast.md, J1 the largemouth bass, J2 the rainbow trout): the shape of its body and fins,
// and how it moves in the air and at the surface: a leap (it breaks the water, curls, shakes its head and falls back) and a rise
// (it comes up under a fly, the snout and the back break the surface, and it goes down). Units are centimetres, +x is forward
// (the nose), y up, z towards the viewer; the origin is the middle of the body and the water is at y = 0 of the box, so `lift` is
// the height of the middle of the fish above the water (below 0, it is under). A bass is 38 cm long, a trout 42.
import { clamp01, lerp, smooth } from '../../../shared/math.js';
import { createShape, lit, mixc, speckle } from './build3.js';
import { about, chain, mul, rotX, rotY, rotZ, translate } from './math3.js';

/**
 * The joints: the root (where the fish is in the world), six along the spine from the head to the tail (a bend about each),
 * the lower jaw, the tail fin and the two pectoral fins.
 */
export const J = {
  root: 0,
  spine: [1, 2, 3, 4, 5, 6],
  jaw: 7,
  tail: 8,
  pectoral: [9, 10],
  count: 11,
};
const SIDE = [-1, 1];

/** How a kind is made: its length, the rings of its body (where, how far up, how deep, how wide), its fins and its paint. */
const KINDS = {
  bass: {
    length: 38,
    // x, middle height, half depth, half width
    body: [
      [18.2, -0.2, 1.1, 1.2],
      [16.5, 0.1, 2.5, 2.1],
      [12, 0.5, 4.2, 2.7],
      [6, 0.7, 5.3, 2.9],
      [-1, 0.6, 5.1, 2.7],
      [-7, 0.5, 4.2, 2.2],
      [-12, 0.4, 2.8, 1.5],
      [-16, 0.3, 1.7, 0.9],
      [-18.6, 0.3, 1.45, 0.65],
    ],
    spine: [11, 4, -3, -9, -14, -18],
    jaw: { pivot: [14.4, -1.1, 0], length: 4.8, drop: 1.9 },
    eye: [14.6, 1.7, 2.3],
    gill: [10.5, 0.1, 2.1],
    dorsal: [
      { from: 7, to: -3.5, high: [0.4, 4.2, 5, 4.6, 3.4, 1.2], spiny: true },
      { from: -5.5, to: -13, high: [0.5, 3.6, 3.6, 2.6, 1.2], spiny: false },
    ],
    anal: { from: -6, to: -12, high: [0.4, 3, 2.6, 1.4] },
    pelvic: { x: 4.5, size: 4 },
    pectoral: { x: 9.2, size: 5.4, y: -1.6 },
    tail: { tip: 7.6, reach: 6.6, notch: 0.55 },
    adipose: false,
    paint: {
      back: '#506a34',
      flank: '#8ea25a',
      low: '#bcc684',
      belly: '#ece6c9',
      band: '#26331d',
      gill: '#b8b36a',
      eye: '#a97a2c',
      fin: '#74834a',
      finRay: '#46552d',
      mouth: '#7b3030',
      lip: '#9ba66c',
    },
  },
  trout: {
    length: 42,
    body: [
      [20.2, -0.2, 0.9, 1],
      [18.5, 0.1, 2, 1.6],
      [14, 0.4, 3.4, 2.1],
      [7, 0.6, 4.4, 2.4],
      [0, 0.5, 4.4, 2.35],
      [-7, 0.4, 3.9, 2],
      [-13, 0.3, 2.8, 1.4],
      [-17.5, 0.2, 1.6, 0.85],
      [-20.6, 0.2, 1.4, 0.6],
    ],
    spine: [13, 5, -3, -10, -16, -20],
    jaw: { pivot: [16, -1, 0], length: 4.2, drop: 1.6 },
    eye: [16.4, 1.5, 1.9],
    gill: [12.2, 0.1, 1.85],
    dorsal: [{ from: 5, to: -2.5, high: [0.4, 3.6, 4.4, 3.4, 1.0], spiny: false }],
    anal: { from: -8, to: -13, high: [0.4, 2.4, 2.3, 1.2] },
    pelvic: { x: 0, size: 3.6 },
    pectoral: { x: 12, size: 4.8, y: -2 },
    tail: { tip: 5.6, reach: 4.6, notch: 0.25 },
    adipose: true,
    paint: {
      back: '#56694e',
      flank: '#9fae9c',
      low: '#d1d8cf',
      belly: '#f1eee6',
      band: '#c4657a',
      gill: '#cc8d93',
      eye: '#7b8680',
      fin: '#8d9b86',
      finRay: '#4a5645',
      mouth: '#74302f',
      lip: '#a9ada0',
    },
  },
};

const cache = new Map();
export const fishShape = (kind = 'bass') => {
  if (!cache.has(kind)) cache.set(kind, buildFish(kind));
  return cache.get(kind);
};

/** The line of the body at x: its middle, half depth and half width (linear between the rings of the table). */
function profile(table, x) {
  for (let i = 0; i < table.length - 1; i++) {
    const [x0, y0, a0, b0] = table[i];
    const [x1, y1, a1, b1] = table[i + 1];
    if (x <= x0 && x >= x1) {
      const t = (x0 - x) / (x0 - x1);
      return { y: lerp(y0, y1, t), a: lerp(a0, a1, t), b: lerp(b0, b1, t) };
    }
  }
  const [, y0, a0, b0] = table[x > table[0][0] ? 0 : table.length - 1];
  return { y: y0, a: a0, b: b0 };
}

/** The weights of a vertex at x: it follows the spine joint of its place and, between two pivots, both, smoothly. */
const spineSkin = (xs) => (x) => {
  if (x >= xs[0]) return [J.spine[0], J.spine[0], 0];
  for (let k = 0; k < xs.length - 1; k++) {
    if (x <= xs[k] && x >= xs[k + 1])
      return [J.spine[k], J.spine[k + 1], smooth((xs[k] - x) / (xs[k] - xs[k + 1]))];
  }
  return [J.spine[xs.length - 1], J.spine[xs.length - 1], 0];
};

function buildFish(name) {
  const K = KINDS[name];
  const P = K.paint;
  const shape = createShape();
  const ring = (x, y, a, b, z = 0) => ({ p: [x, y, z], a, b });
  const along = spineSkin(K.spine);
  const top = (x) => {
    const q = profile(K.body, x);
    return q.y + q.a;
  };
  const bottom = (x) => {
    const q = profile(K.body, x);
    return q.y - q.a;
  };

  // ---- the body: one smooth tube from the nose to the root of the tail
  shape.tube(
    K.body.map(([x, y, a, b]) => ring(x, y, a, b)),
    {
      skin: (t, p) => along(p[0]),
      count: 54,
      segments: 22,
      colour: (t, p) => {
        const [x, y] = p;
        const q = profile(K.body, x);
        const h = (y - q.y) / Math.max(0.5, q.a); // -1 at the belly, +1 on the back
        // the back is dark, the flank lighter, the belly pale; the colours meet softly
        let c = mixc(P.flank, P.back, smooth(clamp01((h - 0.15) / 0.65)));
        c = mixc(c, P.low, smooth(clamp01((0.0 - h) / 0.5)));
        c = mixc(c, P.belly, smooth(clamp01((-0.45 - h) / 0.4)));
        if (name === 'bass') {
          // a broken dark band along the middle of the flank, in blotches
          const blotch = 0.55 + 0.45 * Math.sin(x * 0.85 + Math.sin(x * 0.31) * 2);
          const along1 = smooth(clamp01((x + 14) / 3)) * smooth(clamp01((13 - x) / 3));
          const inBand = smooth(clamp01(1 - Math.abs(h - 0.05) / 0.28));
          c = mixc(c, P.band, inBand * along1 * clamp01(blotch + 0.2) * 0.85);
        } else {
          // the pink band of a rainbow trout, gill to tail
          const along1 = smooth(clamp01((x + 17) / 4)) * smooth(clamp01((12 - x) / 2));
          c = mixc(c, P.band, smooth(clamp01(1 - Math.abs(h - 0.1) / 0.3)) * along1 * 0.75);
        }
        // the gill cover and the throat are a little paler and the snout darker
        c = mixc(
          c,
          P.gill,
          smooth(clamp01((x - 9.5) / 1.2)) * smooth(clamp01((14 - x) / 1.2)) * 0.35,
        );
        return lit(c, 0.94 + speckle(p, 1.6) * 0.1);
      },
    },
  );

  // ---- the head: the lower jaw (a joint of its own), the eyes, the gill covers, the dark of the open mouth
  const J0 = K.jaw;
  const jawEnd = J0.pivot[0] + J0.length;
  shape.tube(
    [
      ring(J0.pivot[0] - 0.6, J0.pivot[1] + 0.1, 1.3, 1.6),
      ring(J0.pivot[0] + J0.length * 0.45, J0.pivot[1] - 0.3, 1.0, 1.35),
      ring(jawEnd, J0.pivot[1] + J0.drop * 0.3, 0.6, 0.85),
    ],
    {
      skin: [J.jaw, J.jaw, 0],
      count: 9,
      segments: 10,
      colour: (t) => mixc(mixc(P.flank, P.low, 0.7), P.lip, t * 0.35),
    },
  );
  // the line of the mouth on each side, from the nose back under the eye
  for (const s of SIDE) {
    const line = [jawEnd - 0.8, J0.pivot[0] + 1.2, J0.pivot[0] - 1.2].map((x, i) => {
      const y = J0.pivot[1] + 0.35 - i * 0.12;
      const q = profile(K.body, x);
      const across = Math.sqrt(Math.max(0.05, 1 - ((y - q.y) / q.a) ** 2));
      return ring(x, y, 0.13, 0.13, q.b * across * 0.97 * s);
    });
    shape.tube(line, {
      skin: [J.spine[0], J.spine[0], 0],
      count: 7,
      segments: 5,
      colour: P.mouth,
      caps: [false, false],
    });
  }
  shape.ellipsoid([J0.pivot[0] + 1.6, J0.pivot[1] - 0.2, 0], [J0.length * 0.55, 0.8, 1.3], {
    skin: [J.spine[0], J.spine[0], 0],
    colour: P.mouth,
    count: 6,
    segments: 8,
  });
  for (const s of SIDE) {
    const [ex, ey, ez] = K.eye;
    shape.ellipsoid([ex, ey, ez * s], [1.05, 1.05, 0.55], {
      skin: [J.spine[0], J.spine[0], 0],
      colour: P.eye,
      count: 7,
      segments: 8,
    });
    shape.ellipsoid([ex + 0.2, ey, (ez + 0.3) * s], [0.5, 0.5, 0.4], {
      skin: [J.spine[0], J.spine[0], 0],
      colour: '#0e100f',
      count: 6,
      segments: 7,
    });
    // the gill cover: a thin curved plate over the side of the head
    const [gx, gy, gz] = K.gill;
    shape.tube(
      [
        ring(gx - 0.2, gy + 3.2, 0.3, 0.25, gz * s),
        ring(gx - 0.9, gy + 0.2, 0.3, 0.3, (gz + 0.15) * s),
        ring(gx - 0.2, gy - 2.6, 0.3, 0.25, gz * s),
      ],
      {
        skin: [J.spine[0], J.spine[0], 0],
        count: 8,
        segments: 6,
        up: [1, 0, 0],
        colour: mixc(P.gill, P.back, 0.35),
      },
    );
  }

  // ---- the fins: plates along the back and the belly (their height is a table), the paired fins, the tail
  const rays = (p, c, k = 0.35) =>
    lit(c, 1 - k * 0.5 + (0.5 + 0.5 * Math.sin(p[0] * 5.5 + p[1] * 1.4)) * k);
  const plate = (list, { y, side = 1 }) => {
    const n = list.high.length;
    const rings = list.high.map((h, i) => {
      const x = lerp(list.from, list.to, i / (n - 1));
      const base = y(x);
      return ring(x, base + side * (h / 2 - 0.5), h / 2, 0.09);
    });
    shape.tube(rings, {
      skin: (t, p) => along(p[0]),
      count: 16,
      segments: 6,
      colour: (t, p) =>
        rays(
          p,
          mixc(
            P.fin,
            P.finRay,
            smooth(clamp01(Math.abs(p[1] - (side > 0 ? top(p[0]) : bottom(p[0]))) / 5)) * 0.5,
          ),
        ),
      caps: [false, false],
    });
  };
  for (const d of K.dorsal) plate(d, { y: top });
  plate(K.anal, { y: bottom, side: -1 });
  if (K.adipose) {
    shape.ellipsoid([-14.4, top(-14.4) + 0.5, 0], [1.4, 0.7, 0.18], {
      skin: [J.spine[4], J.spine[4], 0],
      colour: P.finRay,
      count: 5,
      segments: 6,
    });
  }
  for (const s of SIDE) {
    // pelvic fins: under the belly, a little out to the side
    const { x, size } = K.pelvic;
    shape.tube(
      [
        ring(x, bottom(x) + 0.6, size * 0.2, 0.09, 0.8 * s),
        ring(x - size * 0.35, bottom(x) - size * 0.45, size * 0.28, 0.09, 1.7 * s),
        ring(x - size * 0.75, bottom(x) - size * 0.85, size * 0.12, 0.08, 2.3 * s),
      ],
      {
        skin: (t, p) => along(p[0]),
        up: [1, 0, 0],
        count: 8,
        segments: 6,
        colour: (t, p) => rays(p, P.fin),
        caps: [false, false],
      },
    );
    // pectoral fins: behind the gill, turning on a joint so that they can flare
    const pc = K.pectoral;
    shape.tube(
      [
        ring(pc.x, pc.y, pc.size * 0.17, 0.09, 2.3 * s),
        ring(pc.x - pc.size * 0.35, pc.y - 0.7, pc.size * 0.27, 0.09, (2.3 + pc.size * 0.45) * s),
        ring(pc.x - pc.size * 0.8, pc.y - 1.5, pc.size * 0.14, 0.08, (2.3 + pc.size * 0.8) * s),
      ],
      {
        skin: [J.pectoral[SIDE.indexOf(s)], J.pectoral[SIDE.indexOf(s)], 0],
        up: [1, 0, 0],
        count: 8,
        segments: 6,
        colour: (t, p) => rays(p, mixc(P.fin, P.belly, 0.08)),
        caps: [false, false],
      },
    );
  }
  // the tail: the root, then two lobes and the web between them
  const tx = K.spine[5] + 1.5;
  const { tip, reach, notch } = K.tail;
  const tailColour = (t, p) => rays(p, mixc(P.fin, P.finRay, 0.3 + 0.4 * t), 0.5);
  for (const s of [1, -1]) {
    shape.tube(
      [
        ring(tx, 0.3 + s * 0.4, 1.0, 0.1),
        ring(tx - reach * 0.55, 0.3 + s * tip * 0.5, 2.6, 0.1),
        ring(tx - reach, 0.3 + s * tip, 1.5, 0.08),
      ],
      {
        skin: [J.tail, J.tail, 0],
        count: 9,
        segments: 6,
        colour: tailColour,
        caps: [false, false],
      },
    );
  }
  shape.tube(
    [
      ring(tx, 0.3, 1.2, 0.1),
      ring(tx - reach * (1 - notch), 0.3, tip * 0.62, 0.1),
      ring(tx - reach * (1 - notch) - 0.6, 0.3, tip * 0.5, 0.08),
    ],
    { skin: [J.tail, J.tail, 0], count: 9, segments: 6, colour: tailColour, caps: [false, false] },
  );
  return { mesh: shape.build(), kind: K };
}

// ---- how a fish moves -------------------------------------------------------------------------------------------------------

/**
 * @param {ReturnType<typeof fishShape>} shape
 * @param {object} f  the frame:
 *   - `heading`, `pitch` (nose up), `roll` (turning about its own length: 0 shows its flank to the viewer, 1.57 its back), `lift`
 *     (cm of the middle of the fish above the water), `seconds`, `salt`;
 *   - the body: `curl` (-1 to 1: a bend of the whole body to one side, up to a half circle), `beat` (the phase of a tail beat,
 *     0 to 1) and `stroke` (how wide it is, 0 holds the body straight);
 *   - `gape` (0 to 1: the mouth open) and `flare` (0 to 1: the pectoral fins spread out).
 */
export function fishPose(shape, f) {
  const K = shape.kind;
  const xs = K.spine;
  const phase = (f.beat ?? 0) * Math.PI * 2;
  const stroke = f.stroke ?? 0;
  const curl = f.curl ?? 0;
  const root = chain(
    translate(0, f.lift ?? 0, 0),
    rotY(f.heading ?? 0),
    rotZ(f.pitch ?? 0),
    rotX(f.roll ?? 0),
  );
  const m = new Array(J.count);
  m[J.root] = root;
  // a bend about each joint: the curl is shared out along the body (more toward the tail), the beat runs along it as a wave
  const share = [0.1, 0.2, 0.3, 0.38, 0.4, 0.3];
  let parent = root;
  xs.forEach((x, k) => {
    const wave = Math.sin(phase - k * 0.85) * stroke * (0.05 + 0.12 * k);
    parent = mul(parent, about([x, 0, 0], rotY(curl * share[k] * 1.6 + wave)));
    m[J.spine[k]] = parent;
  });
  m[J.tail] = mul(
    parent,
    about([xs[5] - 1, 0, 0], rotY(Math.sin(phase - 5.2) * stroke * 0.5 + curl * 0.12)),
  );
  m[J.jaw] = mul(m[J.spine[0]], about(K.jaw.pivot, rotZ(-clamp01(f.gape ?? 0) * 0.62)));
  const flare = clamp01(f.flare ?? 0);
  SIDE.forEach((s, side) => {
    const flap = Math.sin(phase * 0.5 + side) * 0.06 * (1 + stroke);
    m[J.pectoral[side]] = mul(
      m[J.spine[1]],
      about([K.pectoral.x, K.pectoral.y, 2.3 * s], rotX(s * (0.12 + flare * 0.8 + flap))),
    );
  });
  return m;
}

/**
 * A fish leaps and falls back at the place it left from (a little to one side). `p` is 0 to 1 over the arc; `reach` and `high` are
 * how far it goes and how high the middle of its body climbs (cm). Returns where its middle is (`dx` forward, `lift`) and
 * the frame of `fishPose`.
 * The bass bursts out, curls, shakes its head with the mouth open and falls back on its side; the trout leaps higher and
 * straighter, bending in the air and whipping its tail, then enters head first.
 */
export function leapAt(p, kind = 'bass', reach = 40, high = 38) {
  const dive = 9; // the middle of the fish is this far under the water as it leaves and as it comes back
  const lift = -dive + (high + dive) * 4 * p * (1 - p);
  const slope = Math.atan2(4 * (high + dive) * (1 - 2 * p), reach);
  const bass = kind === 'bass';
  const middle = Math.sin(Math.PI * clamp01(p));
  const curlK = smooth(clamp01((p - 0.08) / 0.3)) * smooth(clamp01((0.96 - p) / 0.3));
  return {
    dx: (p - 0.5) * reach,
    lift,
    frame: {
      pitch: slope * 0.95,
      roll: (bass ? 0.6 : 0.45) * middle,
      curl: (bass ? 1 : 0.65) * curlK * (bass ? 1 : Math.cos(p * 9) * 0.5 + 0.5),
      beat: p * (bass ? 2.2 : 3.4),
      stroke: (bass ? 0.55 : 0.8) * middle,
      gape: bass ? smooth(clamp01((p - 0.25) / 0.12)) * smooth(clamp01((0.72 - p) / 0.12)) : 0,
      flare: 0.25 + 0.6 * middle,
    },
  };
}

/**
 * A fish comes up to take a fly: the snout, then the back and the dorsal fin break the surface, the mouth opens and shuts, and the
 * tail comes up as it turns down again, so that most of it is never out of the water. `p` is 0 to 1.
 */
export function riseAt(p) {
  const up = Math.sin(Math.PI * clamp01(p));
  const roll = Math.sin(Math.PI * clamp01(p));
  return {
    dx: p * 14,
    lift: -7.5 + 4.2 * up ** 0.7,
    frame: {
      pitch: 0.4 - 0.8 * smooth(clamp01((p - 0.15) / 0.75)),
      roll: 0.15 * roll,
      curl: 0.15 * Math.sin(p * 6),
      beat: p * 1.5,
      stroke: 0.25 * up,
      gape: smooth(clamp01((p - 0.12) / 0.1)) * smooth(clamp01((0.38 - p) / 0.1)),
      flare: 0.3,
    },
  };
}
