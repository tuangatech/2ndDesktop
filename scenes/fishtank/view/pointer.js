// The fish come to the player (DEC-227), in two ways. A click on the water (a double click on the desktop) calls all of
// them to the spot. A pointer at rest draws them in one by one; they trail it while it moves slowly, lose interest when
// it runs ahead of them, and wander off when it has rested long. Nothing ever makes a fish flee. The decisions are pure
// functions so they can be unit-tested; Fish.js only swims to the place it is given. They change no game number.
//
// Times are in seconds of scene time, distances in pixels of the tank; `unit` is height / 320 (layout.js).
import { makeRng } from '../../../shared/rng.js';
import { clampToArea } from './steering.js';

/** Like Math.hypot for two numbers, without its allocation (this runs in every frame). */
const hypot = (x, y) => Math.sqrt(x * x + y * y);

/** The turn between one fish's place round the spot and the next one's (the golden angle), so they never line up. */
const SPREAD = 2.4;

/** About 6 in 10 fish are curious, the rest shy. Derived from the seed, so nothing is saved. */
export function personalityOf(seed, curiousShare = 0.6) {
  return makeRng((seed ^ 0x9e3779b1) >>> 0).next() < curiousShare ? 'curious' : 'shy';
}

/** Where the pointer is and since when it has been there. */
export class PointerTracker {
  constructor() {
    this.present = false;
    this.x = 0;
    this.y = 0;
    this.movedAt = -Infinity;
  }

  /** The pointer is at (x, y) at scene time `now`. A move of `jitter` or less is a hand at rest. */
  move(x, y, now, jitter = 0) {
    if (this.present && hypot(x - this.x, y - this.y) <= jitter) return;
    this.present = true;
    this.x = x;
    this.y = y;
    this.movedAt = now;
  }

  /** The pointer left the tank, the window lost focus or the tank paused. */
  leave() {
    this.present = false;
  }
}

/**
 * The fish that are with the player, and where. `kind` says what brought them: a click (`call`) or a resting pointer
 * (`rest`). A fish that is one of them has a `guest`: its place, which it swims to.
 */
export function createGathering() {
  return {
    /** @type {'none'|'call'|'rest'} */
    kind: 'none',
    x: 0,
    y: 0,
    since: 0,
    joinedAt: 0,
    joined: 0,
    /** How long all the called fish have been there together. */
    together: 0,
    /** The `movedAt` of a rest that is used up: the pointer has to move before it draws them again. */
    spent: null,
  };
}

/** Everyone goes back to wandering. */
export function endGathering(gathering, fishes) {
  gathering.kind = 'none';
  for (const fish of fishes) fish.guest = null;
}

function join(gathering, fish, cfg, unit) {
  const ring = (fish.personality === 'shy' ? cfg.shyRing : cfg.ring) * unit;
  fish.guest = { x: gathering.x, y: gathering.y, turn: gathering.joined * SPREAD, ring };
  gathering.joined += 1;
}

function begin(gathering, kind, x, y, now, fishes) {
  endGathering(gathering, fishes);
  gathering.kind = kind;
  gathering.x = x;
  gathering.y = y;
  gathering.since = now;
  gathering.joinedAt = now;
  gathering.joined = 0;
  gathering.together = 0;
}

/**
 * Where the called fish meet: the clicked spot, or the nearest one `inset` inside the water they swim in. Lower, or in
 * a corner, they are never all there at once, and the call runs to its longest.
 */
export function meetingSpot(x, y, swim, inset) {
  const dx = Math.min(inset, swim.width / 2);
  const dy = Math.min(inset, swim.height / 2);
  const inner = {
    x: swim.x + dx,
    y: swim.y + dy,
    width: swim.width - dx * 2,
    height: swim.height - dy * 2,
  };
  return clampToArea({ x, y }, inner);
}

