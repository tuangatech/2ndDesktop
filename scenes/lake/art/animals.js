// The animals of the shore (DESIGN.md 4.3, step 4a): the heron, the deer, the duck and its duckling, each a small picture in the
// lake's flat style (a few shapes, two or three tones, no outline). Each is drawn once and used for any number of sprites;
// the scene tints them with the light of the moment. Every picture has its origin where the animal stands (the foot line, or
// the waterline for a duck), at the middle of its width, so a sprite with the anchor (0.5, 1) is put at a point of the ground.
// All face to the right; the scene flips them. Pure: no Pixi, no clock.
import { n } from '../../../shared/draw-ops.js';
import { makePicture } from '../../../shared/picture/paint.js';

/** A picture `width` wide and `height` tall standing on its origin: x from -width/2 to width/2, y from -height to 0. */
const standing = (width, height, resolution, ops) =>
  makePicture({ x: -width / 2, y: -height, width, height, resolution }, ops);

const fill = (d, colour, alpha = 1) => ({ t: 'path', d, fill: colour, alpha });
const line = (d, colour, width, alpha = 1) => ({
  t: 'path',
  d,
  stroke: colour,
  width,
  cap: 'round',
  alpha,
});
const oval = (x, y, rx, ry, colour, alpha = 1) => ({
  t: 'ellipse',
  x: n(x),
  y: n(y),
  rx: n(rx),
  ry: n(ry),
  fill: colour,
  alpha,
});

// ---- The heron --------------------------------------------------------------------------------------------------------------

const HERON = Object.freeze({
  back: '#74848e',
  body: '#95a5ae',
  belly: '#d3dadc',
  wing: '#56656f',
  neck: '#b4bfc4',
  beak: '#d8b25a',
  cap: '#2c383f',
  leg: '#6a6150',
});

/**
 * A grey heron, 62 units tall, with its feet on the origin. `stand`: neck folded in an S, head up; `dip`: the neck out and
 * down for a fish; `fly0`, `fly1`, `fly2`: in the air, wings raised, level and lowered, the legs trailing (the body is then
 * about 40 units over the origin).
 * @param {'stand'|'dip'|'fly0'|'fly1'|'fly2'} pose
 */
