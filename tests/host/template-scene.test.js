import { describe, expect, it } from 'vitest';
import create from '../../templates/scene/index.js';

const host = {
  record: { load: async () => ({ status: 'missing' }), save() {} },
  settings: { options: {}, reducedMotion: false },
};

describe('the template scene', () => {
  // DEC-240: the host calls `resize` again with the same size when the taskbar or Dock changes.
  it('changes nothing when the same size comes again', async () => {
    const scene = await create(host);
    const box = scene.root.children[1];
    scene.resize(800, 600);
    expect([box.x, box.y]).toEqual([400, 300]);
    scene.pointer(100, 100);
    scene.update(0.05);
    scene.pointer(null); // the box is on its way back to the middle
    const where = [box.x, box.y];
    scene.resize(800, 600);
    expect([box.x, box.y]).toEqual(where);
    scene.resize(1000, 600);
    expect([box.x, box.y]).toEqual([500, 300]);
    scene.dispose();
  });
});
