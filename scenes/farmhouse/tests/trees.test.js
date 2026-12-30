import { describe, expect, it } from 'vitest';
import { seasonAt } from './world-helpers.js';
import { floweringAt } from '../game/flowering.js';
import {
  FIELD_TOP,
  TREES,
  fencePicture,
  fieldPicture,
  grassColours,
  lawnGroundPicture,
  perchOn,
  stateOfTree,
  treeKey,
  treePicture,
} from '../art/trees.js';
import { SNOW } from '../art/palette.js';
import { DESIGN } from '../layout.js';

const ATLANTA = 33.7;
const day = (d) => seasonAt(d, ATLANTA);
const OCT = 293;
const JAN = 15;
const APR = 100;
const JUL = 196;

const cherry = TREES.find((t) => t.id === 'cherry');
const dogwood = TREES.find((t) => t.id === 'dogwood');
const birches = TREES.filter((t) => !t.blossom);
/** What a tree shows on day `d`, as the scene would ask. */
const on = (tree, d) =>
  stateOfTree(tree, {
    season: day(d),
    trees: { [tree.species]: tree.blossom && floweringAt(tree.species, d, ATLANTA) },
  });
const fills = (picture) => new Set(picture.ops.map((op) => op.fill));
/** Every point the paths of a picture go through or bend towards, as "x y". */
function points(picture) {
  const found = [];
  for (const { d } of picture.ops.filter((op) => op.t === 'path'))
    for (const [, command, rest] of d.matchAll(/([MLQCAZ])([^MLQCAZ]*)/g)) {
      const v = rest.trim().split(/\s+/).map(Number);
      // of an arc only the end is a place; the rest is its radius and flags
      const places = command === 'A' ? v.slice(-2) : command === 'Z' ? [] : v;
      for (let i = 0; i < places.length; i += 2) found.push([places[i], places[i + 1]]);
    }
  return found;
}
const drawn = (picture) => points(picture).length;

