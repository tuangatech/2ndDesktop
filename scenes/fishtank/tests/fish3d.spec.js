import { expect, test } from '@playwright/test';
import { seededRandomScript } from '../../../scripts/seeded-random.mjs';
import { launch } from '../../../tests/e2e/helpers.js';

// The 3D fish (DEC-121): their shaders are compiled by the graphics driver of the machine, in the built app with its
// Content-Security-Policy, so only a run of the app can tell that they draw.

const species = ['clownfish', 'bluetang', 'angelfish', 'copperband'];

/** How many pixels of the window change when the fish are hidden: what the fish draw. */
async function drawnBy(page) {
  const shot = async (visible) => {
    await page.evaluate(async (visible) => {
      window.__scene.scene.water.fish.visible = visible;
      // Two frames: one to draw, one to be sure it is on the screen.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, visible);
    return (await page.screenshot()).toString('base64');
  };
  const [shown, hidden] = [await shot(true), await shot(false)];
  await page.evaluate(() => (window.__scene.scene.water.fish.visible = true));
  return page.evaluate(
    async ([a, b]) => {
      const pixels = async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height).data;
      };
      const [one, two] = [await pixels(a), await pixels(b)];
      let changed = 0;
      for (let i = 0; i < one.length; i += 4) {
        if (Math.abs(one[i] - two[i]) + Math.abs(one[i + 1] - two[i + 1]) > 24) changed++;
      }
      return changed;
    },
    [shown, hidden],
  );
}

