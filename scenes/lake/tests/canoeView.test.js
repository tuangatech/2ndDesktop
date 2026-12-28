// The cleanup of the canoe's view (`canoeView.js`). The canoe's pictures are made only when a canoe first comes, so the
// contract test meets them only while one is out: this pins it for every run.
import { Container } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { createCanoeView } from '../canoeView.js';

// The painter needs a browser's canvas; a texture of the same size is enough here.
vi.mock('../../../shared/picture/raster.js', async () => {
  const { Texture, TextureSource } = await import('pixi.js');
  return {
    rasterize: ({ pixelWidth: width, pixelHeight: height }) =>
      new Texture({ source: new TextureSource({ width, height }) }),
  };
});

const CANOE = { x: 500, y: 300, scale: 1, alpha: 1, facing: 1, roll: 0, ring: 0.5 };

describe('the canoe view', () => {
  it('frees its textures after the scene has destroyed its sprites', () => {
    const root = new Container();
    const view = createCanoeView({ renderer: null, layer: root });
    view.update({ canoe: CANOE, t: 0, tint: 0xffffff });
    const [reflection, , canoe] = root.children[0].children;
    const textures = [canoe.texture, ...reflection.children.map((strip) => strip.texture)];
    expect(textures.length).toBeGreaterThan(1);

    root.destroy({ children: true }); // as the scene does first (`index.js` dispose)

    expect(() => view.dispose()).not.toThrow();
    expect(textures.map((texture) => texture.destroyed)).toEqual(textures.map(() => true));
  });

  it('has nothing to free when no canoe has come', () => {
    const root = new Container();
    const view = createCanoeView({ renderer: null, layer: root });
    view.update({ canoe: null, t: 0, tint: 0xffffff });
    root.destroy({ children: true });
    expect(() => view.dispose()).not.toThrow();
  });
});
