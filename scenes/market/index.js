// The market board (DEC-249; DESIGN.md): the owner's portfolio against two references. Figures and charts only. So far
// it draws the invented day of sample.js; the connector and the key come in the later steps. It takes no clicks and has
// no tray items; its two preferences are in Settings, This scene.
import { Container, Graphics } from 'pixi.js';
import { boardModel } from './figures.js';
import { fitBoard } from './layout.js';
import { sampleBoard } from './sample.js';
import { createView } from './view.js';

const BACKGROUND = 0x0b0f14;

/**
 * @param {import('../../app/page/host.js').SceneHost} host
 * @returns {Promise<import('../../app/page/host.js').Scene>}
 */
export default async function create(host) {
  // A text drawn before its font has arrived keeps the fallback font.
  await Promise.all(['400', '600'].map((weight) => document.fonts.load(`${weight} 20px Nunito`)));
  const options = { hideAmounts: true, iconRoom: false, ...host.settings?.options };
  const { quotes, holdings, references } = sampleBoard();
  const model = boardModel(quotes, holdings, references);

  const root = new Container();
  const background = new Graphics();
  const view = createView(host.app.renderer);
  root.addChild(background, view.root);

  let width = 1;
  let height = 1;
  let fit = { scale: 1, x: 0, y: 0 };

  const draw = () => view.show(model, { amounts: !options.hideAmounts, source: 'sample data' });
  const place = () => {
    fit = fitBoard(width, height, host.safeArea.get(), options.iconRoom);
    background.clear().rect(0, 0, width, height).fill(BACKGROUND);
    view.root.position.set(fit.x, fit.y);
    view.root.scale.set(fit.scale);
    const sharp = fit.scale * host.app.renderer.resolution;
    view.sharpen(Math.min(3, Math.ceil(sharp * 4) / 4));
  };
  draw();

  return {
    id: 'market',
    root,
    // Also called with the same size when the taskbar or Dock changes.
    resize(w, h) {
      width = w;
      height = h;
      place();
    },
    update() {},
    setVisible() {},
    pointer() {},
    click() {},
    status: () => ({ line: 'Market board: sample data', diagnostics: 'market, sample data' }),
    menuItems: () => [],
    onMenu() {},
    onOption(id, value) {
      if (!(id in options)) return;
      options[id] = value;
      if (id === 'iconRoom') place();
      else draw();
    },
    serialize: () => ({}),
    dispose() {
      view.dispose();
      root.destroy({ children: true });
    },
    debug: { fit: () => ({ ...fit }), texts: () => view.visibleTexts() },
  };
}
