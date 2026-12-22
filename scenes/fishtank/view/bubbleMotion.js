// How one bubble moves, without any drawing: it rises with a sideways wobble, grows a little on the way up, and at the
// surface becomes a tiny ring that grows and fades. The flat bubbles (Bubbles.js, sprites) and the bubbles with depth
// (reef3d/Bubbles3D.js, one mesh) both move the same way and only draw it differently, so the motion is written once.
// Pure: the random numbers come from `rand`, so a test can pass its own.
import { visual } from './visualConfig.js';

const config = visual.bubbles;
const defaultRand = (min, max) => min + Math.random() * (max - min);

/**
 * Gives `bubble` its own speed, wobble and phase, and puts it at (x, y). The numbers are drawn in a fixed order, so a seeded
 * `Math.random` gives the same bubbles every run.
 * @param {object} bubble
 * @param {{x: number, y: number, diameter: number, unit: number, rand?: (min: number, max: number) => number}} start
 */
export function startBubble(bubble, { x, y, diameter, unit, rand = defaultRand }) {
  bubble.x0 = x;
  bubble.y = y;
  bubble.startY = y;
  bubble.diameter = diameter;
  bubble.speed = rand(config.riseMin, config.riseMax) * unit;
  bubble.wobbleAmp = rand(...config.wobbleAmplitude) * unit;
  bubble.wobbleSpeed = rand(...config.wobbleSpeed);
  bubble.phase = rand(0, Math.PI * 2);
  bubble.age = 0;
  bubble.popAge = -1;
}

/** Where the bubble is across, with its wobble. */
export const bubbleX = (bubble) =>
  bubble.x0 + Math.sin(bubble.age * bubble.wobbleSpeed + bubble.phase) * bubble.wobbleAmp;

/**
 * Moves the bubble on by `dt` seconds. Afterwards `bubble.growth` is its size as a multiple of its diameter, `bubble.fade`
 * (1 while it rises, then falling to 0) is how much of the opacity is left, and `bubble.done` says it is gone.
 */
export function stepBubble(bubble, dt, surfaceY) {
  bubble.age += dt;
  bubble.done = false;
  if (bubble.popAge < 0) {
    bubble.y -= bubble.speed * dt;
    const travelled = bubble.startY - bubble.y;
    const total = Math.max(1, bubble.startY - surfaceY);
    bubble.growth = 1 + config.growth * Math.min(1, travelled / total);
    bubble.fade = 1;
    if (bubble.y <= surfaceY + bubble.diameter * 0.4) bubble.popAge = 0;
    return;
  }
  // The tiny ring at the surface: grows a little and fades.
  bubble.popAge += dt;
  const t = Math.min(1, bubble.popAge / config.popSeconds);
  bubble.growth = 1 + config.growth + 0.7 * t;
  bubble.fade = 1 - t;
  bubble.done = t >= 1;
}
