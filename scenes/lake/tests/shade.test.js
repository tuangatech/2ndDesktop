// The light on the trees (game/shade.js, art/rim.js): the rim of a low sun and the shadows on the bank.
import { describe, expect, it } from 'vitest';
import { silhouetteOf, RIM_RESOLUTION } from '../art/rim.js';
import { crownPicture, treePictures } from '../art/trees.js';
import { lowness, rimSide, rimStrength, shadowAt } from '../game/shade.js';

describe('the rim of a low sun', () => {
  it('is none at noon and strong in the golden hour', () => {
    expect(rimStrength(0)).toBe(0);
    expect(rimStrength(1)).toBeGreaterThan(0.7);
    expect(rimStrength(1)).toBeLessThanOrEqual(1);
    expect(rimStrength(0.5)).toBeLessThan(rimStrength(1));
  });

  it('lies on the side of the tree that faces the sun', () => {
    expect(rimSide(1500, 1200)).toBe(1);
    expect(rimSide(300, 1200)).toBe(-1);
  });

  it('is a flat white copy of a picture, a coarse one, with the same shapes', () => {
    const [spruce] = treePictures('spruce-mid', 54);
    const flat = silhouetteOf(spruce);
    expect(flat.width).toBe(spruce.width);
    expect(flat.pixelWidth).toBeLessThanOrEqual(Math.ceil(spruce.pixelWidth * RIM_RESOLUTION) + 1);
    for (const op of flat.ops) expect(op.fill ?? op.stroke).toBe('#ffffff');
    expect(flat.ops.length).toBeGreaterThan(5);
  });

  it('leaves out the thin dark mass of a crown with few leaves', () => {
    const full = silhouetteOf(crownPicture('sugar', 13, 1));
    const thin = silhouetteOf(crownPicture('sugar', 13, 0.2));
    expect(thin.ops.length).toBeLessThan(full.ops.length);
    expect(thin.ops.length).toBe(crownPicture('sugar', 13, 0.2).ops.length - 1);
  });
});

describe('the shadows of the trees', () => {
  const tree = { width: 200, height: 260 };
  const at = (x, y, alpha = 1) => shadowAt({ x, y, alpha }, 960, tree);

  it('are short under a high sun and long in the golden hour', () => {
    expect(lowness(150)).toBe(0);
    expect(lowness(470)).toBe(1);
    expect(at(1500, 160).rx).toBeLessThan(at(1500, 440).rx);
    expect(at(1500, 440).rx).toBeGreaterThan(tree.width * 0.9);
    expect(at(1500, 440).alpha).toBeGreaterThan(at(1500, 160).alpha);
  });

  it('lie away from the sun, and straight down under a sun in the middle', () => {
    expect(at(1500, 440).shift).toBeLessThan(0); // the sun on the right: the shadow to the left
    expect(at(400, 440).shift).toBeGreaterThan(0);
    expect(at(960, 440).shift).toBe(0);
  });

  it('are none when the sun has gone, and are capped', () => {
    expect(at(1500, 440, 0).alpha).toBe(0);
    const tall = shadowAt({ x: 1900, y: 470, alpha: 1 }, 960, { width: 100, height: 900 });
    expect(tall.rx).toBeLessThanOrEqual(36 + 190 + 1); // a streak is 380 units at the longest
  });
});
