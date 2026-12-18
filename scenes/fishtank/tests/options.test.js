import { afterEach, describe, expect, it, vi } from 'vitest';
import { BubbleEmitter } from '../view/BubbleEmitter.js';
import { bubbleLevel } from '../view/options.js';
import { visual } from '../view/visualConfig.js';
import manifest from '../scene.json';

// The "Bubbles" option of the tank (scene.json `options`): the mapping from the value to the number the view uses, and
// what an emitter makes at each level. The tank at its default must make exactly what it made before the option.

describe('the manifest', () => {
  it('declares Bubbles with Normal as the default, the way the tank was before', () => {
    const option = manifest.options.find((o) => o.id === 'bubbles');
    expect(option).toMatchObject({ type: 'choice', default: 'normal' });
    expect(option.values.map((v) => v.value)).toEqual(['normal', 'fewer', 'off']);
  });

  it('declares "Fish follow the pointer" as a toggle that is on by default, and nothing else', () => {
    expect(manifest.options.map((o) => o.id)).toEqual(['bubbles', 'followPointer']);
    expect(manifest.options[1]).toMatchObject({ type: 'toggle', default: true });
  });

  it('has a level for every value it offers', () => {
    for (const { value } of manifest.options[0].values) {
      expect(bubbleLevel(value)).toBeTypeOf('number');
    }
  });
});

describe('bubbleLevel', () => {
  it('is 1 for Normal, a third for Fewer and 0 for Off', () => {
    expect(bubbleLevel('normal')).toBe(1);
    expect(bubbleLevel('fewer')).toBeCloseTo(1 / 3);
    expect(bubbleLevel('off')).toBe(0);
  });

  it('ignores a value it does not know', () => {
    for (const value of ['loud', '', 'toString', '__proto__', 1, true, null, undefined, {}]) {
      expect(bubbleLevel(value)).toBeUndefined();
    }
  });
});

describe('a bubble emitter at each level', () => {
  afterEach(() => vi.restoreAllMocks());

  // Runs one emitter for a long time against a stand-in for the bubble system and counts what it releases.
  function run(level, seconds, random) {
    const made = [];
    const system = { unit: 1, level, emit: (x, y, d) => made.push([x, y, d]) };
    // The random numbers are fixed before the emitter exists: its first pause is drawn in the constructor.
    if (random) vi.spyOn(Math, 'random').mockImplementation(random);
    const emitter = new BubbleEmitter(system, 10, 20);
    for (let t = 0; t < seconds; t += 1 / 30) emitter.update(1 / 30);
    return made.length;
  }

  it('makes chains of the old length at Normal', () => {
    // Always the largest random number: chains of chainMax bubbles, pauses of pauseMax seconds.
    const { chainMax, pauseMax, firstPauseMax, spacing } = visual.bubbles;
    const chain = chainMax * spacing + 1; // the time a whole chain takes, and a second over
    const first = run(1, firstPauseMax + chain, () => 0.9999);
    expect(first).toBe(chainMax);
    expect(run(1, firstPauseMax + chain + pauseMax + chain, () => 0.9999)).toBe(chainMax * 2);
  });

  it('makes a third of the chain at Fewer, never fewer than one bubble', () => {
    const { chainMax, chainMin, firstPauseMax } = visual.bubbles;
    expect(run(1 / 3, firstPauseMax + 1, () => 0.9999)).toBe(Math.floor(chainMax / 3));
    // The shortest chain starts after 0.5 seconds and the next pause is 4: two seconds hold exactly the first chain.
    expect(run(1 / 3, 2, () => 0)).toBe(Math.max(1, Math.floor(chainMin / 3)));
  });

  it('makes nothing at Off, however long it runs', () => {
    expect(run(0, 600)).toBe(0);
  });

  it('does no work at Off: its timer does not move', () => {
    const system = { unit: 1, level: 0, emit: () => {} };
    const emitter = new BubbleEmitter(system, 0, 0);
    const timer = emitter.timer;
    for (let i = 0; i < 100; i++) emitter.update(0.5);
    expect(emitter.timer).toBe(timer);
    expect(emitter.state).toBe('pause');
  });

  it('starts again after Off when the level comes back', () => {
    const system = { unit: 1, level: 0, emit: vi.fn() };
    const emitter = new BubbleEmitter(system, 0, 0);
    for (let t = 0; t < 30; t += 1 / 30) emitter.update(1 / 30);
    expect(system.emit).not.toHaveBeenCalled();
    system.level = 1;
    for (let t = 0; t < 30; t += 1 / 30) emitter.update(1 / 30);
    expect(system.emit).toHaveBeenCalled();
  });
});

describe('the depth of a chain of bubbles (DEC-149)', () => {
  const chain = (z) => {
    const calls = [];
    const system = { level: 1, unit: 1, emit: (...args) => calls.push(args) };
    const emitter = new BubbleEmitter(system, 10, 20, z);
    for (let i = 0; i < 400 && calls.length < 30; i++) emitter.update(0.1);
    return calls;
  };

  it('gives every bubble a depth near the one of the vent, and never more than the flat one takes', () => {
    const calls = chain(0.3);
    expect(calls.length).toBeGreaterThan(5);
    for (const [x, y, size, z] of calls) {
      expect([x, y]).toEqual([10, 20]);
      expect(size).toBeGreaterThan(0);
      expect(Math.abs(z - 0.3)).toBeLessThanOrEqual(0.06);
    }
    // Not all at the same depth: a chain drifts.
    expect(new Set(calls.map((c) => c[3])).size).toBeGreaterThan(3);
  });

  it('gives the flat system what it always got: three arguments', () => {
    for (const call of chain(undefined)) expect(call).toHaveLength(3);
  });
});
