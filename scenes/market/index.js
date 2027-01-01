// The market board (DEC-249; DESIGN.md): the owner's portfolio against two references. Figures and charts only. The host
// gives it `quotes@1` (prices with the holdings); with no key it draws the invented day of sample.js. It takes no clicks and
// has no tray items; its two preferences are in Settings, This scene.
import { Container, Graphics } from 'pixi.js';
import { fitBoard } from './layout.js';
import { boardState, dayName, GRACE_MS, isStale, statusText } from './state.js';
import { createView } from './view.js';

const BACKGROUND = 0x0b0f14;

/**
 * @param {import('../../app/page/host.js').SceneHost} host
 * @returns {Promise<import('../../app/page/host.js').Scene>}
 */
export default async function create(host) {
  // A text drawn before its font has arrived keeps the fallback font.
  await Promise.all(['400', '600'].map((weight) => document.fonts.load(`${weight} 20px Nunito`)));
  const options = { hideAmounts: true, iconRoom: true, ...host.settings?.options };
  let state = boardState(host.data?.get('quotes@1'));
  let stale = false;
  let day = '';
  let looked = 0; // when the age of the table was last looked at
  let visible = true;
  let waiting = false; // an answer came while nobody could see the board
  let graceUntil = 0; // after a long time out of sight the table is old, and a new one is on its way

  const root = new Container();
  const background = new Graphics();
  const view = createView(host.app.renderer);
  root.addChild(background, view.root);

  let width = 1;
  let height = 1;
  let fit = { scale: 1, x: 0, y: 0 };

  const draw = () => {
    const now = host.clock.now();
    stale = isStale(state, now, graceUntil);
    day = dayName(state, now, graceUntil);
    waiting = false;
    view.show(state.model, {
      amounts: !options.hideAmounts,
      status: statusText(state, stale),
      stale,
      warn: state.refused === true,
      note: state.note,
      day,
    });
  };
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
    // The board is drawn when something changed: an answer, an option, the answers having stopped, or New York's midnight.
    // Once a second is often enough to look.
    update() {
      const now = host.clock.now();
      if (Math.abs(now - looked) < 1000) return;
      looked = now;
      if (isStale(state, now, graceUntil) !== stale || dayName(state, now, graceUntil) !== day) {
        draw();
      }
    },
    setVisible(now) {
      visible = now;
      if (visible) graceUntil = host.clock.now() + GRACE_MS;
      if (visible && waiting) draw();
    },
    onData(kind, data) {
      if (kind !== 'quotes@1') return;
      state = boardState(data);
      if (visible) draw();
      else waiting = true;
    },
    pointer() {},
    click() {},
    // No line in the tray menu: the board says when its prices are from. The diagnostics say nothing of the holdings.
    status: () => ({ diagnostics: `market, ${state.kind}` }),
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
    debug: {
      fit: () => ({ ...fit }),
      texts: () => view.visibleTexts(),
      state: () => ({ kind: state.kind, stale }),
      paints: () => view.paints(),
    },
  };
}