/** A click or a double click at (x, y): every fish comes. It also uses up a pointer that rests there. */
export function callFish(gathering, x, y, now, fishes, pointer, unit, cfg) {
  begin(gathering, 'call', x, y, now, fishes);
  for (const fish of fishes) join(gathering, fish, cfg, unit);
  gathering.spent = pointer.present ? pointer.movedAt : null;
}

/** The next one a resting pointer draws in: the nearest curious fish, and the shy ones after them all. */
function nextGuest(gathering, fishes) {
  let best = null;
  let bestScore = Infinity;
  for (const fish of fishes) {
    if (fish.guest) continue;
    const distance = hypot(fish.pos.x - gathering.x, fish.pos.y - gathering.y);
    const score = (fish.personality === 'shy' ? 1e9 : 0) + distance;
    if (score < bestScore) {
      best = fish;
      bestScore = score;
    }
  }
  return best;
}

/** A pointer at rest draws them in, one by one; a moving one only takes along those already with it. */
function stepRest(gathering, dt, fishes, pointer, now, unit, cfg) {
  const still = now - pointer.movedAt;
  if (gathering.kind === 'none') {
    if (!pointer.present || pointer.movedAt === gathering.spent) return;
    if (still < cfg.restSeconds || still >= cfg.staySeconds) return;
    begin(gathering, 'rest', pointer.x, pointer.y, now, fishes);
    const first = nextGuest(gathering, fishes);
    if (first) join(gathering, first, cfg, unit);
    return;
  }
  if (!pointer.present) return endGathering(gathering, fishes);
  if (still >= cfg.staySeconds) {
    gathering.spent = pointer.movedAt;
    return endGathering(gathering, fishes);
  }
  const dx = pointer.x - gathering.x;
  const dy = pointer.y - gathering.y;
  const behind = hypot(dx, dy);
  if (behind > cfg.loseDistance * unit) return endGathering(gathering, fishes);
  const step = Math.min(behind, cfg.followSpeed * unit * dt);
  if (behind > 0) {
    gathering.x += (dx / behind) * step;
    gathering.y += (dy / behind) * step;
  }
  if (still < cfg.restSeconds || now - gathering.joinedAt < cfg.everySeconds) return;
  const next = nextGuest(gathering, fishes);
  if (!next) return;
  join(gathering, next, cfg, unit);
  gathering.joinedAt = now;
}

/**
 * One frame: who is with the player, and where each one's place is now. The places circle the spot slowly.
 * @param {ReturnType<typeof createGathering>} gathering
 * @param {number} dt
 * @param {Array<{pos:{x:number,y:number}, personality: string, guest: object|null}>} fishes
 * @param {PointerTracker} pointer
 * @param {number} now
 * @param {number} unit
 * @param {typeof import('./visualConfig.js').visual.pointer} cfg
 */
export function stepGathering(gathering, dt, fishes, pointer, now, unit, cfg) {
  if (gathering.kind !== 'call') stepRest(gathering, dt, fishes, pointer, now, unit, cfg);
  if (gathering.kind === 'none') return;
  let allThere = true;
  for (const fish of fishes) {
    const guest = fish.guest;
    if (!guest) continue;
    const angle = guest.turn + (now - gathering.since) * cfg.circle;
    guest.x = gathering.x + Math.cos(angle) * guest.ring;
    // Flatter than a circle: a fish is longer than it is tall.
    guest.y = gathering.y + Math.sin(angle) * guest.ring * 0.6;
    const near = hypot(fish.pos.x - gathering.x, fish.pos.y - gathering.y);
    if (near > guest.ring + cfg.arrived * unit) allThere = false;
  }
  if (gathering.kind !== 'call') return;
  // Called fish stay a moment once they are all there, then drift off together. One that never gets there (the stone
  // is in its way) does not keep the call open for good.
  if (allThere) gathering.together += dt;
  if (gathering.together >= cfg.callStaySeconds || now - gathering.since > cfg.callMostSeconds)
    endGathering(gathering, fishes);
}
