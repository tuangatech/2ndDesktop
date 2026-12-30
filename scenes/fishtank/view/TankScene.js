// The tank scene: every layer container in its final order, including the ones
// Phase 2 will fill. Phase 1 leaves surface, light shafts, floor light, shadows and depth shading empty for now.
//
// The scene shows the tank (game/tank.js): the same six fish on every launch. Food is only a picture: a flake that a fish comes to eat,
// with no number behind it (DEC-125). A click and the tray action end in the same drop.
import { Container, FillGradient, Graphics, MeshPlane, Sprite, TilingSprite } from 'pixi.js';
import { BubbleEmitter, BubbleSystem } from './Bubbles.js';
import { Fish } from './Fish.js';
import { FoodSystem } from './Food.js';
import { Light } from './Light.js';
import { makeFarRocks } from './reef3d/farRocks.js';
import { Bubbles3D } from './reef3d/Bubbles3D.js';
import { Reef3D } from './reef3d/Reef3D.js';
import {
  PointerTracker,
  callFish,
  createGathering,
  endGathering,
  meetingSpot,
  stepGathering,
} from './pointer.js';
import { Stingray } from './Stingray.js';
import { SwayMesh } from './SwayMesh.js';
import { ART_SCALE, makeSandTexture } from './textures.js';
import { backdropPieces, FAR_FRAMES } from './backdrop.js';
import { Crabs } from './Crabs.js';
import { computeLayout, layoutDecor } from './layout.js';
import { createForager, stepForager } from './peck.js';
import { SandPuffs } from './SandPuffs.js';
import { makeRng } from '../../../shared/rng.js';
import { bubbleLevel } from './options.js';
import { visual } from './visualConfig.js';

