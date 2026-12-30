/* global window, OffscreenCanvas */
// Pictures of the tank for the tests of what is drawn, read from the app's own canvas. `page.screenshot` waits for a
// finished frame of a window that keeps animating, which takes many seconds on a runner without a graphics card: tests
// that took four of them or more ran into their time limit.

/**
 * Draws the tank with a part of it shown and then hidden. The ticker is stopped, and both pictures are drawn and read in
 * one task, so nothing moves between them: what differs is what the part draws.
 * @param {import('@playwright/test').Page} page
 * @param {'fish'|'main'|'side'|'far'|'bubbles'} part
 * @param {[number, number, number, number]|null} box  left, top, right, bottom in window points; the whole window if null
 */
const compare = (page, part, box) =>
  page.evaluate(
    ([part, box]) => {
      const { scene, app } = window.__scene;
      const target = {
        fish: () => scene.water.fish,
        main: () => scene.reef.parts.main.mesh,
        side: () => scene.reef.parts.side.mesh,
        far: () => scene.layers.background.children.at(-1),
        bubbles: () => scene.bubbles.mesh,
      }[part]();
      app.ticker.stop();
      const { width, height } = app.canvas;
      const k = app.renderer.resolution;
      const [left, top, right, bottom] = box
        ? box.map((v) => Math.round(v * k))
        : [0, 0, width, height];
      const context = new OffscreenCanvas(width, height).getContext('2d', {
        willReadFrequently: true,
      });
      const picture = (visible) => {
        target.visible = visible;
        app.render();
        // In the same task as the drawing: the canvas is cleared after it is put on the screen.
        context.clearRect(0, 0, width, height);
        context.drawImage(app.canvas, 0, 0);
        return context.getImageData(left, top, right - left, bottom - top).data;
      };
      const was = target.visible;
      const [shown, hidden] = [picture(true), picture(false)];
      target.visible = was;
      app.render();
      const shape = box ? [] : null;
      let count = 0;
      for (let i = 0; i < shown.length; i += 4) {
        const changed =
          Math.abs(shown[i] - hidden[i]) + Math.abs(shown[i + 1] - hidden[i + 1]) > 24 ? 1 : 0;
        count += changed;
        shape?.push(changed);
      }
      return shape ?? count;
    },
    [part, box],
  );

/** How many pixels of the window a part of the tank draws. */
export const drawnBy = (page, part) => compare(page, part, null);

/** Which pixels of a box of the window a part draws: 1 for each that it changes, 0 for the rest, row by row. */
export const shapeIn = (page, part, box) => compare(page, part, box);
