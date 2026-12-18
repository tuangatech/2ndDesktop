// How a fish gets round the rock (DEC-123). The camera looks along the depth of the tank, so where a fish would swim
// into stone it goes round in front of it or behind it. The stone is balls (reefPlan.js). Pure.

const MARGIN = 0.14; // half the thickness of a fish and a little room, in tank depth
const AHEAD = [0, 0.7, 1.5]; // seconds it looks ahead

/**
 * The depth a fish has to get to, or null when nothing is in its way.
 * @param {Array<{x:number,y:number,z:number,r:number,rz:number}>} balls  x, y, r in pixels, z, rz in tank depth
 * @param {{x:number,y:number,vx:number,vy:number,z:number,radius:number,front:boolean}} fish  `front` asks for the
 *   near side (it is chasing food, which is drawn in front of the rock)
 */
export function clearDepth(balls, { x, y, vx, vy, z, radius, front }) {
  const blocked = [];
  for (const ball of balls) {
    const reach = ball.r + radius;
    for (const t of AHEAD) {
      const dx = x + vx * t - ball.x;
      const dy = y + vy * t - ball.y;
      if (dx * dx + dy * dy < reach * reach) {
        blocked.push([ball.z - ball.rz - MARGIN, ball.z + ball.rz + MARGIN]);
        break;
      }
    }
  }
  if (blocked.length === 0) return null;
  // The stretches of depth that are blocked, joined where they touch.
  blocked.sort((a, b) => a[0] - b[0]);
  let [low, high] = blocked[0];
  for (let i = 1; i <= blocked.length; i++) {
    const next = blocked[i];
    if (next && next[0] <= high) {
      high = Math.max(high, next[1]);
      continue;
    }
    if (z > low && z < high) {
      // Past the back of the tank there is no room: the front. A chase takes the front when it is free.
      if (low < -1 || (front && high <= 1)) return Math.min(1, high);
      if (high > 1) return low;
      // A little in favour of the front, or most fish end up hidden behind the rock.
      return z - low < (high - low) * 0.2 ? low : high;
    }
    if (next) [low, high] = next;
  }
  return null;
}