export class TankScene {
  /**
   * @param {{textures: Record<string, import('pixi.js').Texture>, decor: Record<string, object>, species: object}} art
   * @param {ReturnType<typeof import('../game/tank.js').createTank>} tank
   * @param {{rock3d?: boolean, reef?: object|null}} [options]  `rock3d`: the 3D rock of DEC-123 in place of the flat decor
   *   (not on by default); `reef`: that rock as built with the app (reef3d/baked.js), or null to build it here
   */
  constructor(art, tank, { rock3d = false, reef = null } = {}) {
    this.art = art;
    this.tank = tank;
    /** @type {Map<string, Fish>} */
    this.fishes = new Map();
    this.seed = tank.seed;
    this.time = 0;
    /** False while nobody can see the tank: a drop then makes no sound, and its flake waits. */
    this.visible = true;
    this.pointer = new PointerTracker();
    /** The fish that a click or a resting pointer has brought (DEC-227). */
    this.gathering = createGathering();
    /** The player's "Fish follow the pointer" choice: when false the pointer is never given to the fish. */
    this.followPointer = true;
    /** @type {{play: (name: string) => unknown}|null} The host's sounds. Only player actions call it. */
    this.sound = null;
    this.layout = null;
    this.sway = [];
    this.emitters = [];
    this.sizeKey = null;
    this.fishList = [];
    /** The fish from back to front, sorted every frame. */
    this.depthOrder = [];
    /** What every fish gets in update(); one object, refreshed each frame. */
    this.env = {
      layout: null,
      others: this.fishList,
      restY: 0,
      eat: (fish, pellet) => this.food.consume(pellet),
      puff: (x, y) => this.puffs.emit(x, y),
    };
    /** Which fish feeds on the sand, and when (DEC-197). */
    this.forager = createForager(makeRng((tank.seed ^ 0x51a7d) >>> 0), visual.peck);
    this.sandTexture = makeSandTexture();
    // Made once: each gradient owns a texture, and destroying a Graphics does not free it, so making them in
    // every resize leaked two textures each time. 'local' gradients stretch to any shape, so one of each serves.
    const vertical = (colorStops) =>
      new FillGradient({
        type: 'linear',
        start: { x: 0, y: 0 },
        end: { x: 0, y: 1 },
        colorStops,
        textureSpace: 'local',
      });
    this.gradients = {
      water: vertical([
        { offset: 0, color: '#9be8e4' },
        { offset: 0.5, color: '#3fb0c4' },
        { offset: 1, color: '#14507c' },
      ]),
      sand: vertical([
        { offset: 0, color: 'rgba(255,244,205,0.45)' },
        { offset: 1, color: 'rgba(120,92,52,0.45)' },
      ]),
    };

    this.root = new Container();
    this.root.eventMode = 'none';
    // Back to front. Everything between the background and the sand lip is in one `water` container, so
    // a single ripple filter can cover it in Phase 2.
    this.layers = {
      background: new Container(),
      water: new Container(),
      sandLip: new Container(),
      depthShading: new Container(),
      ui: new Container(),
    };
    const water = this.layers.water;
    this.water = {
      surface: new Container(),
      shafts: new Container(),
      backDecor: new Container(),
      backHaze: new Container(),
      sand: new Container(),
      floorLight: new Container(),
      shadows: new Container(),
      crabs: new Container(),
      bubbles: new Container(),
      fish: new Container(),
      puffs: new Container(),
      pellets: new Container(),
      frontDecor: new Container(),
    };
    for (const layer of Object.values(this.water)) water.addChild(layer);
    for (const layer of Object.values(this.layers)) this.root.addChild(layer);

    this.light = new Light();
    this.water.shafts.addChild(this.light.shafts.container);
    this.water.floorLight.addChild(this.light.sand.container);
    // The order of the fish follows their depth.
    this.water.fish.sortableChildren = true;
    // The crabs walk far back on the sand; the stingray lies and swims in front of them.
    this.ray = new Stingray((x, y, size) => this.puffs.emit(x, y, size));
    this.crabs = new Crabs();
    this.water.crabs.addChild(this.crabs.container, this.ray.container);
    /** The 3D rock in place of the flat decor, or null. */
    this.reef = rock3d ? new Reef3D(reef) : null;
    if (this.reef) {
      this.water.shadows.addChild(this.reef.shadows);
      // After the crabs, which it hides; before the bubbles and the fish.
      water.addChildAt(this.reef.container, water.getChildIndex(this.water.bubbles));
      // The stingray and the crabs are nearer than every coral, the crabs behind the ray (DEC-198).
      this.ray.setDepth(visual.ray.depthBeforeRock);
      this.crabs.inFrontOfRock(visual.crab.beforeRock.sandRow, visual.crab.beforeRock.depth);
    }
    if (this.reef) {
      // Bubbles with depth, drawn after the fish and the rock, which they are seen through (DEC-123).
      this.bubbles = new Bubbles3D();
      this.water.pellets.addChild(this.bubbles.container);
    } else {
      this.bubbles = new BubbleSystem(art.textures.bubble);
      this.water.bubbles.addChild(this.bubbles.container);
    }
    this.puffs = new SandPuffs(makeRng((tank.seed ^ 0x2a11) >>> 0));
    this.water.puffs.addChild(this.puffs.container);
    this.food = new FoodSystem(art.textures.flake);
    this.water.pellets.addChild(this.food.container);
    // The picture follows the tank: a fish added or removed by the development helpers gets or loses its drawing.
    tank.subscribe(() => this.syncFish());
  }

  /** The nearer of two fish hides the farther: that one is drawn first and gets a farther depth slot. */
  orderFish() {
    const order = this.depthOrder;
    let n = 0;
    for (const fish of this.fishes.values()) order[n++] = fish;
    order.length = n;
    order.sort((a, b) => a.depth - b.depth);
    for (let i = 0; i < n; i++) order[i].setOrder(i);
  }

