// Which way a 3D fish points, and how deep in the tank it is (DEC-121). Pure functions, no drawing.
// A fish does not flip: it turns in an arc through the depth of the tank, with a turning speed that builds up and dies
// away. `yaw` is 0 pointing right, PI pointing left, PI/2 toward the viewer; `z` is -1 (back) to 1 (front).
// Times are in seconds, speeds in pixels per second, `unit` is height / 320.
import { makeRng } from '../../../../shared/rng.js';

/** How a fish turns: the wanted turning speed per radian still to turn, its limit, and how fast it builds up. */
export const TURN = {
  calm: { gain: 2.6, max: 2.6, ease: 6 },
  // Chasing a flake it turns sharply, or the flake would be on the sand first.
  chase: { gain: 6, max: 8, ease: 14 },
};
/** A tank depth of 1 (front) is this far toward the viewer in the depth buffer (a number of the drawing, not of the tank). */
export const DEPTH_GL = 0.8;
export const DEPTH_UNITS = 60; // units swum toward the viewer that take a fish from the middle to the front
const MAX_LEAN = 0.45; // radians a swimming fish angles toward its wanted depth

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * @param {number} seed  the fish's seed: its depths come from a generator of their own, so that what the fish does
 *   draws the same random numbers as it did before there were headings
 * @param {1|-1} faceSign
 */
export function createHeading(seed, faceSign) {
  const rng = makeRng((seed ^ 0x6a09e667) >>> 0);
  return {
    rng,
    yaw: faceSign > 0 ? 0 : Math.PI,
    yawRate: 0,
    face: faceSign, // the side it is turning to, or faces
    sweep: 1, // which way round the last turn went
    bend: 0,
    roll: 0,
    z: rng.range(-0.6, 0.4),
    goalZ: rng.range(-0.8, 0.8),
    goalTimer: rng.range(3, 9),
  };
}

/**
 * One step of turning and of swimming in depth.
 * @param {ReturnType<typeof createHeading>} h
 * @param {number} dt
 * @param {1|-1} faceSign  the side the fish wants to face
 * @param {boolean} chasing  it has a flake to catch
 * @param {number} speed  how fast it swims, in pixels per second
 * @param {number} unit
 */
export function stepHeading(h, dt, faceSign, chasing, speed, unit) {
  h.goalTimer -= dt;
  if (h.goalTimer <= 0) {
    h.goalZ = h.rng.range(-0.8, 0.8);
    h.goalTimer = h.rng.range(4, 10);
  }
  // A new side to face: a fish at the back comes round past the viewer, one at the front goes round behind. The way
  // round is chosen once, or a fish that crosses the middle of the tank in the turn would turn back.
  if (faceSign !== h.face) {
    h.face = faceSign;
    h.sweep = (h.z <= 0 ? 1 : -1) * (Math.cos(h.yaw) >= 0 ? 1 : -1);
  }
  const side = faceSign > 0 ? 0 : Math.PI;
  let turn = wrap(side - h.yaw);
  if (Math.abs(turn) > 2.2) {
    // Nearly the whole way still to go: keep to the chosen way round.
    if (Math.sign(turn) !== h.sweep) turn = h.sweep * (2 * Math.PI - Math.abs(turn));
  } else if (Math.abs(turn) < 1) {
    // Nearly round: angle a little toward the wanted depth (facing left, the same angle points the other way in it).
    turn = wrap(side + clamp((h.goalZ - h.z) * 0.8, -MAX_LEAN, MAX_LEAN) * faceSign - h.yaw);
  }
  const how = chasing ? TURN.chase : TURN.calm;
  const max = how.max;
  h.yawRate += (clamp(turn * how.gain, -max, max) - h.yawRate) * ease(how.ease, dt);
  h.yaw = wrap(h.yaw + h.yawRate * dt);
  h.z = clamp(h.z + (Math.sin(h.yaw) * speed * dt) / (DEPTH_UNITS * unit), -1, 1);
  h.bend += (clamp(h.yawRate * 0.35, -0.9, 0.9) - h.bend) * ease(5, dt);
  h.roll += (clamp(h.yawRate * 0.1, -0.3, 0.3) - h.roll) * ease(3, dt);
  return h;
}

/**
 * The sideways speed a fish can have this moment: it swims where its nose points, so a turn carries on the old way
 * first; a small wish against the way it faces is done with its fins, so it never circles a spot.
 */
export function sidewaysSpeed(h, wantedX, faceSign) {
  return Math.sign(wantedX) === faceSign ? Math.abs(wantedX) * Math.cos(h.yaw) : wantedX;
}

/** A fish at the back looks a little smaller: 0.92 to 1.06 times its length. */
export const depthScale = (z) => 0.99 + 0.07 * z;
