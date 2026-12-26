// How a fish gets round the rock (DEC-123). The camera looks along the depth of the tank, so where a fish would swim
// into stone it goes round in front of it or behind it. The stone is balls (reefPlan.js). Pure.

const MARGIN = 0.14; // half the thickness of a fish and a little room, in tank depth
const AHEAD = [0, 0.6, 1.2, 2]; // seconds it looks ahead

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
      // The front is free up to the front of the tank, with a little of the fish's thickness in the stone (DEC-177).
      const free = high <= 1 + MARGIN * 0.8;
      if (low < -1 || (front && free)) return Math.min(1, high);
      // A stone that reaches the front: from near the front the way behind it is through all of it, so the fish
      // does not go (stoneForce turns it away in the plane instead); from near the back it goes on behind.
      if (!free) return z - low < (high - low) * 0.4 ? low : null;
      // A little in favour of the front, or most fish end up hidden behind the rock.
      return z - low < (high - low) * 0.2 ? low : high;
    }
    if (next) [low, high] = next;
  }
  return null;
}

/**
 * True when the straight swim from one point to another crosses stone that reaches the front of the tank: a fish
 * cannot pass in front of it, so it should pick another way. Stone the fish is already at does not count, or it could
 * never choose a way out. Pure.
 * @param {Parameters<typeof clearDepth>[0]} balls
 * @param {{x:number,y:number}} from  @param {{x:number,y:number}} to  in pixels
 * @param {number} radius  half the thickness of the fish on screen
 */
export function pathCrossesFrontStone(balls, from, to, radius) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const long = dx * dx + dy * dy;
  for (const ball of balls) {
    if (ball.z + ball.rz + MARGIN <= 1 + MARGIN * 0.8) continue;
    const reach = ball.r + radius;
    const fx = from.x - ball.x;
    const fy = from.y - ball.y;
    if (fx * fx + fy * fy < reach * reach) continue;
    // The point of the swim nearest to the middle of the ball.
    const t = long > 0 ? Math.max(0, Math.min(1, -(fx * dx + fy * dy) / long)) : 0;
    const nx = fx + dx * t;
    const ny = fy + dy * t;
    if (nx * nx + ny * ny < reach * reach) return true;
  }
  return false;
}

/**
 * The depth a fish that is in the stone has to get to, the nearest way out, or null when it is not in the stone
 * (DEC-177). The stone is a ball, so at the edge of a ball the way out is a short step and at the middle of it a long
 * one: a fish that grazes the rim of a big ball only moves a little in depth. `radius` and the margin make the ball
 * a little bigger, as for clearDepth.
 * @param {Parameters<typeof clearDepth>[0]} balls
 * @param {{x:number,y:number,z:number,radius:number}} fish
 */
export function stoneExit(balls, { x, y, z, radius }) {
  const spans = [];
  for (const ball of balls) {
    const dx = x - ball.x;
    const dy = y - ball.y;
    const reach = ball.r + radius;
    const flat = (dx * dx + dy * dy) / (reach * reach);
    if (flat >= 1) continue;
    const half = (ball.rz + MARGIN) * Math.sqrt(1 - flat);
    if (Math.abs(z - ball.z) < half) spans.push([ball.z - half, ball.z + half]);
  }
  if (spans.length === 0) return null;
  // Joined with what touches it, from the ball the fish is in: the stretch of depth it has to get out of.
  let [low, high] = spans[0];
  for (let again = true; again;) {
    again = false;
    for (const [a, b] of spans) {
      if (a < low && b >= low) ((low = a), (again = true));
      if (b > high && a <= high) ((high = b), (again = true));
    }
  }
  if (low < -1) return Math.min(1, high);
  if (high > 1 + MARGIN * 0.8) return z - low < (high - low) * 0.5 ? low : 1;
  // A little in favour of the front, as in clearDepth.
  return z - low < (high - low) * 0.3 ? low : Math.min(1, high);
}

/**
 * A push away from the stone in the plane of the screen for a fish at the depth of a ball and over it (DEC-177):
 * where the stone reaches the front of the tank a fish cannot go in front of it, and it turns away instead of
 * swimming through. Length 0 to 1. Pure.
 * @param {Parameters<typeof clearDepth>[0]} balls
 * @param {{x:number,y:number,z:number,radius:number}} fish
 */
export function stoneForce(balls, { x, y, z, radius }, out = { x: 0, y: 0 }) {
  let px = 0;
  let py = 0;
  for (const ball of balls) {
    const dx = x - ball.x;
    const dy = y - ball.y;
    const reach = ball.r + radius;
    const flat = Math.hypot(dx, dy) / reach;
    if (flat >= 1) continue;
    const half = (ball.rz + MARGIN) * Math.sqrt(1 - flat * flat);
    if (Math.abs(z - ball.z) >= half) continue;
    const away = flat < 1e-6 ? 0 : (1 - flat) * (1 - Math.abs(z - ball.z) / half);
    if (away === 0) continue;
    px += (dx / (flat * reach)) * away;
    py += (dy / (flat * reach)) * away;
  }
  const size = Math.hypot(px, py);
  const scale = size > 1 ? 1 / size : 1;
  out.x = px * scale;
  out.y = py * scale;
  return out;
}