  /**
   * (Re)builds everything that depends on the size. Positions come from the seed, so nothing moves. A call with
   * the same size does nothing (the renderer can report a resize that changed only the drawing resolution).
   */
  resize(width, height, usable) {
    const key = JSON.stringify([width, height, usable ?? null]);
    if (key === this.sizeKey) return;
    this.sizeKey = key;
    const layout = computeLayout({ width, height, usable });
    const previous = this.layout;
    this.layout = layout;
    this.clearDynamic();
    this.drawBackground(layout);
    this.drawSand(layout);
    if (this.reef) this.buildReef(layout);
    else this.buildDecor(layout);
    this.crabs.setLayout(layout, this.seed);
    this.ray.setLayout(layout, this.seed);
    this.light.setLayout(layout);
    this.bubbles.setSize(layout.unit, layout.height * 0.025);
    if (previous) {
      endGathering(this.gathering, this.fishes.values());
      for (const fish of this.fishes.values()) fish.rescale(previous, layout);
    }
    this.food.setLayout(layout);
    this.puffs.setSize(layout.unit);
    this.syncFish();
  }

  /** Makes the fish match the tank: a new fish gets a drawing, a removed one loses it. */
  syncFish() {
    if (!this.layout) return;
    const records = this.tank.getFish();
    const ids = new Set(records.map((r) => r.id));
    for (const [id, fish] of this.fishes) {
      if (ids.has(id)) continue;
      this.water.fish.removeChild(fish.container);
      this.food.discard(fish);
      fish.destroy();
      this.fishes.delete(id);
    }
    for (const record of records) {
      if (this.fishes.has(record.id)) continue;
      const fish = new Fish({
        record,
        species: this.art.species[record.species],
        bubbles: this.bubbles,
        layout: this.layout,
        reef: this.reef,
      });
      this.fishes.set(record.id, fish);
      this.water.fish.addChild(fish.container);
    }
  }

  /** Called when the tank becomes visible or hidden. */
  setVisible(visible) {
    this.visible = visible;
    if (!visible) this.pointer.leave();
  }

  /** The pointer is over the tank at (x, y) (window mode: its events; desktop mode: read by the main process). */
  setPointer(x, y) {
    if (!this.followPointer) return;
    this.pointer.move(x, y, this.time, visual.pointer.jitter * (this.layout?.unit ?? 1));
  }

  /** The player's "Fish follow the pointer" choice. Off forgets the pointer at once, so the fish go back to wandering. */
  setFollowPointer(value) {
    if (typeof value !== 'boolean') return;
    this.followPointer = value;
    if (!value) this.pointer.leave();
  }

  clearPointer() {
    this.pointer.leave();
  }

  fishAt(x, y) {
    let best = null;
    let bestDistance = Infinity;
    for (const fish of this.fishes.values()) {
      if (!fish.hitTest(x, y)) continue;
      const d = Math.hypot(fish.pos.x - x, fish.pos.y - y);
      if (d < bestDistance) {
        best = fish;
        bestDistance = d;
      }
    }
    return best;
  }

  /**
   * A click at (x, y) in window mode. The order is fixed: a fish first, then the stingray (it takes
   * off), then a crab behind it (it scuttles away), then the water (`tap`).
   */
  click(x, y) {
    const fish = this.fishAt(x, y);
    if (fish) {
      fish.poke();
      return { ok: true, touched: fish.id };
    }
    if (this.ray.hit(x, y)) {
      this.ray.poke(x);
      return { ok: true, touched: 'stingray' };
    }
    const crab = this.crabs.hit(x, y);
    if (crab) {
      this.crabs.poke(crab, x);
      return { ok: true, touched: 'crab' };
    }
    return this.tap(x, y);
  }

