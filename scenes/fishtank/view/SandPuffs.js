// Puffs of sand raised off the floor: a few grains and a soft cloud, from pools made once (DEC-197). Scenery.
import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { startGrain, stepGrain } from './sandMotion.js';
import { visual } from './visualConfig.js';

const cfg = visual.puff;

export class SandPuffs {
  /** @param {ReturnType<typeof import('../../../shared/rng.js').makeRng>} rng */
  constructor(rng) {
    this.rng = rng;
    this.unit = 1;
    this.container = new Container();
    this.container.eventMode = 'none';
    // One shape for all of each kind, drawn at radius 1 and scaled.
    this.grainShape = new GraphicsContext().circle(0, 0, 1).fill(cfg.colour);
    // Three rings on each other, so the middle of a cloud is denser than its edge.
    this.cloudShape = new GraphicsContext();
    for (const size of [1, 0.75, 0.5])
      this.cloudShape
        .ellipse(0, -0.25, size, size * 0.5)
        .fill({ color: cfg.cloud.colour, alpha: 0.4 });
    this.clouds = this.pool(cfg.clouds, this.cloudShape);
    this.grains = this.pool(cfg.pool, this.grainShape);
  }

  pool(size, shape) {
    return Array.from({ length: size }, () => {
      const sprite = new Graphics(shape);
      sprite.visible = false;
      this.container.addChild(sprite);
      return { sprite, age: 0, life: 0 };
    });
  }

  /** Called on a resize: what is in the water is dropped. */
  setSize(unit) {
    this.unit = unit;
    for (const item of [...this.clouds, ...this.grains]) this.stop(item);
  }

  stop(item) {
    item.life = 0;
    item.sprite.visible = false;
  }

  /**
   * One puff at (x, y) on the sand, `size` times as wide as a peck's. When a pool is used up, what is left of the puff is
   * skipped.
   */
  emit(x, y, size = 1) {
    const cloud = this.clouds.find((item) => item.life === 0);
    if (cloud) {
      cloud.age = 0;
      cloud.life = cfg.cloud.seconds;
      cloud.size = size;
      cloud.sprite.position.set(x, y);
      cloud.sprite.visible = true;
      this.placeCloud(cloud);
    }
    let left = cfg.grains;
    for (const grain of this.grains) {
      if (left === 0) break;
      if (grain.life !== 0) continue;
      startGrain(grain, this.rng, { x, y, unit: this.unit }, cfg);
      grain.x = x + (grain.x - x) * size;
      grain.vx *= size;
      grain.sprite.visible = true;
      grain.sprite.scale.set(grain.size);
      this.placeGrain(grain);
      left -= 1;
    }
  }

  placeGrain(grain) {
    grain.sprite.position.set(grain.x, grain.y);
    grain.sprite.alpha = cfg.alpha * grain.fade;
  }

  /** The cloud spreads and thins out. */
  placeCloud(cloud) {
    const t = cloud.age / cloud.life;
    const size = cfg.cloud.radius * cloud.size * this.unit * (1 + (cfg.cloud.grow - 1) * t);
    cloud.sprite.scale.set(size);
    cloud.sprite.alpha = cfg.cloud.alpha * (1 - t);
  }

  update(dt) {
    for (const grain of this.grains) {
      if (grain.life === 0) continue;
      if (stepGrain(grain, dt)) this.placeGrain(grain);
      else this.stop(grain);
    }
    for (const cloud of this.clouds) {
      if (cloud.life === 0) continue;
      cloud.age += dt;
      if (cloud.age < cloud.life) this.placeCloud(cloud);
      else this.stop(cloud);
    }
  }

  /** The two shapes are not freed with the sprites that share them. */
  destroy() {
    this.container.destroy({ children: true });
    this.grainShape.destroy();
    this.cloudShape.destroy();
  }
}
