// One fish: what it wants and where it is. How it is drawn is its body (fish3d/Body3D.js).
import { clamp } from '../../../shared/math.js';
import { makeRng } from '../../../shared/rng.js';
import { Body3D } from './fish3d/Body3D.js';
import {
  DEPTH_GL,
  createHeading,
  depthScale,
  sidewaysSpeed,
  stepHeading,
} from './fish3d/heading.js';
import { paletteFor } from './palette.js';
import { createPeck, liftOf, mouthDrop, sandY, stepPeck } from './peck.js';
import { NO_REACTION, chooseReaction, personalityOf, reactionVelocity } from './pointer.js';
import {
  chooseDepth,
  chaseSpeedFor,
  chooseHopX,
  chooseHopY,
  clampToArea,
  depthToY,
  hopGiveUpSeconds,
  hypot,
  length,
  limit,
  predictInterceptPoint,
  depthApart,
  separationForce,
  wallForce,
} from './steering.js';
import { visual } from './visualConfig.js';

const cfg = visual.fish;
/** How fast (tank depths a second) two fish that overlap at one depth move apart in it. */
const DEPTH_APART_RATE = 0.9;

export class Fish {
  /**
   * @param {{record: {id:string, seed:number}, species: object,
   *          bubbles: import('./Bubbles.js').BubbleSystem, layout: object,
   *          reef?: import('./reef3d/Reef3D.js').Reef3D|null}} options  `reef`: the 3D rock it swims round
   */
  constructor({ record, species, bubbles, layout, reef = null }) {
    this.reef = reef;
    /** With a rock the fish use the whole height, down among the stone. */
    this.depthRange = reef ? [0.02, 0.98] : species.depthRange;
    this.id = record.id;
    this.species = species;
    this.seed = record.seed;
    this.personality = personalityOf(record.seed, visual.pointer.curiousShare);
    this.reaction = NO_REACTION;
    this.bubbles = bubbles;
    this.layout = layout;
    this.rng = makeRng(record.seed);
    this.time = 0;
    this.phase = this.rng.range(0, Math.PI * 2);
    this.foodQueue = [];
    this.wiggleTimer = 0;
    this.pulse = 0;

    // Movement state.
    const swim = layout.swim;
    this.pos = {
      x: swim.x + swim.width * this.rng.range(0.2, 0.8),
      y: depthToY(chooseDepth(this.rng, this.depthRange), swim),
    };
    this.vel = { x: 0, y: 0 };
    this.faceSign = this.rng.next() < 0.5 ? -1 : 1;
    /** Which way it points: it turns in arcs through the depth of the tank, it never flips (DEC-121). */
    this.heading = createHeading(this.seed, this.faceSign);
    this.faceScale = this.faceSign;
    this.pitch = 0;
    this.body = new Body3D(species);
    // Round a rock, near and far show much more.
    if (reef) this.body.hazeMost = 0.36;
    this.container = this.body.container;
    this.body.setTints(paletteFor(species, this.seed));
    this.body.wave(0, 1);
    this.hop = { x: this.pos.x, y: this.pos.y };
    this.hopTimer = 0;
    /** Its feeding on the sand (peck.js), or null. */
    this.peck = null;
    // Objects that update() writes into instead of making new ones every frame (it runs for every fish 30 to
    // 60 times a second, and the garbage made the renderer's memory climb until a collection).
    this.scratch = {
      desired: { x: 0, y: 0 },
      walls: { x: 0, y: 0 },
      apart: { x: 0, y: 0 },
      reacting: { x: 0, y: 0, maxSpeed: 0 },
      mouth: { x: 0, y: 0 },
      offset: { x: 0, y: 0 },
      virtualMouth: { x: 0, y: 0 },
      target: { x: 0, y: 0 },
      chaseArea: { x: 0, y: 0, width: 0, height: 0 },
      lowArea: { x: 0, y: 0, width: 0, height: 0 },
      steps: [0, 0, 0, 0],
      others: [],
      depthSelf: { x: 0, y: 0, z: 0, len: 0, order: 0 },
      depthOthers: [],
      stoneAt: { x: 0, y: 0, z: 0, radius: 0 },
      stone: { x: 0, y: 0 },
      reactionInput: {
        personality: this.personality,
        pos: this.pos,
        reaction: NO_REACTION,
        hasFood: false,
        unit: 1,
      },
    };
    this.applyTransform();
  }

