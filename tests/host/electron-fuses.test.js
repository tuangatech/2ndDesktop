import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.join(import.meta.dirname, '..', '..');
const config = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8');

// The packaged app is the only place the fuses exist (the unpackaged Electron of `npm start` and the tests has
// Electron's defaults), so the one thing a unit test can guard is that the build config keeps asking for them
// (DEC-46, v0.3 step V1). The proof on a built app is `npx @electron/fuses read --app <exe or .app>`.
describe('the Electron fuses in electron-builder.yml (DEC-46)', () => {
  const block = config.match(/^electronFuses:\n((?: {2}.*\n)+)/m);
  const fuses = Object.fromEntries(
    (block ? block[1] : '')
      .split('\n')
      .map((line) => line.match(/^ {2}(\w+): (true|false)\s*$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2] === 'true']),
  );

  it('has a block', () => {
    expect(block).not.toBeNull();
  });

  it('turns off run as node, the Node options variable and the Node inspect arguments', () => {
    expect(fuses.runAsNode).toBe(false);
    expect(fuses.enableNodeOptionsEnvironmentVariable).toBe(false);
    expect(fuses.enableNodeCliInspectArguments).toBe(false);
  });

  it('turns on the embedded asar integrity check and loading the app only from the asar', () => {
    expect(fuses.enableEmbeddedAsarIntegrityValidation).toBe(true);
    expect(fuses.onlyLoadAppFromAsar).toBe(true);
  });

  it('sets nothing else (a fuse not named here keeps Electron default)', () => {
    expect(Object.keys(fuses).sort()).toEqual(
      [
        'enableEmbeddedAsarIntegrityValidation',
        'enableNodeCliInspectArguments',
        'enableNodeOptionsEnvironmentVariable',
        'onlyLoadAppFromAsar',
        'runAsNode',
      ].sort(),
    );
  });

  it('does not disable the asar (the fuses are about the asar)', () => {
    expect(config).not.toMatch(/^asar:\s*false/m);
  });
});