test('the fish are drawn by their shaders, without an error', async () => {
  const { page, close } = await launch();
  try {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      // The driver's note that reading the pixels back for a screenshot is slow is not about the app.
      if (
        ['error', 'warning'].includes(message.type()) &&
        !/GL Driver Message \(OpenGL, Performance/.test(message.text())
      )
        errors.push(message.text());
    });
    for (const id of species) {
      const bodies = await page.evaluate((id) => {
        const { scene, tank, fishtank } = window.__scene;
        tank.dev.setFish([0, 1, 2].map((i) => ({ species: id, seed: 6500 + i })));
        for (let i = 0; i < 60; i++) fishtank.update(1 / 30);
        return [...scene.fishes.values()].map((fish) => Boolean(fish.body.mesh));
      }, id);
      expect(bodies, id).toEqual([true, true, true]);
      // Three adult fish cover a good few thousand pixels of the default window.
      expect(await drawnBy(page), id).toBeGreaterThan(900);
    }
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test('fish catch flakes dropped anywhere, in quick succession', async () => {
  const { page, close } = await launch();
  try {
    // Seeded before the page starts, as in the golden test: the bubble chains draw from the same generator.
    await page.addInitScript(seededRandomScript());
    await page.reload();
    await page.waitForFunction(() => window.__ready === true);
    const result = await page.evaluate((species) => {
      const { scene, tank, fishtank } = window.__scene;
      const layout = scene.layout;
      const step = (times) => {
        for (let k = 0; k < times; k++) fishtank.update(1 / 30);
      };
      let dropped = 0;
      let landed = 0;
      let left = 0;
      for (let seed = 1; seed <= 4; seed++) {
        // The places of the flakes have a generator of their own.
        let s = 12345 * seed;
        const at = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
        for (let layoutNo = 0; layoutNo < 12; layoutNo++) {
          tank.dev.setFish(
            Array.from({ length: 4 }, (_, i) => ({
              species: species[(layoutNo + i) % species.length],
              seed: 6700 + layoutNo * 10 + i + seed * 1000,
            })),
          );
          for (let round = 0; round < 6; round++) {
            // One to four flakes, anywhere across the tank, high or low, in quick succession.
            for (let i = 0; i < 1 + (round % 4); i++) {
              const x = layout.width * (0.04 + 0.92 * at());
              const high = layout.dropBand.y + 2;
              const y = round % 3 === 2 ? high + at() * layout.height * 0.35 : high;
              if (scene.dropAt(x, y).ok) dropped++;
              step(8);
            }
            const resting = new Set();
            for (let t = 0; scene.food.pellets.length > 0 && t < 20; t += 1 / 30) {
              step(1);
              for (const p of scene.food.pellets) if (p.state === 'resting') resting.add(p);
            }
            landed += resting.size;
            left += scene.food.pellets.length;
            step(90);
          }
        }
      }
      return { dropped, landed, left };
    }, species);
    expect(result.dropped).toBeGreaterThan(500);
    expect(result.left).toBe(0);
    // Harsher than anything a player does. 7 to 14 of 624 reach the sand, by the random draws (nine seeds, DEC-122;
    // the flat fish let 9), so the limit is above that spread.
    expect(result.landed / result.dropped).toBeLessThan(0.03);
  } finally {
    await close();
  }
});

test('fish stay in the tank, swim up and down, and are mostly seen from the side', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate((species) => {
      const { scene, tank } = window.__scene;
      tank.dev.setFish(
        Array.from({ length: 6 }, (_, i) => ({
          species: species[i % species.length],
          seed: 5100 + i,
        })),
      );
      const layout = scene.layout;
      const swim = layout.swim;
      const fishList = [...scene.fishes.values()];
      const env = { layout, others: fishList, restY: scene.food.restY, eat: () => {} };
      let outside = 0;
      let sideOn = 0;
      let frames = 0;
      let turns = 0;
      let maxPitch = 0;
      // In the outer fifth of the width (left or right), and right up at the surface or down at the sand.
      let atSides = 0;
      let nearEnds = 0;
      const facing = fishList.map((f) => f.faceSign);
      const diagonal = { 'up-left': 0, 'up-right': 0, 'down-left': 0, 'down-right': 0 };
      for (let t = 0; t < 180; t += 1 / 30) {
        fishList.forEach((fish, i) => {
          fish.update(1 / 30, env);
          frames++;
          if (Math.abs(Math.cos(fish.heading.yaw)) > 0.7) sideOn++;
          if (fish.faceSign !== facing[i]) turns++;
          facing[i] = fish.faceSign;
          maxPitch = Math.max(maxPitch, Math.abs(fish.pitch));
          if (Math.abs(fish.vel.y) > 0.3 * Math.abs(fish.vel.x) && Math.abs(fish.vel.x) > 2) {
            diagonal[`${fish.vel.y < 0 ? 'up' : 'down'}-${fish.vel.x < 0 ? 'left' : 'right'}`]++;
          }
          const { x, y } = fish.pos;
          if (x < swim.x - 0.01 || x > swim.x + swim.width + 0.01) outside++;
          if (y < swim.y - 0.01 || y > swim.y + swim.height + 0.01) outside++;
          if (Math.abs((x - swim.x) / swim.width - 0.5) > 0.3) atSides++;
          if (Math.abs((y - swim.y) / swim.height - 0.5) > 0.42) nearEnds++;
        });
      }
      return {
        outside,
        sideOn: sideOn / frames,
        atSides: atSides / frames,
        nearEnds: nearEnds / frames,
        // Turns per fish and minute.
        turns: turns / fishList.length / 3,
        maxPitch: (maxPitch * 180) / Math.PI,
        diagonal,
      };
    }, species);
    expect(result.outside).toBe(0);
    // The fish use the whole tank (DEC-195). At three window sizes: 0.31 to 0.33 at the sides, and 0.19 to 0.21
    // without the targets near the edges; 0.025 to 0.040 near the ends, and 0.003 to 0.014 with the old wide margin.
    expect(result.atSides).toBeGreaterThan(0.25);
    expect(result.nearEnds).toBeGreaterThan(0.018);
    expect(result.maxPitch).toBeLessThanOrEqual(25.01);
    expect(result.sideOn).toBeGreaterThan(0.85);
    expect(result.turns).toBeGreaterThan(2);
    expect(result.turns).toBeLessThan(20);
    for (const [direction, count] of Object.entries(result.diagonal)) {
      expect(count, direction).toBeGreaterThan(150);
    }
  } finally {
    await close();
  }
});