  get adultLengthPx() {
    return this.species.adultLengthPx * this.layout.unit;
  }

  /** Puts the fish at a spot (the tests use it), kept inside the swimming area. */
  placeAt(x, y) {
    const placed = clampToArea({ x, y }, this.layout.swim);
    this.pos.x = placed.x;
    this.pos.y = placed.y;
    this.hop = { x: placed.x, y: placed.y };
    this.hopTimer = 0;
    this.peck = null;
    this.applyTransform();
  }

  /** How near the viewer it swims: -1 at the back to 1 at the front. */
  get depth() {
    return this.heading.z;
  }

  /** The length on screen: a fish farther back looks a little smaller. */
  get lengthPx() {
    const z = this.heading.z;
    return this.adultLengthPx * (this.reef ? 0.97 + 0.27 * z : depthScale(z));
  }

  /** Its place from the back of the tank (0) in the order of drawing. */
  setOrder(index) {
    this.container.zIndex = index;
    // With a rock the slot is the true depth, so stone and fish hide each other rightly.
    this.body.setSlot(
      this.reef ? -DEPTH_GL * this.heading.z - index * 0.0004 : Math.max(-0.9, 0.8 - index * 0.12),
    );
  }

  /** A click on the fish (window mode): a short wiggle. It changes no game numbers. */
  poke() {
    this.wiggleTimer = Math.max(this.wiggleTimer, visual.touch.pokeSeconds);
  }

  /** True when (x, y) is on the fish: an ellipse around the body, a little generous so it is easy to hit. */
  hitTest(x, y) {
    const len = this.lengthPx;
    const margin = 3 * this.layout.unit;
    const cos = Math.cos(-this.pitch);
    const sin = Math.sin(-this.pitch);
    const dx = x - this.pos.x;
    const dy = y - this.pos.y;
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    const a = len * 0.5 + margin;
    const b = len * 0.3 + margin;
    return (lx * lx) / (a * a) + (ly * ly) / (b * b) <= 1;
  }

  /** The layout changed (a resize): keep the fish at the same place in the tank. */
  rescale(previous, layout) {
    const sx = layout.width / previous.width;
    const sy = layout.height / previous.height;
    const su = layout.unit / previous.unit;
    this.layout = layout;
    this.pos.x *= sx;
    this.pos.y *= sy;
    this.hop.x *= sx;
    this.hop.y *= sy;
    this.vel.x *= su;
    this.vel.y *= su;
    this.stopPeck();
  }

  /** Where the mouth is, relative to the middle of the fish, in pixels of the tank. */
  mouthOffset(out = { x: 0, y: 0 }) {
    const len = this.lengthPx;
    const lx = this.faceScale * this.species.mouth.x * len;
    const ly = this.species.mouth.y * len;
    const cos = Math.cos(this.pitch);
    const sin = Math.sin(this.pitch);
    out.x = lx * cos - ly * sin;
    out.y = lx * sin + ly * cos;
    return out;
  }

  currentFood() {
    // Drop eaten pellets in place, and pick the one nearest to the sand: pellets are eaten one after another.
    const queue = this.foodQueue;
    let kept = 0;
    let best = null;
    for (let i = 0; i < queue.length; i++) {
      const pellet = queue[i];
      if (pellet.state === 'eaten') continue;
      queue[kept++] = pellet;
      if (!best || pellet.y > best.y) best = pellet;
    }
    queue.length = kept;
    return best;
  }

  /**
   * Starts a peck at the sand ahead of it, if it is free for one (no food, no pointer) and the patch is in clear
   * view: not in the stone and not behind it. Returns whether it started.
   */
  startPeck(rng) {
    const how = visual.peck;
    const { layout } = this;
    const u = layout.unit;
    const { swim, usable } = layout;
    const z = this.heading.z;
    if (this.peck || this.currentFood() || this.reaction.state !== 'none') return false;
    if (z < how.minDepth) return false;
    const ground = sandY(layout, z, how.sandRow);
    // A taskbar or a Dock over the sand: nothing would be seen of it.
    if (ground > usable.y + usable.height) return false;
    const length = this.lengthPx;
    const ahead = rng.range(how.ahead[0], how.ahead[1]) * u;
    let x = this.pos.x + this.faceSign * ahead;
    if (x < swim.x || x > swim.x + swim.width) x = this.pos.x - this.faceSign * ahead;
    if (x < swim.x || x > swim.x + swim.width) return false;
    const y = ground - mouthDrop(this.species.mouth, length, how.tip);
    if (this.reef) {
      const spot = { x, y, z, radius: length * 0.3 };
      for (let depth = z; depth < 1.2; depth += 0.2) {
        spot.z = Math.min(1, depth);
        if (this.reef.stoneExit(spot) !== null) return false;
      }
      if (this.reef.crossesFrontStone(this.pos, spot, spot.radius)) return false;
    }
    const giveUp = hopGiveUpSeconds(
      x - this.pos.x,
      y - this.pos.y,
      this.species.baseSpeed * u * cfg.speedScale,
      cfg.verticalSpeedFraction,
      cfg.hopGiveUp,
    );
    this.peck = createPeck(rng, how, { x, y, giveUp });
    return true;
  }

