import { describe, expect, it } from 'vitest';
import {
  PointerTracker,
  callFish,
  createGathering,
  meetingSpot,
  personalityOf,
  stepGathering,
} from '../view/pointer.js';
import { visual } from '../view/visualConfig.js';

const cfg = visual.pointer;
const unit = 1;
const DT = 0.1;

const fishAt = (x, personality = 'curious') => ({
  pos: { x, y: 100 },
  personality,
  guest: null,
});

/** A tank of fish, a pointer and a clock. `run` lets time pass. */
function world(fishes = [fishAt(300), fishAt(120), fishAt(500)]) {
  const gathering = createGathering();
  const pointer = new PointerTracker();
  let now = 10;
  return {
    fishes,
    gathering,
    pointer,
    move: (x, y = 100) => pointer.move(x, y, now, cfg.jitter),
    call: (x, y = 100) => callFish(gathering, x, y, now, fishes, pointer, unit, cfg),
    run(seconds) {
      for (let t = 0; t < seconds - 1e-9; t += DT) {
        now += DT;
        stepGathering(gathering, DT, fishes, pointer, now, unit, cfg);
      }
    },
    guests: () => fishes.filter((f) => f.guest),
  };
}

describe('personalityOf', () => {
  it('is fixed by the seed and about 6 in 10 fish are curious', () => {
    expect(personalityOf(123)).toBe(personalityOf(123));
    let curious = 0;
    for (let seed = 1; seed <= 1000; seed++) if (personalityOf(seed) === 'curious') curious++;
    expect(curious).toBeGreaterThan(540);
    expect(curious).toBeLessThan(660);
  });
});

describe('a resting pointer', () => {
  it('draws in the nearest fish after a second, then one more at a time', () => {
    const w = world();
    w.move(100);
    w.run(cfg.restSeconds - 0.2);
    expect(w.guests()).toEqual([]);
    w.run(0.4);
    expect(w.guests()).toEqual([w.fishes[1]]);
    w.run(cfg.everySeconds + 0.2);
    expect(w.guests()).toEqual([w.fishes[0], w.fishes[1]]);
    w.run(cfg.everySeconds + 0.2);
    expect(w.guests()).toHaveLength(3);
  });

  it('brings the shy fish last and keeps them farther out', () => {
    const w = world([fishAt(105, 'shy'), fishAt(400)]);
    w.move(100);
    w.run(cfg.restSeconds + 0.1);
    expect(w.guests()).toEqual([w.fishes[1]]);
    w.run(cfg.everySeconds + 0.2);
    expect(w.fishes[0].guest.ring).toBeGreaterThan(w.fishes[1].guest.ring);
  });

  it('is not moved by a small tremble of the hand', () => {
    const w = world();
    w.move(100);
    for (let i = 0; i < 12; i++) {
      w.move(100 + (i % 2) * cfg.jitter);
      w.run(0.2);
    }
    expect(w.guests().length).toBeGreaterThan(0);
  });

  it('takes its guests along while it moves slowly, without drawing in new ones', () => {
    const w = world();
    w.move(100);
    w.run(cfg.restSeconds + 0.1);
    for (let x = 102; x <= 200; x += 2) {
      w.move(x * 1.0 + cfg.jitter);
      w.run(0.2);
    }
    expect(w.guests()).toEqual([w.fishes[1]]);
    expect(w.gathering.x).toBeGreaterThan(190);
  });

  it('loses them when it runs ahead of them, and they do not flee', () => {
    const w = world();
    w.move(100);
    w.run(cfg.restSeconds + 0.1);
    w.move(100 + cfg.loseDistance * 2);
    w.run(DT);
    expect(w.guests()).toEqual([]);
  });

  it('lets them go after a long rest, until it moves again', () => {
    const w = world();
    w.move(100);
    w.run(cfg.staySeconds - 0.5);
    expect(w.guests()).toHaveLength(3);
    w.run(1);
    expect(w.guests()).toEqual([]);
    w.run(cfg.staySeconds);
    expect(w.guests()).toEqual([]);
    w.move(140);
    w.run(cfg.restSeconds + 0.1);
    expect(w.guests()).toHaveLength(1);
  });

  it('draws nobody while it keeps moving', () => {
    const w = world();
    for (let i = 0; i < 20; i++) {
      w.move(100 + i * 10);
      w.run(cfg.restSeconds / 2);
    }
    expect(w.guests()).toEqual([]);
  });

  it('does not begin for a pointer that has already rested too long (after a call or a resize)', () => {
    const w = world();
    w.pointer.move(100, 100, 10, cfg.jitter);
    stepGathering(w.gathering, DT, w.fishes, w.pointer, 10 + cfg.staySeconds, unit, cfg);
    expect(w.guests()).toEqual([]);
  });

  it('ends when the pointer leaves', () => {
    const w = world();
    w.move(100);
    w.run(cfg.restSeconds + 0.1);
    w.pointer.leave();
    w.run(DT);
    expect(w.guests()).toEqual([]);
  });
});

describe('a call (a click on the water)', () => {
  it('brings every fish at once, each to its own place', () => {
    const w = world();
    w.call(200);
    w.run(DT);
    expect(w.guests()).toHaveLength(3);
    const places = new Set(w.guests().map((f) => `${f.guest.x},${f.guest.y}`));
    expect(places.size).toBe(3);
  });

  it('keeps them until all have been there together a while, then lets them go at once', () => {
    const w = world([fishAt(210), fishAt(900)]);
    w.call(200);
    w.run(cfg.callStaySeconds * 2);
    expect(w.guests()).toHaveLength(2);
    w.fishes[1].pos.x = 200;
    w.run(cfg.callStaySeconds - 1);
    expect(w.guests()).toHaveLength(2);
    w.run(cfg.callStaySeconds + 0.2);
    expect(w.guests()).toEqual([]);
    expect(w.gathering.kind).toBe('none');
  });

  it('is over in the end, for a fish that never gets there', () => {
    const w = world([fishAt(9000)]);
    w.call(200);
    w.run(cfg.callMostSeconds + 0.2);
    expect(w.guests()).toEqual([]);
  });

  it('is not broken off by the pointer, and uses up the rest where it was made', () => {
    const w = world([fishAt(210)]);
    w.move(200);
    w.call(200);
    w.move(600);
    w.run(1);
    expect(w.gathering.kind).toBe('call');
    expect(w.gathering.x).toBe(200);
    // Clicked with a pointer that then stays put: the fish are not drawn back to it after the call.
    const still = world([fishAt(210)]);
    still.move(200);
    still.call(200);
    still.run(cfg.callStaySeconds + 3);
    expect(still.guests()).toEqual([]);
  });
});

describe('meetingSpot', () => {
  const swim = { x: 10, y: 20, width: 800, height: 400 };

  it('keeps a spot in a corner or below the water inside it, and leaves the others alone', () => {
    expect(meetingSpot(300, 200, swim, 40)).toEqual({ x: 300, y: 200 });
    expect(meetingSpot(0, 0, swim, 40)).toEqual({ x: 50, y: 60 });
    expect(meetingSpot(900, 999, swim, 40)).toEqual({ x: 770, y: 380 });
    expect(meetingSpot(0, 0, { x: 0, y: 0, width: 50, height: 60 }, 40)).toEqual({ x: 25, y: 30 });
  });
});
