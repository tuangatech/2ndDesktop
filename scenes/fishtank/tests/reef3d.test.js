// The 3D rock (DEC-123): its shape as the owner asked for it, and a mesh the graphics card can draw.
import { describe, expect, it } from 'vitest';
import { createMesh, finish } from '../view/reef3d/mesh.js';
import { ROCKS } from '../view/reef3d/reefPlan.js';
import { addRock } from '../view/reef3d/rockShape.js';

const STEP = 2;

/** How many openings are seen through a rock that stands on the sand. */
function openings(grid) {
  const cols = Math.ceil((grid.high[0] - grid.low[0]) / STEP) + 1;
  const rows = Math.ceil(grid.high[1] / STEP) + 1;
  const open = new Uint8Array(cols * rows);
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      let stone = false;
      for (let z = grid.low[2]; z <= grid.high[2] && !stone; z += STEP)
        stone = grid.at(grid.low[0] + i * STEP, j * STEP, z) < 0;
      open[i + cols * j] = stone ? 0 : 1;
    }
  const flood = (start) => {
    const todo = [start];
    open[start] = 0;
    let size = 0;
    while (todo.length) {
      const at = todo.pop();
      size++;
      const i = at % cols;
      const near = [i > 0 && at - 1, i < cols - 1 && at + 1, at - cols, at + cols];
      for (const n of near)
        if (n !== false && n >= 0 && n < open.length && open[n]) {
          open[n] = 0;
          todo.push(n);
        }
    }
    return size;
  };
  // The open water round the rock first: from the top, and down both sides.
  for (let i = 0; i < cols; i++) if (open[i + cols * (rows - 1)]) flood(i + cols * (rows - 1));
  for (let j = 0; j < rows; j++)
    for (const i of [0, cols - 1]) if (open[i + cols * j]) flood(i + cols * j);
  let count = 0;
  for (let at = 0; at < open.length; at++) if (open[at] && flood(at) >= 25) count++;
  return count;
}

describe('the 3D rock', () => {
  const build = ({ limbs, offset }) => {
    const mesh = createMesh();
    return { grid: addRock(mesh, limbs, offset), mesh: finish(mesh) };
  };
  const main = build(ROCKS.main);
  const side = build(ROCKS.side);

  it('has two openings in all', () => {
    expect([openings(main.grid), openings(side.grid)]).toEqual([2, 0]);
  });

  it('has no loose chip of stone hanging in the water', () => {
    for (const { size, values } of [main.grid, side.grid]) {
      const [nx, ny] = size;
      const todo = [values.findIndex((v) => v < 0)];
      const seen = new Set(todo);
      while (todo.length) {
        const at = todo.pop();
        for (const step of [1, -1, nx, -nx, nx * ny, -nx * ny])
          if (values[at + step] < 0 && !seen.has(at + step)) {
            seen.add(at + step);
            todo.push(at + step);
          }
      }
      expect(seen.size).toBe(values.reduce((n, v) => n + (v < 0), 0));
    }
  });

  it('is a sound mesh that stays within the size the plan gives it', () => {
    for (const [rock, { mesh }] of [
      [ROCKS.main, main],
      [ROCKS.side, side],
    ]) {
      const points = mesh.positions.length / 3;
      expect(mesh.indices.length % 3).toBe(0);
      expect(mesh.indices.length).toBeGreaterThan(3000);
      expect(mesh.positions.every(Number.isFinite)).toBe(true);
      expect(mesh.indices.every((i) => i < points)).toBe(true);
      expect(mesh.colors.length / 4).toBe(points);
      let [left, right, top] = [Infinity, -Infinity, -Infinity];
      for (let i = 0; i < mesh.positions.length; i += 3) {
        left = Math.min(left, mesh.positions[i]);
        right = Math.max(right, mesh.positions[i]);
        top = Math.max(top, mesh.positions[i + 1]);
      }
      // The noise roughens the limbs by a few units beyond the measures used to place the rock.
      expect(right - left).toBeLessThan(rock.width + 30);
      expect(top).toBeLessThan(rock.height + 12);
    }
  });
});
