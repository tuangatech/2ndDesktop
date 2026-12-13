// How one fish is drawn: two or three MeshRope layers (tail and fins, body, and for some species an accent
// stripe) share one array of points, so each can take its own tint. A sine wave runs along the points from head to
// tail. What the fish does is Fish.js; this file only draws it.
import { Container, MeshRope, Point } from 'pixi.js';
import { ART_SCALE } from './textures.js';

export class RopeBody {
  /**
   * @param {object} species  from data/species.json
   * @param {Record<string, import('pixi.js').Texture>} textures
   */
  constructor(species, textures) {
    this.species = species;
    // The rope: points from the tail (first) to the head (last), centred on the origin, in texture pixels.
    this.ropeLength = species.artLength * ART_SCALE;
    this.ropePoints = Array.from({ length: species.ropePoints }, () => new Point(0, 0));
    const make = (frame) => new MeshRope({ texture: textures[frame], points: this.ropePoints });
    this.layers = { tail: make(species.frames.tail), body: make(species.frames.body) };
    if (species.frames.accent) this.layers.accent = make(species.frames.accent);
    this.flip = new Container();
    this.flip.addChild(...Object.values(this.layers));
    this.container = new Container();
    this.container.addChild(this.flip);
    this.container.eventMode = 'none';
  }

  setTints(tints) {
    this.layers.body.tint = tints.body;
    this.layers.tail.tint = tints.fin;
    if (this.layers.accent) this.layers.accent.tint = tints.accent;
  }

  /** Writes the rope points: a sine wave from head to tail with more swing towards the tail. */
  wave(phase, strength) {
    const { amplitude, wavelength, tailBoost } = this.species.wave;
    const n = this.ropePoints.length;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1); // 0 at the tail, 1 at the head
      const weight = 0.12 + (tailBoost - 0.12) * (1 - t) * (1 - t);
      const y =
        Math.sin(phase - ((1 - t) * Math.PI * 2) / wavelength) *
        amplitude *
        this.ropeLength *
        weight *
        strength;
      this.ropePoints[i].set((t - 0.5) * this.ropeLength, y);
    }
  }

  /**
   * @param {number} x
   * @param {number} y  the middle of the fish, in pixels of the tank
   * @param {number} pitch  the tilt on screen, in radians
   * @param {number} faceScale  1 facing right, -1 facing left, in between while turning
   * @param {number} lengthPx  the length of the fish on screen
   * @param {number} swell  1, or a little more just after a meal
   */
  place(x, y, pitch, faceScale, lengthPx, swell) {
    this.container.position.set(x, y);
    this.container.rotation = pitch;
    this.container.scale.set((lengthPx / this.ropeLength) * swell);
    this.flip.scale.x = faceScale;
  }

  destroy() {
    this.container.destroy({ children: true });
  }
}