  /** Ends a peck, done or cut off: it swims off to a new place. */
  stopPeck() {
    if (!this.peck) return;
    this.peck = null;
    this.hopTimer = 0;
  }

  /** `area`, reaching down to the fish when it is below it (it was feeding on the sand): it is not snapped up. */
  reachingDown(area) {
    if (this.pos.y <= area.y + area.height) return area;
    const low = this.scratch.lowArea;
    low.x = area.x;
    low.y = area.y;
    low.width = area.width;
    low.height = this.pos.y - area.y;
    return low;
  }

  /** At the spot: it tips its head down and dips to the sand. The fish is placed, not steered. */
  dip(dt, env, baseSpeed) {
    const how = visual.peck;
    const peck = this.peck;
    const u = this.layout.unit;
    const touched = stepPeck(peck, dt, false, how);
    const height = peck.y - how.lift * u * liftOf(peck, how);
    this.pos.x += (peck.x - this.pos.x) * Math.min(1, dt * 3);
    this.pos.y += (height - this.pos.y) * Math.min(1, dt * 9);
    this.vel.x = 0;
    this.vel.y = 0;
    stepHeading(this.heading, dt, this.faceSign, false, 0, u);
    this.keepApartInDepth(dt, env.others);
    this.faceScale = Math.cos(this.heading.yaw);
    this.pitch += (this.faceSign * how.tip - this.pitch) * Math.min(1, dt * cfg.pitchSmoothing);
    if (touched) {
      const mouth = this.mouthOffset(this.scratch.mouth);
      env.puff?.(this.pos.x + mouth.x, sandY(this.layout, this.heading.z, how.sandRow));
    }
    this.swimWave(dt, baseSpeed);
    if (peck.phase === 'done') this.stopPeck();
    this.applyTransform();
  }