  /**
   * A click on the water or the sand, or a double click on the desktop, at (x, y): every fish comes there, and on the
   * water a flake drops. Returns what `dropAt` does.
   */
  tap(x, y) {
    const { layout, time, pointer } = this;
    // An array: a call goes through the fish twice.
    const fish = [...this.fishes.values()];
    if (layout) {
      const { unit, swim } = layout;
      // Only the fish meet inside their water; the flake drops where the click was.
      const spot = meetingSpot(x, y, swim, visual.pointer.callInset * unit);
      callFish(this.gathering, spot.x, spot.y, time, fish, pointer, unit, visual.pointer);
    }
    return this.dropAt(x, y);
  }

  /**
   * A flake of food at (x, y) for the nearest fish. Nothing happens on the sand, with no fish, or while
   * `food.maxInWater` flakes are still in the water. Returns `{ ok: true, fish: id }` or `{ ok: false, reason }`.
   * `quiet` leaves out the splash.
   */
  dropAt(x, y, { quiet = false } = {}) {
    const layout = this.layout;
    if (!layout) return { ok: false, reason: 'no_layout' };
    if (this.fishes.size === 0) return { ok: false, reason: 'no_fish' };
    if (y >= layout.sandTop) return { ok: false, reason: 'sand' };
    if (this.food.inWater >= visual.food.maxInWater) return { ok: false, reason: 'full' };
    const fish = this.food.nearestFish(x, y, [...this.fishes.values()]);
    this.food.drop(x, y, fish);
    if (!quiet && this.visible) this.sound?.play('splash');
    return { ok: true, fish: fish.id };
  }

  /**
   * The tray's "Feed fish": one flake for each fish, spread along just under the surface, as many as still fit in
   * the water. The closest fish comes for each. One splash for the lot.
   */
  feedFish() {
    const band = this.layout?.dropBand;
    if (!band) return { ok: false, reason: 'no_layout' };
    const room = visual.food.maxInWater - this.food.inWater;
    const count = Math.min(this.fishes.size, room);
    if (count <= 0) return { ok: false, reason: this.fishes.size === 0 ? 'no_fish' : 'full' };
    for (let i = 0; i < count; i++) {
      // Each in its own share of the width, not on a ruled line.
      const x = band.x + (band.width * (i + 0.25 + Math.random() * 0.5)) / count;
      this.dropAt(x, band.y + Math.random() * band.height, { quiet: i > 0 });
    }
    return { ok: true, dropped: count };
  }

  clearDynamic() {
    // PixiJS does not destroy a mesh's geometry with the mesh: the swaying plants' planes (and their buffers on the
    // graphics card) would stay behind at every resize of the flat scenery (DEC-162).
    const clear = (container) => {
      for (const child of container.removeChildren()) {
        const geometry = child instanceof MeshPlane ? child.geometry : null;
        child.destroy({ children: true });
        geometry?.destroy(true);
      }
    };
    clear(this.layers.background);
    clear(this.layers.sandLip);
    clear(this.water.backDecor);
    clear(this.water.backHaze);
    clear(this.water.frontDecor);
    clear(this.water.sand);
    this.sway = [];
    this.emitters = [];
  }

  drawBackground(layout) {
    const { width, height } = layout;
    const background = this.layers.background;
    background.addChild(new Graphics().rect(0, 0, width, height).fill(this.gradients.water));
    if (this.reef) {
      this.drawFarRocks(layout);
      return;
    }
    // The far reef: grey rocks and corals that stand behind everything.
    const farWidths = {};
    for (const frame of FAR_FRAMES)
      farWidths[frame] = (this.art.textures[frame]?.width ?? 0) / ART_SCALE;
    for (const piece of backdropPieces(this.seed, layout, farWidths)) {
      const sprite = new Sprite(this.art.textures[piece.frame]);
      sprite.anchor.set(0.5, 1);
      sprite.position.set(piece.x, piece.y);
      sprite.scale.set(
        (piece.flip ? -piece.scale : piece.scale) / ART_SCALE,
        piece.scale / ART_SCALE,
      );
      background.addChild(sprite);
    }
    // The same gradient as the water over the full height, so it only changes the pixels of the back decor.
    this.water.backHaze.addChild(
      new Graphics()
        .rect(0, 0, width, height)
        .fill({ fill: this.gradients.water, alpha: visual.decor.backHaze }),
    );
  }

