// A vent on a rock or coral. It is its own file, without Pixi or the atlas, so a unit test can hold it; Bubbles.js
// re-exports it. The system it releases into only needs `level`, `unit` and `emit(x, y, diameter)`.
import { visual } from './visualConfig.js';

const config = visual.bubbles;
const rand = (min, max) => min + Math.random() * (max - min);

/** A vent on a rock or coral: a chain of 5 to 12 bubbles, then a pause of 4 to 15 seconds. */
export class BubbleEmitter {
  /** `z`: the depth of the tank it rises at, for a system with depth (reef3d/Bubbles3D.js); the flat one ignores it. */
  constructor(system, x, y, z) {
    this.system = system;
    this.x = x;
    this.y = y;
    this.z = z;
    this.state = 'pause';
    this.timer = rand(0.5, config.firstPauseMax);
    this.remaining = 0;
  }

  update(dt) {
    const level = this.system.level;
    if (level === 0) return; // bubbles are off: no timer runs and nothing is made
    this.timer -= dt;
    if (this.state === 'pause') {
      if (this.timer <= 0) {
        this.state = 'emit';
        // At level 1 this is exactly the number it always was; "Fewer" makes a chain a third as long (at least one).
        this.remaining = Math.max(
          1,
          Math.floor(Math.floor(rand(config.chainMin, config.chainMax + 1)) * level),
        );
        this.timer = 0;
      }
      return;
    }
    while (this.timer <= 0 && this.remaining > 0) {
      const u = this.system.unit;
      const size = rand(config.sizeMin, config.sizeMax) * u;
      // A chain drifts a little in depth, so some of it goes behind a branch.
      if (this.z === undefined) this.system.emit(this.x, this.y, size);
      else this.system.emit(this.x, this.y, size, this.z + rand(-0.06, 0.06));
      this.remaining--;
      this.timer += config.spacing;
    }
    if (this.remaining === 0) {
      this.state = 'pause';
      this.timer = rand(config.pauseMin, config.pauseMax);
    }
  }
}