  /**
   * @param {number} dt  seconds
   * @param {{layout: object, others: Array<{pos:{x:number,y:number}}>, eat: (fish: Fish, pellet: object) => void,
   *          pointer?: import('./pointer.js').PointerTracker, time?: number,
   *          puff?: (x: number, y: number) => void}} env
   */
  update(dt, env) {
    const { layout } = env;
    this.layout = layout;
    const u = layout.unit;
    const swim = layout.swim;
    this.time += dt;

    const baseSpeed = this.species.baseSpeed * u * cfg.speedScale;
    const s = this.scratch;
    let desired = null;
    let maxSpeed = baseSpeed;
    let area = swim;
    const food = this.currentFood();
    // The pointer: a curious fish comes over, a shy one swims off. Eating always comes first.
    if (env.pointer) {
      const input = s.reactionInput;
      input.pos = this.pos;
      input.reaction = this.reaction;
      input.hasFood = Boolean(food);
      input.unit = u;
      this.reaction = chooseReaction(input, env.pointer, env.time ?? this.time, visual.pointer);
    }
    // Food comes first, then the pointer: either one ends a peck at once.
    if (this.peck && (food || this.reaction.state !== 'none')) this.stopPeck();
    if (this.peck && this.peck.phase !== 'go') {
      this.dip(dt, env, baseSpeed);
      return;
    }

    if (food) {
      // Chase: head for where the pellet will be, a little faster than usual, and eat it near the mouth.
      const mouth = this.mouthOffset(s.mouth);
      mouth.x += this.pos.x;
      mouth.y += this.pos.y;
      const reach = cfg.eatRadius * u;
      const distance = hypot(food.x - mouth.x, food.y - mouth.y);
      if (distance <= reach) {
        // A copy: the bubbles of the meal keep this point after the scratch object is reused.
        this.eat(food, { x: mouth.x, y: mouth.y }, env);
      } else {
        // Face the pellet at once (the turn itself takes its time), and aim with the mouth on the side it will
        // have on arrival, so the aim does not jump while the fish is turning.
        const side =
          Math.abs(food.x - this.pos.x) > 4 * u ? Math.sign(food.x - this.pos.x) : this.faceSign;
        this.faceSign = side;
        const len = this.lengthPx;
        const offset = s.offset;
        offset.x = side * this.species.mouth.x * len;
        offset.y = this.species.mouth.y * len;
        const virtualMouth = s.virtualMouth;
        virtualMouth.x = this.pos.x + offset.x;
        virtualMouth.y = this.pos.y + offset.y;
        // The lowest speed that still gets every queued pellet before it lands (a little faster than usual).
        const steps = s.steps;
        steps[0] = baseSpeed * cfg.chaseSpeed;
        steps[1] = baseSpeed * 1.9;
        steps[2] = baseSpeed * 2.5;
        steps[3] = baseSpeed * cfg.chaseSpeedMax;
        const speed = chaseSpeedFor(
          virtualMouth,
          steps,
          this.foodQueue,
          env.restY,
          cfg.chaseMargin,
        );
        maxSpeed = speed;
        const aim = predictInterceptPoint(virtualMouth, speed, food, food.velocity);
        // The mouth, not the middle of the fish, has to arrive; and the fish stays above the sand.
        const chaseArea = s.chaseArea;
        chaseArea.x = swim.x;
        chaseArea.y = swim.y;
        chaseArea.width = swim.width;
        chaseArea.height = Math.max(env.restY - 3 * u, this.pos.y) - swim.y;
        const target = s.target;
        target.x = aim.x - offset.x;
        target.y = aim.y - offset.y;
        clampToArea(target, chaseArea, target);
        const dx = target.x - this.pos.x;
        const dy = target.y - this.pos.y;
        const dist = hypot(dx, dy) || 1;
        const arrive = Math.min(1, 0.35 + dist / (24 * u));
        desired = s.desired;
        desired.x = (dx / dist) * speed * arrive;
        desired.y = (dy / dist) * speed * arrive;
        // Keep a little apart from the others on the way, so a crowd of hungry fish does not swim as one heap;
        // the push fades out close to the pellet, so it never stops a fish from eating.
        const nearFood = Math.min(1, distance / (cfg.chaseSeparationFade * u));
        const apart = separationForce(
          this.pos,
          this.othersPos(env.others),
          cfg.separationRadius * u,
          s.apart,
        );
        desired.x += apart.x * cfg.chaseSeparation * baseSpeed * nearFood;
        desired.y += apart.y * cfg.chaseSeparation * baseSpeed * nearFood;
        limit(desired, speed, desired);
        area = chaseArea;
      }
    }

    if (!desired && this.peck) {
      // Down to just above the spot; it begins there once it is side on.
      const peck = this.peck;
      const how = visual.peck;
      const dx = peck.x - this.pos.x;
      const dy = peck.y - how.lift * u - this.pos.y;
      const dist = hypot(dx, dy) || 1;
      const sideOn = Math.cos(this.heading.yaw) * this.faceSign > 0.7;
      stepPeck(peck, dt, dist < how.arrive * u && sideOn, how);
      if (peck.phase === 'done') this.stopPeck();
      maxSpeed = baseSpeed * how.speed;
      const speed = maxSpeed * clamp(dist / (30 * u), 0.3, 1);
      desired = s.desired;
      desired.x = (dx / dist) * speed;
      desired.y = (dy / dist) * speed;
      area = this.reachingDown(swim);
      if (area.height < peck.y - swim.y) {
        const low = s.lowArea;
        low.x = swim.x;
        low.y = swim.y;
        low.width = swim.width;
        low.height = peck.y - swim.y;
        area = low;
      }
    }

    if (!desired) {
      area = this.reachingDown(swim);
      const reacting = env.pointer
        ? reactionVelocity(
            this.reaction,
            this.pos,
            env.pointer,
            baseSpeed,
            u,
            visual.pointer,
            s.reacting,
          )
        : null;
      desired = s.desired;
      if (reacting) {
        desired.x = reacting.x;
        desired.y = reacting.y;
        maxSpeed = reacting.maxSpeed;
      } else {
        // Wander: swim to a random point of the tank, often near an edge, the surface or the sand, and choose the
        // next one on arrival, so the paths run sideways and diagonally across the whole tank.
        this.hopTimer -= dt;
        const toHop = hypot(this.hop.x - this.pos.x, this.hop.y - this.pos.y);
        if (this.hopTimer <= 0 || toHop < 10 * u) {
          this.chooseHop(swim);
          this.hopTimer = hopGiveUpSeconds(
            this.hop.x - this.pos.x,
            this.hop.y - this.pos.y,
            baseSpeed,
            cfg.verticalSpeedFraction,
            cfg.hopGiveUp,
          );
        }
        const dx = this.hop.x - this.pos.x;
        const dy = this.hop.y - this.pos.y;
        const dist = hypot(dx, dy) || 1;
        const arrive = clamp(dist / (50 * u), 0.35, 1);
        desired.x = (dx / dist) * baseSpeed * arrive;
        desired.y = (dy / dist) * baseSpeed * arrive;
      }

      const walls = wallForce(this.pos, swim, cfg.wallMargin * u, s.walls);
      const apart = separationForce(
        this.pos,
        this.othersPos(env.others),
        cfg.separationRadius * u,
        s.apart,
      );
      desired.x += (walls.x * 1.6 + apart.x * 1.2) * baseSpeed;
      desired.y += (walls.y * 1.6 + apart.y * 1.2) * baseSpeed;
      if (this.reef) {
        const stone = this.reef.stoneForce(this.stoneAt(this.heading.z), s.stone);
        desired.x += stone.x * 1.5 * baseSpeed;
        desired.y += stone.y * 1.5 * baseSpeed;
      }
      desired.y = clamp(
        desired.y,
        -maxSpeed * cfg.verticalSpeedFraction,
        maxSpeed * cfg.verticalSpeedFraction,
      );
      limit(desired, maxSpeed, desired);
    }

    // It faces the way it wants to go (a chase has already chosen), turns there in an arc and swims where its nose
    // points. Up and down it moves with its fins as well, so a flake below is not missed.
    if (!food && Math.abs(desired.x) > baseSpeed * cfg.turnAt) this.faceSign = Math.sign(desired.x);
    stepHeading(this.heading, dt, this.faceSign, Boolean(food), length(desired), u);
    const wantedX = sidewaysSpeed(this.heading, desired.x, this.faceSign);
    // The stone comes first; then a fish moves in depth for another fish, but never into the stone for it.
    if (this.reef) this.goRound(dt, Boolean(food));
    this.keepApartInDepth(dt, env.others);

    // It loses time in its turns, so while it chases its speed follows its wish more quickly.
    const follow = Math.min(1, dt * (food ? cfg.chaseAcceleration : cfg.acceleration));
    this.vel.x += (wantedX - this.vel.x) * follow;
    this.vel.y += (desired.y - this.vel.y) * follow;
    limit(this.vel, maxSpeed, this.vel);
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;

    // Never leave the swimming area; a push against the edge stops the speed into it.
    if (this.pos.x < area.x || this.pos.x > area.x + area.width) this.vel.x = 0;
    if (this.pos.y < area.y || this.pos.y > area.y + area.height) this.vel.y = 0;
    clampToArea(this.pos, area, this.pos);

    this.faceScale = Math.cos(this.heading.yaw);

    // Tilt up when climbing and down when diving, limited and smoothed.
    const limitAngle = (cfg.pitchMaxDegrees * Math.PI) / 180;
    // (A fish in the middle of a turn has hardly any sideways speed; it does not stand on its nose for that.)
    const least = baseSpeed * 0.5;
    const angle = Math.atan2(this.vel.y, Math.max(Math.abs(this.vel.x), least));
    const pitchTarget = clamp(this.faceSign * angle, -limitAngle, limitAngle);
    this.pitch += (pitchTarget - this.pitch) * Math.min(1, dt * cfg.pitchSmoothing);

    this.swimWave(dt, baseSpeed);
    this.applyTransform();
  }

