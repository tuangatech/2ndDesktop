// How a grain of raised sand moves: thrown up and out, slowed by the water, falling back to where it lay (DEC-197).
// Pure, like bubbleMotion.js.

const range = (rng, [low, high]) => rng.range(low, high);

/** Sets a pooled grain going from (x, y), a point on the sand. Lengths are pixels: `unit` times the config's units. */
export function startGrain(grain, rng, { x, y, unit }, cfg) {
  grain.x = x + rng.range(-2, 2) * unit;
  grain.y = y;
  grain.floor = y + rng.range(0, 3) * unit;
  grain.vx = rng.range(-1, 1) * cfg.spread * unit;
  grain.vy = -range(rng, cfg.rise) * unit;
  grain.gravity = cfg.gravity * unit;
  grain.size = range(rng, cfg.size) * unit;
  grain.age = 0;
  grain.life = range(rng, cfg.seconds);
  grain.fade = 1;
  return grain;
}

/** One step; returns false once the grain is gone. */
export function stepGrain(grain, dt) {
  grain.age += dt;
  if (grain.age >= grain.life) return false;
  const drag = Math.max(0, 1 - 1.6 * dt);
  grain.vx *= drag;
  grain.vy = grain.vy * drag + grain.gravity * dt;
  grain.x += grain.vx * dt;
  grain.y += grain.vy * dt;
  if (grain.y >= grain.floor && grain.vy > 0) {
    grain.y = grain.floor;
    grain.vx = 0;
    grain.vy = 0;
  }
  // Full for the first half of its life, then fading out.
  grain.fade = Math.min(1, 2 * (1 - grain.age / grain.life));
  return true;
}