  /** Gray rocks out of focus, in place of the far reef. */
  drawFarRocks(layout) {
    this.farRocks?.destroy(true);
    const { texture, x, y, scale } = makeFarRocks(this.seed, layout);
    this.farRocks = texture;
    const sprite = new Sprite(texture);
    sprite.position.set(x, y);
    sprite.scale.set(scale);
    this.layers.background.addChild(sprite);
  }

  /** The wavy top edge of the sand, as points from left to right. */
  sandEdge({ width, sandTop, unit }, yOffset = 0) {
    const points = [];
    const amplitude = visual.sand.waveAmplitude * unit;
    const step = Math.max(6, 8 * unit);
    for (let x = 0; x <= width + step; x += step) {
      const wave =
        Math.sin((x * 0.012) / unit) * amplitude +
        Math.sin((x * 0.031) / unit + 1.3) * amplitude * 0.5;
      points.push({ x, y: sandTop + yOffset + wave });
    }
    return points;
  }

  drawSand(layout) {
    const { width, height, sandTop, floor, unit } = layout;
    const sandHeight = height - sandTop;
    const container = this.water.sand;

    const tile = new TilingSprite({
      texture: this.sandTexture,
      width,
      height: sandHeight + 8 * unit,
    });
    tile.position.set(0, sandTop - 4 * unit);
    tile.tileScale.set(unit * visual.sand.grainScale);

    const mask = new Graphics();
    const edge = this.sandEdge(layout);
    mask.moveTo(0, height);
    for (const p of edge) mask.lineTo(p.x, p.y);
    mask.lineTo(width, height).closePath().fill(0xffffff);

    // Soft light at the top of the sand, darker at the bottom (light comes from above).
    const shade = new Graphics();
    shade.rect(0, sandTop - 4 * unit, width, sandHeight + 8 * unit).fill(this.gradients.sand);

    // A lighter highlight line along the top edge.
    const highlight = new Graphics();
    highlight.moveTo(edge[0].x, edge[0].y + unit);
    for (const p of edge) highlight.lineTo(p.x, p.y + unit);
    highlight.stroke({ width: 1.6 * unit, color: 0xfff4cd, alpha: 0.55 });

    container.addChild(tile, shade, highlight, mask);
    container.mask = mask;

    // The thin sand lip in front of the front decor.
    const lipHeight = (floor - sandTop) * visual.sand.lipFraction;
    const lip = new Graphics();
    const lipTop = height - lipHeight;
    const lipEdge = this.sandEdge({ width, sandTop: lipTop, unit }, 0);
    lip.moveTo(0, height);
    for (const p of lipEdge) lip.lineTo(p.x, p.y);
    lip.lineTo(width, height).closePath().fill({ color: 0xd6bb86 });
    const lipShade = new Graphics();
    lipShade.moveTo(0, height);
    for (const p of lipEdge) lipShade.lineTo(p.x, p.y);
    lipShade.lineTo(width, height).closePath().fill({ color: 0xa98f5e, alpha: 0.25 });
    this.layers.sandLip.addChild(lip, lipShade);
  }

  buildReef(layout) {
    this.reef.setLayout(layout, this.seed);
    for (const vent of this.reef.vents)
      this.emitters.push(new BubbleEmitter(this.bubbles, vent.x, vent.y, vent.z));
  }