export function heronPicture(pose) {
  const ops = [];
  if (pose === 'stand' || pose === 'dip') {
    ops.push(
      line('M -3 -1 L -3 -27', HERON.leg, 1.2),
      line('M 3 -1 L 3.5 -27', HERON.leg, 1.2),
      line('M -6 0 L -1 0 M 1 0 L 6.5 0', HERON.leg, 1.1),
      // the body, long and leaning forward, a grey back with the wing laid over it and a pale breast
      fill(
        'M -15 -37 Q -12 -45 0 -45 Q 11 -45 13 -37 Q 12 -28 0 -27 Q -10 -27 -15 -37 Z',
        HERON.body,
      ),
      fill('M -17 -36 Q -9 -43 2 -41 Q 8 -36 -2 -31 Q -10 -30 -17 -36 Z', HERON.back),
      fill('M -14 -39 L -22 -33 L -12 -34 Z', HERON.wing),
      oval(5, -33, 7, 4.2, HERON.belly, 0.85),
    );
    if (pose === 'stand') {
      ops.push(
        // the neck in an S: from the breast up and back, then forward to the head
        line('M 8 -39 Q 14 -46 9 -52 Q 6 -58 13 -61', HERON.neck, 3),
        oval(15, -62, 3.6, 2.5, '#e8edee'),
        fill('M 12 -63.5 L 5 -66 L 13 -61.4 Z', HERON.cap),
        fill('M 17.5 -62.5 L 30 -60.4 L 17.5 -60.2 Z', HERON.beak),
        oval(15.8, -62.6, 0.6, 0.6, '#1d2428'),
      );
    } else {
      ops.push(
        // the strike: the neck stretched forward and down, the beak at the water
        line('M 9 -38 Q 22 -41 29 -28 Q 33 -20 34 -13', HERON.neck, 3),
        oval(34, -12, 3.4, 2.4, '#e8edee'),
        fill('M 35.5 -11 L 41.5 -2.6 L 33.5 -9 Z', HERON.beak),
        fill('M 31 -13.5 L 26 -17 L 33 -11.5 Z', HERON.cap),
      );
    }
  } else {
    // in the air: the neck folded back on the shoulders, the legs trailing, the wings broad and curved
    const y = -40;
    ops.push(
      line(`M -10 ${y + 1} L -34 ${y + 4}`, HERON.leg, 1.1),
      fill(
        `M -11 ${y} Q -4 ${y - 7} 8 ${y - 4} Q 13 ${y} 8 ${y + 4} Q -2 ${y + 6} -11 ${y} Z`,
        HERON.body,
      ),
      oval(5, y + 1.5, 6, 3, HERON.belly, 0.8),
      line(`M 8 ${y - 3} Q 11 ${y - 8} 14 ${y - 6}`, HERON.neck, 3),
      oval(15.5, y - 6.3, 3, 2.2, '#e8edee'),
      fill(`M 17.8 ${y - 6.8} L 29 ${y - 5} L 17.8 ${y - 4.6} Z`, HERON.beak),
    );
    const wings = {
      fly0: [
        `M -3 ${y - 3} Q -9 ${y - 22} -34 ${y - 33} Q -22 ${y - 18} -17 ${y - 2} Z`,
        `M 2 ${y - 3} Q 4 ${y - 22} 24 ${y - 32} Q 14 ${y - 16} 13 ${y - 2} Z`,
      ],
      fly1: [
        `M -3 ${y - 3} Q -22 ${y - 12} -44 ${y - 8} Q -26 ${y - 2} -15 ${y + 1} Z`,
        `M 2 ${y - 3} Q 20 ${y - 12} 36 ${y - 8} Q 22 ${y - 2} 12 ${y + 1} Z`,
      ],
      fly2: [
        `M -3 ${y} Q -16 ${y + 14} -36 ${y + 24} Q -24 ${y + 8} -15 ${y + 1} Z`,
        `M 2 ${y} Q 8 ${y + 14} 26 ${y + 22} Q 17 ${y + 8} 12 ${y + 1} Z`,
      ],
    }[pose];
    ops.push(fill(wings[0], HERON.wing), fill(wings[1], HERON.back));
  }
  return standing(100, 80, 2, ops);
}

// ---- The deer ---------------------------------------------------------------------------------------------------------------

const DEER = Object.freeze({
  body: '#a07b52',
  back: '#8a6742',
  belly: '#dcc7a3',
  leg: '#6f5238',
  rump: '#efe3cc',
  dark: '#3b2c1e',
});

/**
 * A deer, 52 units tall at the head, its hoofs on the origin. `stand`: head up; `drink`: head down at the water; `walk0` and
 * `walk1`: two steps of a walk, the head a little forward.
 * @param {'stand'|'drink'|'walk0'|'walk1'} pose
 */