describe('the trees', () => {
  it('are six white birches, a cherry and a dogwood', () => {
    expect(birches).toHaveLength(6);
    expect(birches.every((t) => t.species.startsWith('birch'))).toBe(true);
    expect(TREES.filter((t) => t.blossom).map((t) => t.species)).toEqual(['cherry', 'dogwood']);
    expect(new Set(TREES.map((t) => t.id)).size).toBe(TREES.length);
  });

  it('are two kinds of birch, and no two birches are alike', () => {
    expect(new Set(birches.map((t) => t.species))).toEqual(new Set(['birchSilver', 'birchClump']));
    // neighbours are of different kinds
    birches.slice(1).forEach((t, i) => expect(t.species).not.toBe(birches[i].species));
    // two birches of one kind are grown from their own seeds, so their wood differs
    const [one, other] = birches.filter((t) => t.species === 'birchSilver');
    const wood = (t) =>
      treePicture(t, on(t, JAN))
        .ops.map((op) => op.d)
        .join('');
    expect(wood(one)).not.toBe(wood(other));
  });

  it('are the same for the same inputs', () => {
    for (const tree of TREES)
      expect(treePicture(tree, on(tree, OCT))).toEqual(treePicture(tree, on(tree, OCT)));
  });

  it('have their leaves in summer and only their wood in winter', () => {
    for (const tree of TREES) {
      const summer = drawn(treePicture(tree, on(tree, JUL)));
      expect(summer).toBeGreaterThan(1.5 * drawn(treePicture(tree, on(tree, JAN))));
    }
  });

  it('keep each leaf in its place while the colours turn', () => {
    for (const tree of TREES) {
      const at = (turn) => treePicture(tree, { ...on(tree, JUL), turn });
      const sorted = (picture) => points(picture).map(String).sort();
      // up to 0.25 nothing has fallen yet, so the drawing is the same leaves
      expect(sorted(at(0.25))).toEqual(sorted(at(0)));
      // a birch that lags is still green there; by full autumn every tree has turned
      expect(fills(at(1))).not.toEqual(fills(at(0)));
    }
  });

  it('turn, thin and drop their leaves without a step', () => {
    // leaves and bark marks: the paths made of curves
    const marks = (picture) =>
      picture.ops
        .filter((op) => op.fill && op.d?.includes('Q'))
        .reduce((sum, op) => sum + op.d.split('M ').length - 1, 0);
    const meanColour = (picture) => {
      const sum = [0, 0, 0];
      let count = 0;
      for (const op of picture.ops.filter((o) => o.d?.includes('Q') && /^#/.test(o.fill))) {
        const many = op.d.split('M ').length - 1;
        [1, 3, 5].forEach((i, k) => (sum[k] += parseInt(op.fill.slice(i, i + 2), 16) * many));
        count += many;
      }
      return sum.map((v) => v / count);
    };
    for (const tree of birches) {
      const at = (turn) => treePicture(tree, { ...on(tree, JUL), turn });
      const [a, b] = [meanColour(at(0)), meanColour(at(0.02))];
      expect(Math.hypot(...a.map((v, k) => v - b[k])), tree.id).toBeLessThan(6);
      // where the fallen leaves begin, and where a birch starts to thin
      for (const turn of [0.25, 0.5])
        expect(Math.abs(marks(at(turn + 0.01)) - marks(at(turn - 0.01))), tree.id).toBeLessThan(15);
    }
  });

  it('keep the dogwood’s berries where they are when snow comes', () => {
    const state = on(dogwood, 320);
    const at = (snow) =>
      treePicture(dogwood, state, snow).ops.find((op) => op.fill === dogwood.berry).d;
    expect(at(0.5)).toBe(at(0));
  });

  it('lose their leaves a few at a time', () => {
    for (const tree of TREES) {
      const at = (leaf) =>
        drawn(treePicture(tree, { ...on(tree, OCT), leaf, turn: 1, berries: 0 }));
      const amounts = [1, 0.6, 0.3, 0.1].map(at);
      expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
      expect(new Set(amounts).size).toBe(amounts.length);
    }
  });

  it('flower in April, not in July, and the dogwood has red berries in October', () => {
    const white = '#fbf8ef'; // a dogwood's bract
    const pink = cherry.blossom[1];
    expect(fills(treePicture(cherry, on(cherry, 95)))).toContain(pink);
    expect(fills(treePicture(cherry, on(cherry, JUL)))).not.toContain(pink);
    expect(fills(treePicture(dogwood, on(dogwood, 110)))).toContain(white);
    expect(fills(treePicture(dogwood, on(dogwood, JUL)))).not.toContain(white);
    expect(fills(treePicture(dogwood, on(dogwood, 300)))).toContain(dogwood.berry);
    expect(fills(treePicture(dogwood, on(dogwood, JUL)))).not.toContain(dogwood.berry);
  });

  it('are drawn whole, inside their own picture', () => {
    for (const tree of TREES)
      for (const d of [JAN, APR, JUL, OCT]) {
        const picture = treePicture(tree, on(tree, d), d === JAN ? 1 : 0);
        const outside = points(picture).filter(
          ([x, y]) =>
            !(x >= picture.x && x <= picture.x + picture.width) ||
            !(y >= picture.y && y <= picture.y + picture.height),
        );
        expect(outside, `${tree.id} on day ${d}`).toEqual([]);
      }
  });

  it('give the owl a limb to sit on', () => {
    for (const id of ['birch-5', 'birch-6']) {
      const tree = TREES.find((t) => t.id === id);
      const [x, y] = perchOn(tree);
      const near = points(treePicture(tree, on(tree, JAN))).map(([px, py]) =>
        Math.hypot(px - x, py - (y + 8)),
      );
      expect(Math.min(...near)).toBeLessThan(5);
    }
  });

  it('have a key that moves in steps of the look, not with every minute', () => {
    const state = (d) => floweringAt('cherry', d, ATLANTA);
    expect(treeKey(state(JUL), 0)).toBe(treeKey(state(JUL + 1), 0));
    expect(treeKey(state(100), 0)).not.toBe(treeKey(state(JUL), 0));
    expect(treeKey(state(JUL), 0)).not.toBe(treeKey(state(JUL), 1));
  });
});

describe('the grass, the field and the fence', () => {
  it('are green in summer and straw in winter, and whiter under snow', () => {
    expect(grassColours(day(JUL)).top).not.toBe(grassColours(day(JAN)).top);
    expect(grassColours(day(JUL), 1).top).not.toBe(grassColours(day(JUL), 0).top);
  });

  it('cover the width of the design, the field down to the bottom', () => {
    const field = fieldPicture(day(OCT));
    expect(field.y).toBe(FIELD_TOP);
    expect(field.y + field.height).toBe(DESIGN.height);
    expect(field.width).toBe(DESIGN.width);
    for (const pic of [lawnGroundPicture(day(OCT)), fencePicture(day(OCT)), field]) {
      expect(pic.width).toBe(DESIGN.width);
      expect(JSON.stringify(pic.ops)).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});

describe('the fence is old, not dirty', () => {
  // a board is the one path that runs from post to post with the paint's gradient, starting at a rail's height
  const boardsOf = (pic) =>
    pic.ops
      .filter((op) => op.t === 'path' && [613, 639].includes(op.fill?.y0))
      .map((op) => {
        const [x0, y0, , cy, x1, y1] = op.d.match(/-?[\d.]+/g).map(Number);
        return { rail: op.fill.y0, x0, x1, y0, y1, sag: cy - (y0 + y1) / 2 };
      });

  it('is the same picture for the same seed', () => {
    expect(fencePicture(day(OCT), 0, 10)).toEqual(fencePicture(day(OCT), 0, 10));
    expect(fencePicture(day(OCT), 0, 11).ops).not.toEqual(fencePicture(day(OCT), 0, 10).ops);
  });

  it('has boards that sag and sit unevenly, with none missing', () => {
    const boards = boardsOf(fencePicture(day(OCT)));
    const upper = boards.filter((b) => b.rail === 613);
    expect(upper.length).toBeGreaterThan(20);
    expect(boards).toHaveLength(2 * upper.length);
    for (const b of boards) expect(b.x1).toBeGreaterThan(b.x0); // none is drawn backwards
    for (const b of boards) expect(b.sag).toBeGreaterThan(0);
    expect(new Set(boards.map((b) => b.y0 - b.rail)).size).toBeGreaterThan(10);
    for (let i = 1; i < upper.length; i++) expect(upper[i].x0 - upper[i - 1].x1).toBeLessThan(2);
  });

  it('wears in long streaks, and the only dots are the nails', () => {
    const { ops } = fencePicture(day(OCT));
    const streaks = ops.filter((op) => /^M [^LM]+ Q [^LM]+ Q [^LM]+ Z$/.test(op.d ?? ''));
    expect(streaks.length).toBeGreaterThan(100);
    for (const dot of ops.filter((op) => op.t === 'ellipse')) expect(dot.rx).toBeLessThan(1);
  });

  it('carries snow on its boards and posts', () => {
    const snowOn = (pic) => pic.ops.filter((op) => op.stroke === SNOW || op.fill === SNOW).length;
    expect(snowOn(fencePicture(day(JAN), 0))).toBe(0);
    const boards = boardsOf(fencePicture(day(JAN), 1)).length;
    expect(snowOn(fencePicture(day(JAN), 1))).toBeGreaterThan(boards);
  });
});