  buildDecor(layout) {
    const { width, sandTop, floor, unit } = layout;
    const sandHeight = floor - sandTop;
    const widths = {};
    for (const [kind, data] of Object.entries(this.art.decor)) {
      widths[kind] = (this.art.textures[data.frame]?.width ?? 0) / ART_SCALE;
    }
    const { items, bubbleSources } = layoutDecor(this.seed, layout.aspect, this.art.decor, widths);
    const sourceIds = new Set(bubbleSources);

    for (const item of items) {
      const data = this.art.decor[item.kind];
      const texture = this.art.textures[data.frame];
      const back = item.layer === 'back';
      const range = back ? visual.decor.backBase : visual.decor.frontBase;
      const baseY = sandTop + (range[0] + (range[1] - range[0]) * item.fy) * sandHeight;
      const x = item.fx * width;
      const scale = (unit * item.scale) / ART_SCALE;

      let display;
      if (data.sway) {
        const swayMesh = new SwayMesh(texture, data.sway, item.phase);
        this.sway.push(swayMesh);
        display = swayMesh.mesh;
      } else {
        display = new Sprite(texture);
        display.anchor.set(0.5, 1);
      }
      display.position.set(x, baseY);
      display.scale.set(item.flip ? -scale : scale, scale);
      if (back) {
        display.tint = visual.decor.backTint;
      }
      if (!back) {
        // A soft shadow on the sand grounds the decoration.
        const shadowWidth = texture.width * scale;
        const shadow = new Graphics()
          .ellipse(0, 0, shadowWidth * 0.5, shadowWidth * 0.07)
          .fill({ color: 0x5a4528, alpha: 0.2 });
        shadow.position.set(x, baseY);
        this.water.frontDecor.addChild(shadow);
      }
      (back ? this.water.backDecor : this.water.frontDecor).addChild(display);

      if (sourceIds.has(item.id) && data.vent) {
        const w = texture.width * scale;
        const h = texture.height * scale;
        const ventX = x + (item.flip ? -1 : 1) * (data.vent.x - 0.5) * w;
        const ventY = baseY - h * (1 - data.vent.y);
        this.emitters.push(new BubbleEmitter(this.bubbles, ventX, ventY));
      }
    }
  }

  update(dt) {
    this.time += dt;
    for (let i = 0; i < this.sway.length; i++) this.sway[i].update(this.time);
    for (let i = 0; i < this.emitters.length; i++) this.emitters[i].update(dt);
    // The same list and env object every frame (no garbage per frame); they are refreshed here.
    const fishList = this.fishList;
    let n = 0;
    for (const fish of this.fishes.values()) fishList[n++] = fish;
    fishList.length = n;
    const env = this.env;
    env.layout = this.layout;
    env.restY = this.food.restY;
    stepGathering(
      this.gathering,
      dt,
      fishList,
      this.pointer,
      this.time,
      this.layout.unit,
      visual.pointer,
    );
    stepForager(this.forager, dt, fishList);
    for (let i = 0; i < fishList.length; i++) fishList[i].update(dt, env);
    this.orderFish();
    this.puffs.update(dt);
    this.crabs.update(dt, this.ray.state);
    this.ray.update(dt);
    this.reef?.update(this.time);
    this.light.update(this.time);
    this.food.update(dt);
    this.bubbles.update(dt);
  }

  /** Frees everything the scene made, including the textures that are not children of the root. */
  destroy() {
    // The fish and the stingray have shaders of their own, which destroying the root would leave behind.
    for (const fish of this.fishes.values()) fish.destroy();
    this.fishes.clear();
    this.ray.destroy();
    this.puffs.destroy();
    if (this.reef) this.bubbles.destroy();
    this.reef?.destroy();
    this.farRocks?.destroy(true);
    this.crabs.destroy();
    this.light.destroy();
    this.root.destroy({ children: true });
    for (const gradient of Object.values(this.gradients)) gradient.destroy();
    this.sandTexture.destroy(true);
  }

  /** The player's "Bubbles" choice ('normal', 'fewer' or 'off'), applied to the running tank. Another value is ignored. */
  setBubbles(value) {
    const level = bubbleLevel(value);
    if (level !== undefined) this.bubbles.setLevel(level);
  }
}