  /** The tail and fins: faster when the fish swims faster, bigger after eating. */
  swimWave(dt, baseSpeed) {
    const wave = this.species.wave;
    const speedRatio = Math.min(1.6, length(this.vel) / Math.max(1e-3, baseSpeed));
    this.wiggleTimer = Math.max(0, this.wiggleTimer - dt);
    const wiggle = this.wiggleTimer > 0 ? 1 : 0;
    this.pulse = Math.max(0, this.pulse - dt * 2.5);
    this.phase += dt * (wave.idleSpeed + wave.speed * speedRatio + wiggle * wave.speed * 0.9);
    this.body.wave(this.phase, wiggle ? 2.3 : 0.6 + 0.4 * Math.min(1, speedRatio), this.time);
  }

  /** A new place to wander to, one it can swim to without going through the stone at the front of the tank. */
  chooseHop(swim) {
    for (let tries = 0; tries < cfg.routeTries; tries++) {
      this.hop.x = chooseHopX(this.rng, swim, this.pos.x, cfg.edges);
      this.hop.y = chooseHopY(this.rng, swim, this.depthRange, this.pos.y, cfg.edges);
      if (!this.reef?.crossesFrontStone(this.pos, this.hop, this.lengthPx * 0.3)) return;
    }
  }

  /** Moves in depth, away from a fish it overlaps on the screen at about its own depth (DEC-177). */
  keepApartInDepth(dt, others) {
    const s = this.scratch;
    const self = s.depthSelf;
    self.x = this.pos.x;
    self.y = this.pos.y;
    self.z = this.heading.z;
    self.len = this.lengthPx;
    self.order = this.seed;
    const list = s.depthOthers;
    let n = 0;
    for (let i = 0; i < others.length; i++) {
      const o = others[i];
      if (o === this) continue;
      let slot = list[n];
      if (!slot) slot = list[n] = { x: 0, y: 0, z: 0, len: 0, order: 0 };
      slot.x = o.pos.x;
      slot.y = o.pos.y;
      slot.z = o.heading.z;
      slot.len = o.lengthPx;
      slot.order = o.seed;
      n++;
    }
    list.length = n;
    const h = this.heading;
    const z = clamp(h.z + depthApart(self, list, DEPTH_APART_RATE) * dt, -1, 1);
    // Never into the stone to get clear of a fish.
    if (this.reef && z !== h.z && this.reef.stoneExit(this.stoneAt(z)) !== null) return;
    h.z = z;
  }

