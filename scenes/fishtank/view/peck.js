// A fish feeding on the sand (DEC-197): it swims to a spot, tips head down, pecks once or twice and swims
// off. Pure, no drawing: Fish.js moves the fish by these numbers and TankScene.js raises the sand.
//
// One peck goes 'go' (swimming to the spot, a little above it) -> 'tip' (head going down) -> 'peck' (down to the
// sand and up again, `left` times) -> 'done'. The forager lets only one fish do it at a time, with a pause between.

const range = (rng, [low, high]) => rng.range(low, high);

/**
 * @param {ReturnType<typeof import('../../../shared/rng.js').makeRng>} rng
 * @param {{count:number[]}} cfg
 * @param {{x:number, y:number, giveUp:number}} spot  where the middle of the fish is when its mouth is on the sand,
 *   in pixels, and how long it may take to get there, in seconds
 */
export function createPeck(rng, cfg, { x, y, giveUp }) {
  return { phase: 'go', time: 0, left: rng.int(cfg.count[0], cfg.count[1]), x, y, giveUp };
}

const enter = (peck, phase) => {
  peck.phase = phase;
  peck.time = 0;
};

/**
 * One step. `arrived`: the fish is at the spot and side on (only asked while it goes there).
 * Returns true in the step in which the mouth reaches the sand.
 */
export function stepPeck(peck, dt, arrived, cfg) {
  const before = peck.time;
  peck.time += dt;
  if (peck.phase === 'go') {
    if (arrived) enter(peck, 'tip');
    else if (peck.time > peck.giveUp) enter(peck, 'done');
  } else if (peck.phase === 'tip') {
    if (peck.time >= cfg.tipSeconds) enter(peck, 'peck');
  } else if (peck.phase === 'peck') {
    const down = cfg.peckSeconds / 2;
    const touched = before < down && peck.time >= down;
    if (peck.time >= cfg.peckSeconds) {
      peck.time -= cfg.peckSeconds;
      peck.left -= 1;
      if (peck.left <= 0) enter(peck, 'done');
    }
    return touched;
  }
  return false;
}

/** How high the fish is above its lowest point: 1 as high as it hovers, 0 with its mouth on the sand. */
export function liftOf(peck, cfg) {
  if (peck.phase !== 'peck') return 1;
  return 0.5 + 0.5 * Math.cos((2 * Math.PI * peck.time) / cfg.peckSeconds);
}

/** How far below the middle of a fish its mouth is when its head is tipped down by `tip` radians. */
export function mouthDrop(mouth, length, tip) {
  return length * (mouth.x * Math.sin(tip) + mouth.y * Math.cos(tip));
}

/** The height of the sand under a fish at depth `z` (-1 back, 1 front): nearer is lower on the screen. */
export function sandY(layout, z, [back, front]) {
  const row = back + (front - back) * ((z + 1) / 2);
  return layout.sandTop + (layout.height - layout.sandTop) * row;
}

/** Who pecks, and when. */
export function createForager(rng, cfg) {
  return { rng, cfg, wait: range(rng, cfg.firstWait), fish: null };
}

/**
 * @param {ReturnType<typeof createForager>} forager
 * @param {number} dt
 * @param {Array<{peck: object|null, pos: {y:number}, startPeck: (rng: object) => boolean}>} fish
 */
export function stepForager(forager, dt, fish) {
  const { rng, cfg } = forager;
  if (forager.fish) {
    if (forager.fish.peck && fish.includes(forager.fish)) return;
    forager.fish = null;
    forager.wait = range(rng, cfg.wait);
  }
  forager.wait -= dt;
  if (forager.wait > 0) return;
  // One of the two lowest: a fish from the surface would be on its way down for half a minute.
  let first = null;
  let second = null;
  for (const one of fish) {
    if (!first || one.pos.y > first.pos.y) {
      second = first;
      first = one;
    } else if (!second || one.pos.y > second.pos.y) second = one;
  }
  if (second && rng.next() < 0.5) [first, second] = [second, first];
  if (first?.startPeck(rng)) forager.fish = first;
  else if (second?.startPeck(rng)) forager.fish = second;
  else forager.wait = cfg.retrySeconds;
}