export function deerPicture(pose) {
  // the legs: four thin ones, the far pair a little paler; a walk swings the front and back apart
  const swing = pose === 'walk0' ? 4.5 : pose === 'walk1' ? -4.5 : 0;
  const legs = [
    [-13, -swing, DEER.leg, 0.7],
    [12, swing, DEER.leg, 0.7],
    [-9, swing, DEER.leg, 1],
    [9, -swing, DEER.leg, 1],
  ];
  const ops = legs.map(([x, s, c, a]) =>
    line(`M ${x} -24 Q ${x + s * 0.3} -12 ${x + s} -1`, c, 2.7, a),
  );
  ops.push(
    // the body, the pale belly and the rump patch with a short tail
    fill(
      'M -19 -30 Q -19 -36.5 -8 -37 Q 10 -37.5 17 -33.5 Q 20 -28.5 15 -24.5 Q 0 -22.5 -13 -24 Q -20 -25 -19 -30 Z',
      DEER.body,
    ),
    fill('M -17 -31 Q -8 -37.5 8 -37.2 Q 14 -36.8 17 -33.8 Q 0 -33 -17 -31 Z', DEER.back),
    fill('M -12 -24.4 Q 2 -22.6 14 -25 Q 2 -26 -12 -24.4 Z', DEER.belly, 0.9),
    oval(-18.2, -30, 3, 4.2, DEER.rump),
    fill('M -20.5 -33.5 L -24.5 -31 L -20.5 -29 Z', DEER.rump),
  );
  if (pose === 'drink') {
    ops.push(
      line('M 14 -32 Q 24 -27 28 -12', DEER.body, 3.8),
      oval(29.5, -9.5, 4.4, 2.5, DEER.back),
      fill('M 32.5 -9.6 L 37 -6.2 L 31.5 -7.4 Z', DEER.dark),
      fill('M 27 -13 L 23.5 -17 L 29.5 -14 Z', DEER.back),
    );
  } else {
    const lean = pose === 'stand' ? 0 : 2; // a walking deer holds its head a little lower and forward
    const hy = lean * 0.4;
    ops.push(
      line(`M 14 -33 Q ${18 + lean} -40 ${22 + lean} -47 `, DEER.body, 3.8),
      oval(25 + lean, -49 + hy, 4.6, 2.7, DEER.back),
      fill(
        `M ${28.5 + lean} ${-49.4 + hy} L ${33.4 + lean} ${-47.4 + hy} L ${28 + lean} ${-46.8 + hy} Z`,
        DEER.dark,
      ),
      fill(
        `M ${21.5 + lean} ${-51 + hy} L ${19 + lean} ${-57 + hy} L ${24 + lean} ${-52 + hy} Z`,
        DEER.back,
      ),
      fill(
        `M ${24 + lean} ${-51.6 + hy} L ${24 + lean} ${-57.4 + hy} L ${27 + lean} ${-52 + hy} Z`,
        DEER.leg,
      ),
      oval(26.8 + lean, -49.8 + hy, 0.6, 0.6, '#14100c'),
    );
  }
  return standing(80, 66, 2, ops);
}

// ---- The ducks --------------------------------------------------------------------------------------------------------------

/**
 * A mallard on the water, seen from the side, its waterline on the origin. `drake`: green head, white collar, grey flank;
 * `hen`: all brown; `duckling`: small and yellowish.
 * @param {'drake'|'hen'|'duckling'} kind
 */
export function duckPicture(kind) {
  if (kind === 'duckling') {
    return standing(16, 12, 4, [
      oval(0, -2.8, 5.2, 3.2, '#d6b455'),
      oval(-1.5, -3.4, 3, 1.7, '#b99236', 0.7),
      oval(4.6, -5.8, 2.4, 2.3, '#cda543'),
      fill('M 6.6 -5.9 L 9 -5.3 L 6.6 -4.6 Z', '#c27a2a'),
      oval(5.4, -6.2, 0.45, 0.45, '#2a1c10'),
    ]);
  }
  const drake = kind === 'drake';
  const body = drake ? '#a7a090' : '#8f7150';
  return standing(36, 22, 3, [
    // the body low in the water, the tail lifted
    fill(
      'M -13 -7 Q -17 -11 -13.5 -13 Q -9 -8 -5 -8 Q 8 -9 12 -6 Q 12 -1 5 -0.2 Q -8 0.6 -13 -7 Z',
      body,
    ),
    fill(
      'M -11 -5 Q 0 -8 10 -5 Q 4 -2 -6 -2.5 Q -10 -3 -11 -5 Z',
      drake ? '#d6d2c6' : '#a98b66',
      0.9,
    ),
    fill('M 6 -8 Q 12 -9 12.5 -5.4 Q 9 -4.6 6 -5.5 Z', drake ? '#7b573b' : '#7a5e40'),
    // the head and neck, the bill
    oval(11, -12.4, 3.6, 3.4, drake ? '#2d6b56' : '#85694a'),
    fill('M 8.4 -11 Q 8 -8 10 -7 L 13.5 -9 Z', drake ? '#2d6b56' : '#85694a'),
    ...(drake ? [oval(9.4, -8.6, 2.4, 0.7, '#f1efe6')] : []),
    fill('M 14 -12.8 L 19.5 -11.6 Q 19.5 -10.3 14.3 -10.6 Z', drake ? '#d9c34a' : '#b5803c'),
    oval(11.8, -13.2, 0.5, 0.5, '#15110d'),
  ]);
}