  /** Where the fish is, at a depth, for the stone to test against. */
  stoneAt(z) {
    const at = this.scratch.stoneAt;
    at.x = this.pos.x;
    at.y = this.pos.y;
    at.z = z;
    at.radius = this.lengthPx * 0.3;
    return at;
  }

  /** Moves in depth, in front of the rock or behind it, when stone is in its way. */
  goRound(dt, chasing) {
    const h = this.heading;
    let target = this.reef.clearDepth({
      x: this.pos.x,
      y: this.pos.y,
      vx: this.vel.x,
      vy: this.vel.y,
      z: h.z,
      radius: this.lengthPx * 0.3,
      front: chasing,
    });
    // The first step puts a fish that starts inside the rock clear of it at once; one that is in it now gets out the
    // nearest way, fast (DEC-177).
    const way = this.reef.stoneExit(this.stoneAt(h.z));
    const rate = this.time <= dt ? 100 : way !== null ? 4 : chasing ? 2.5 : 1.2;
    if (way !== null) target = way;
    if (target !== null) h.z += clamp(target - h.z, -rate * dt, rate * dt);
  }

  /** The positions of the other fish (one array, reused every frame). */
  othersPos(others) {
    // Written by index and cut at the end: emptying the array first can make V8 give up its storage.
    const list = this.scratch.others;
    let n = 0;
    for (let i = 0; i < others.length; i++) if (others[i] !== this) list[n++] = others[i].pos;
    list.length = n;
    return list;
  }

  eat(pellet, mouth, env) {
    env.eat(this, pellet);
    this.foodQueue = this.foodQueue.filter((queued) => queued !== pellet);
    this.wiggleTimer = cfg.wiggleSeconds;
    this.pulse = 1;
    const u = this.layout.unit;
    const count = this.rng.int(2, 3);
    for (let i = 0; i < count; i++) {
      this.bubbles.emit(
        mouth.x + this.rng.range(-1, 1) * u,
        mouth.y + this.rng.range(-1, 1) * u,
        u * this.rng.range(1.6, 2.6),
        this.heading.z,
      );
    }
  }

  applyTransform() {
    const swell = 1 + 0.14 * Math.sin(Math.min(1, this.pulse) * Math.PI);
    const h = this.heading;
    this.body.turn(h.yaw, h.bend, h.roll, h.z);
    this.body.place(this.pos.x, this.pos.y, this.pitch, this.faceScale, this.lengthPx, swell);
  }

  destroy() {
    this.body.destroy();
  }
}
