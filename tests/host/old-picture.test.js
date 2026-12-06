import { describe, expect, it, vi } from 'vitest';
import { pictureStyle, takePicture } from '../../app/main/old-picture.js';

// The old picture that stays while a scene loads again (M-29 part 3). The window is a fake: no test needs a screen.
const image = ({ empty = false, jpeg = Buffer.from('jpegbytes') } = {}) => ({
  isEmpty: () => empty,
  toJPEG: vi.fn(() => jpeg),
});
const windowOf = (capturePage) => ({ webContents: { capturePage } });

describe('taking the picture', () => {
  it('gives a JPEG data URL of what the page shows', async () => {
    const picture = await takePicture(windowOf(async () => image()));
    expect(picture).toBe(`data:image/jpeg;base64,${Buffer.from('jpegbytes').toString('base64')}`);
  });

  it('gives null, and never throws, when there is nothing to show', async () => {
    expect(await takePicture(windowOf(async () => image({ empty: true })))).toBeNull();
    expect(await takePicture(windowOf(async () => null))).toBeNull();
    expect(await takePicture(windowOf(async () => image({ jpeg: Buffer.alloc(0) })))).toBeNull();
    expect(
      await takePicture(
        windowOf(async () => {
          throw new Error('the page is gone');
        }),
      ),
    ).toBeNull();
  });

  it('does not wait for a page that gives no picture (hidden, covered or paused)', async () => {
    const never = () => new Promise(() => {});
    const started = Date.now();
    expect(await takePicture(windowOf(never), { timeoutMs: 30 })).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe('the style that holds it', () => {
  const picture = `data:image/jpeg;base64,${Buffer.from('x'.repeat(40)).toString('base64')}`;

  it('puts the picture behind html and body, over the page blue, and keeps its size', () => {
    const css = pictureStyle(picture);
    expect(css).toContain('html, body {');
    expect(css).toContain(`url("${picture}")`);
    expect(css).toContain('cover');
    expect(css).toContain('!important');
  });

  it('refuses anything that is not a JPEG data URL made here, so no style can be injected through it', () => {
    for (const odd of [
      null,
      undefined,
      42,
      '',
      'https://example.com/a.jpg',
      'data:image/png;base64,AAAA',
      'data:image/jpeg;base64,AAAA"); } body { display: none',
      'data:image/jpeg;base64,AA AA',
    ]) {
      expect(pictureStyle(odd)).toBeNull();
    }
  });
});