test('the stingray takes off when clicked and changes no game number', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(async () => {
      const { scene, tank, fishtank } = window.__scene;
      const record = () => JSON.stringify(tank.getFish());
      // The fish are moved out of the way of the click.
      tank.dev.setFish([]);
      fishtank.update(1 / 30);
      const before = record();
      const { x, y } = scene.ray.mesh;
      const touched = scene.click(x, y).touched;
      for (let i = 0; i < 45; i++) fishtank.update(1 / 30);
      const moved = Math.abs(scene.ray.mesh.x - x);
      const lifted = y - scene.ray.mesh.y;
      const same = record() === before;
      return { touched, moved, lifted, same };
    });
    expect(result).toMatchObject({ touched: 'stingray', same: true });
    expect(result.moved).toBeGreaterThan(20);
    expect(result.lifted).toBeGreaterThan(5);
  } finally {
    await close();
  }
});

test('the stingray digs into the sand, and a click brings it out in a cloud (DEC-228)', async () => {
  const { page, close } = await launch();
  try {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // A shader that does not link throws nothing: the ray is just not drawn. It says so in the console as the page
    // starts, so the page is started again.
    page.on('console', (message) => {
      if (/shader|program/i.test(message.text())) errors.push(message.text());
    });
    await page.reload();
    await page.waitForFunction(() => window.__ready === true);
    const result = await page.evaluate(async () => {
      const { scene, tank, fishtank, clock } = window.__scene;
      clock.setSpeed(0);
      tank.dev.setFish([]);
      const ray = scene.ray.state;
      const clouds = () => scene.puffs.clouds.filter((cloud) => cloud.life > 0).length;
      let rooted = false;
      let dug = 0;
      for (let i = 0; i < 600 * 30 && ray.sunk < 1; i++) {
        fishtank.update(1 / 30);
        rooted ||= ray.mode === 'root';
        if (ray.mode === 'bury') dug = Math.max(dug, clouds());
      }
      for (let i = 0; i < 3 * 30; i++) fishtank.update(1 / 30);
      const sunk = scene.ray.shader.resources.ray.uniforms.uSunk;
      const shadow = scene.ray.shadow.alpha;
      const before = clouds();
      const touched = scene.click(scene.ray.mesh.x, scene.ray.mesh.y).touched;
      fishtank.update(1 / 30);
      const shaken = clouds();
      for (let i = 0; i < 30; i++) fishtank.update(1 / 30);
      return { rooted, dug, sunk, shadow, before, touched, shaken, after: ray.sunk };
    });
    await page.waitForTimeout(500); // a few frames are drawn, which is when a shader fails
    expect(result).toMatchObject({ sunk: 1, shadow: 0, before: 0, touched: 'stingray', after: 0 });
    expect(result.rooted).toBe(true);
    expect(result.dug).toBeGreaterThanOrEqual(2);
    expect(result.shaken).toBeGreaterThanOrEqual(5);
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

// A soft body (DEC-178): seen from the side a fish is not a plank. The sideways swing of its body shows as its tail half
// getting shorter and longer, its tail fin fans out and closes, its other fins flutter, and a turn curls it. Measured on
// the picture: the shape of the fish (the pixels that are the fish) changes between two moments of the beat.
test('a fish seen from the side changes its shape as it swims and as it turns', async () => {
  const { page, close } = await launch({
    env: { DESKTOP2_SCENE_OPTIONS: '{"rock3d":false}', DESKTOP2_WINDOW_SIZE: '1280x720' },
  });
  try {
    const pose = async (wave, bend) => {
      await page.evaluate(
        async ([wave, bend]) => {
          const { scene } = window.__scene;
          const fish = [...scene.fishes.values()][0];
          // Still: the scene's own steps would take the pose away.
          fish.update = () => {};
          fish.placeAt(640, 300);
          fish.body.wave(wave, 1);
          Object.assign(fish.heading, {
            yaw: fish.faceSign > 0 ? 0 : Math.PI,
            bend,
            roll: 0,
            z: 0,
          });
          fish.applyTransform();
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        },
        [wave, bend],
      );
      const shot = async (visible) => {
        await page.evaluate(async (visible) => {
          window.__scene.scene.water.fish.visible = visible;
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        }, visible);
        return (await page.screenshot()).toString('base64');
      };
      const [shown, hidden] = [await shot(true), await shot(false)];
      await page.evaluate(() => (window.__scene.scene.water.fish.visible = true));
      // The pixels of the window round the fish that change when the fish is hidden: its shape, as a list of numbers.
      return page.evaluate(
        async ([a, b]) => {
          const pixels = async (data) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const canvas = new OffscreenCanvas(image.width, image.height);
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            return [context.getImageData(0, 0, image.width, image.height).data, image.width];
          };
          const [[one, width], [two]] = [await pixels(a), await pixels(b)];
          const k = width / 1280; // a screen of 2 pixels to the point has more pixels than the window
          const shape = [];
          for (let y = 190; y < 410; y++) {
            for (let x = 480; x < 800; x++) {
              const i = (Math.round(y * k) * width + Math.round(x * k)) * 4;
              const changed = Math.abs(one[i] - two[i]) + Math.abs(one[i + 1] - two[i + 1]) > 24;
              shape.push(changed ? 1 : 0);
            }
          }
          return shape;
        },
        [shown, hidden],
      );
    };
    await page.evaluate(() => {
      const { tank } = window.__scene;
      tank.dev.setFish([{ species: 'clownfish', seed: 5 }]);
    });
    // The straight body is the first pose again: the same numbers give the same picture, so it is not drawn and
    // read back a second time (a screenshot takes seconds on a runner without a graphics card).
    const [up, down, curled] = [await pose(0, 0), await pose(Math.PI, 0), await pose(0, 0.9)];
    const straight = up;
    const area = up.reduce((sum, v) => sum + v, 0);
    const differ = (a, b) => a.reduce((sum, v, i) => sum + (v === b[i] ? 0 : 1), 0);
    // The fish was found: 2143 pixels at 1280 x 720, 917 in a window of 1024 x 576 (a CI runner's screen is smaller than a
    // laptop's, and the window is cut to it), so the limit is low; what the test is about is the two ratios below.
    expect(area).toBeGreaterThan(400);
    // Between the two ends of the beat more than 8% of the fish's pixels are another thing, and between a straight
    // body and a curled one (before DEC-178: 4% and 5%; now 14% and 14%).
    expect(differ(up, down) / area).toBeGreaterThan(0.08);
    expect(differ(curled, straight) / area).toBeGreaterThan(0.08);
  } finally {
    await close();
  }
});

// A fish that turns round does not jump (DEC-178): its tilt on the screen turns the other way when it faces the other
// way, and that used to change in one frame in the middle of a turn, with the fish edge-on to the viewer.
test('a fish that turns round tilts smoothly, with no jump in one frame', async () => {
  const { page, close } = await launch({
    env: { DESKTOP2_SCENE_OPTIONS: '{"rock3d":false}', DESKTOP2_WINDOW_SIZE: '1280x720' },
  });
  try {
    const result = await page.evaluate(() => {
      const { scene, tank, fishtank } = window.__scene;
      tank.dev.setFish([{ species: 'clownfish', seed: 5 }]);
      const fish = [...scene.fishes.values()][0];
      let turns = 0;
      let biggest = 0;
      let last = null;
      let turning = 0;
      for (let frame = 0; frame < 60 * 60 * 6; frame++) {
        fishtank.update(1 / 60);
        const now = fish.body.uniforms.uPitch;
        if (last !== null) biggest = Math.max(biggest, Math.abs(now - last));
        last = now;
        const edgeOn = Math.abs(Math.cos(fish.heading.yaw)) < 0.05;
        if (edgeOn && turning === 0) turns++;
        turning = edgeOn ? 5 : Math.max(0, turning - 1);
      }
      return { turns, biggest };
    });
    expect(result.turns).toBeGreaterThan(3);
    // A step of the tilt in one frame: the tilt is at most 0.44 radians; it jumped by 0.4 before, and now by 0.07 at most.
    expect(result.biggest).toBeLessThan(0.12);
  } finally {
    await close();
  }
});
