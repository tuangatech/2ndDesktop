import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { UNUSED, patchFeed, unusedFiles } from '../../scripts/slim-package.mjs';

describe('the files the installers leave out (DEC-189)', () => {
  it('are only the software Vulkan driver, and on Windows the shader compiler of WebGPU and the Vulkan loader', () => {
    expect(UNUSED.darwin.map((f) => f.split('/').pop())).toEqual([
      'libvk_swiftshader.dylib',
      'vk_swiftshader_icd.json',
    ]);
    expect(UNUSED.win32).toEqual([
      'dxcompiler.dll',
      'dxil.dll',
      'vk_swiftshader.dll',
      'vk_swiftshader_icd.json',
      'vulkan-1.dll',
    ]);
  });

  it('never name what the scene needs to draw, the sound, the licences or the app itself', () => {
    const needed =
      /ffmpeg|libEGL|libGLESv2|d3dcompiler|LICENSE|icudtl|resources\.pak|snapshot|\.asar|koffi|electron\.exe|Electron Framework$/i;
    for (const name of [...UNUSED.darwin, ...UNUSED.win32]) expect(name).not.toMatch(needed);
  });

  it('are searched inside the app of the Mac and the folder of the exe on Windows', () => {
    const mac = unusedFiles('darwin', '/out', '2ndDesktop');
    expect(
      mac.every((f) =>
        f.startsWith(path.join('/out', '2ndDesktop.app', 'Contents', 'Frameworks') + path.sep),
      ),
    ).toBe(true);
    expect(unusedFiles('win32', '/out', '2ndDesktop')).toContain(
      path.join('/out', 'dxcompiler.dll'),
    );
    expect(unusedFiles('linux', '/out', '2ndDesktop')).toEqual([]);
  });
});

describe('the update feed after the disk image is packed again', () => {
  const feed = [
    'version: 0.4.0',
    'files:',
    '  - url: a.zip',
    '    sha512: AAA',
    '    size: 1',
    '  - url: a.dmg',
    '    sha512: BBB',
    '    size: 2',
    'path: a.zip',
    'sha512: AAA',
    "releaseDate: '2026'",
  ].join('\n');

  it('names the new hash and size of the image, and nothing else changes', () => {
    const out = patchFeed(feed, 'a.dmg', 'NEW', 99);
    expect(out).toBe(feed.replace('sha512: BBB', 'sha512: NEW').replace('size: 2', 'size: 99'));
  });

  it('leaves a feed with no such file as it was', () => {
    expect(patchFeed(feed, 'b.dmg', 'NEW', 99)).toBe(feed);
  });
});
