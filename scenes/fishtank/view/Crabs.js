// The crabs of the reef (DEC-120): a sprite each, moved by crabWalk.js. They stand on the sand, in front of the
// back decor and behind the fish and the front decor. A click on one makes it scuttle away.
import { Container, Sprite } from 'pixi.js';
import { crabCountFor, createCrab, isMoving, scuttle, stepCrab } from './crabWalk.js';
import { ART_SCALE } from './textures.js';
import { visual } from './visualConfig.js';

const cfg = visual.crab;

export class Crabs {
  constructor(texture) {
    this.texture = texture;
    this.container = new Container();
    this.container.eventMode = 'none';
    this.layout = null;
    this.crabs = [];
    this.time = 0;
  }

  /** (Re)builds the crabs for this tank size; each keeps its place (as a share of the width) over a resize. */
  setLayout(layout, seed) {
    const previous = this.layout;
    const widthUnits = layout.width / layout.unit;
    if (this.crabs.length === 0) {
      const count = crabCountFor(seed);
      for (let i = 0; i < count; i++) {
        const sprite = new Sprite(this.texture);
        sprite.anchor.set(0.5, 1);
        this.container.addChild(sprite);
        this.crabs.push({ state: createCrab(seed, i, widthUnits), sprite });
      }
    } else if (previous) {
      const before = previous.width / previous.unit;
      for (const crab of this.crabs) crab.state.x *= widthUnits / before;
    }
    this.layout = layout;
    for (const crab of this.crabs) {
      stepCrab(crab.state, 0, widthUnits);
      crab.sprite.scale.set((cfg.scale * layout.unit) / ART_SCALE);
    }
    this.place();
  }

  place() {
    const { unit, sandTop, height } = this.layout;
    const baseY = sandTop + (height - sandTop) * cfg.sandRow;
    for (const crab of this.crabs) {
      const bob = isMoving(crab.state)
        ? Math.abs(Math.sin(this.time * Math.PI * 2 * cfg.bobHz + crab.sprite.x)) *
          cfg.bobUnits *
          unit
        : 0;
      crab.sprite.position.set(crab.state.x * unit, baseY - bob);
    }
  }

  update(dt) {
    if (!this.layout) return;
    this.time += dt;
    const widthUnits = this.layout.width / this.layout.unit;
    for (const crab of this.crabs) stepCrab(crab.state, dt, widthUnits);
    this.place();
  }

  /** The crab under (x, y) in pixels, or null. */
  hit(x, y) {
    if (!this.layout) return null;
    const pad = cfg.hitPadding * this.layout.unit;
    for (const crab of this.crabs) {
      const w = crab.sprite.width / 2 + pad;
      const h = crab.sprite.height + pad;
      if (Math.abs(x - crab.sprite.x) <= w && y <= crab.sprite.y + pad && y >= crab.sprite.y - h)
        return crab;
    }
    return null;
  }

  /** A click on a crab: it runs a few steps away from the click. */
  poke(crab, x) {
    scuttle(crab.state, x / this.layout.unit);
  }
}
