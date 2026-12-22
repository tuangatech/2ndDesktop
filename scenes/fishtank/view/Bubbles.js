// Bubbles: one shared pool, used by the bubble chains now and by the fish bubbles in Phase 2.
// Bubbles and emitters are not click targets.
import { Container, Sprite } from 'pixi.js';
import { bubbleX, startBubble, stepBubble } from './bubbleMotion.js';
import { ART_SCALE } from './textures.js';
import { visual } from './visualConfig.js';

export { BubbleEmitter } from './BubbleEmitter.js';

const config = visual.bubbles;

export class BubbleSystem {
  /**
   * @param {import('pixi.js').Texture} texture
   */
  constructor(texture) {
    this.container = new Container();
    this.container.eventMode = 'none';
    this.texture = texture;
    this.pool = [];
    this.active = [];
    this.unit = 1;
    this.surfaceY = 0;
    for (let i = 0; i < config.poolSize; i++) {
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5);
      sprite.visible = false;
      sprite.eventMode = 'none';
      this.container.addChild(sprite);
      this.pool.push({ sprite });
    }
    this.free = [...this.pool];
    // The player's "Bubbles" choice: 1 is the tank as it was, a third makes shorter chains, 0 makes no bubble at all.
    this.level = 1;
  }

  /** Off ends the bubbles at once and the emitters then do no work; the other levels act on the next chain. */
  setLevel(level) {
    this.level = level;
    if (level === 0) this.clear();
  }

  /** Drops every running bubble. */
  clear() {
    for (const bubble of this.active) bubble.sprite.visible = false;
    this.free = [...this.pool];
    this.active = [];
  }

  /** Called on a resize: the unit and the surface line change, and running bubbles are dropped. */
  setSize(unit, surfaceY) {
    this.unit = unit;
    this.surfaceY = surfaceY;
    this.clear();
  }

  /** Releases one bubble at (x, y). `diameter` is in pixels. If the pool is empty or bubbles are off the bubble is skipped. */
  emit(x, y, diameter) {
    if (this.level === 0) return;
    const bubble = this.free.pop();
    if (!bubble) return;
    startBubble(bubble, { x, y, diameter, unit: this.unit });
    bubble.sprite.visible = true;
    bubble.sprite.alpha = config.alpha;
    this.active.push(bubble);
    this.place(bubble, 1);
  }

  place(bubble, growth) {
    bubble.sprite.position.set(bubbleX(bubble), bubble.y);
    // The texture is 3x the size of the art; scale from pixels of texture to pixels of screen.
    bubble.sprite.scale.set((bubble.diameter * growth) / (16 * ART_SCALE));
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const bubble = this.active[i];
      stepBubble(bubble, dt, this.surfaceY);
      this.place(bubble, bubble.growth);
      if (bubble.popAge >= 0) bubble.sprite.alpha = config.alpha * bubble.fade;
      if (bubble.done) {
        bubble.sprite.visible = false;
        this.active.splice(i, 1);
        this.free.push(bubble);
      }
    }
  }
}
