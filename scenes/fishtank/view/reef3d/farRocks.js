// The rocks far behind the 3D rock (DEC-123): gray, out of focus, in two distances. Painted once on a canvas at
// a quarter of the size (they are blurred anyway), so they cost one picture and nothing per frame.
import { Texture } from 'pixi.js';
import { makeRng } from '../../../../shared/rng.js';
import { noise3 } from './mesh.js';

const SHRINK = 4;

// From the farthest to the nearest. Sizes are units (the tank is 320 high); `blur` too.
const LAYERS = [
  { colour: [128, 143, 152], alpha: 0.6, blur: 1.7, tall: [52, 122], wide: [38, 70], gap: 1.9 },
  { colour: [94, 107, 116], alpha: 0.8, blur: 0.9, tall: [24, 62], wide: [28, 56], gap: 2.6 },
];

const shade = ([r, g, b], by) => `rgb(${r + by}, ${g + by}, ${b + by})`;

/** One boulder with its foot at (x, foot): a rounded, uneven outline, a lit side and hollows. */
function paintRock(g, rng, x, foot, wide, tall, colour) {
  const points = 60;
  const own = rng.range(0, 100);
  g.beginPath();
  g.moveTo(x - wide, foot);
  for (let i = 0; i <= points; i++) {
    const a = Math.PI * (1 - i / points);
    // Big lumps and a little roughness, never spikes.
    const bump = 1 + 0.24 * noise3(own + a * 2.3, 0.5, 0.5) + 0.08 * noise3(own + a * 7, 3.5, 0.5);
    g.lineTo(x + Math.cos(a) * wide * bump, foot - Math.sin(a) ** 0.55 * tall * bump);
  }
  g.lineTo(x + wide, foot);
  g.closePath();
  const fill = g.createLinearGradient(x - wide, foot - tall, x + wide * 0.5, foot);
  fill.addColorStop(0, shade(colour, 26));
  fill.addColorStop(0.55, shade(colour, 0));
  fill.addColorStop(1, shade(colour, -22));
  g.fillStyle = fill;
  g.fill();
  g.save();
  g.clip();
  for (let i = 0; i < 16; i++) {
    const px = x + rng.range(-wide, wide);
    const py = foot - rng.range(0, tall);
    const r = rng.range(0.07, 0.2) * wide;
    const flat = rng.range(0.4, 0.75);
    const turn = rng.range(-0.5, 0.5);
    // A hollow with light on the stone just under it.
    g.fillStyle = 'rgba(30, 44, 56, 0.34)';
    g.beginPath();
    g.ellipse(px, py, r, r * flat, turn, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(228, 236, 238, 0.22)';
    g.beginPath();
    g.ellipse(px, py + r * flat, r * 0.95, r * flat * 0.4, turn, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/**
 * @param {number} seed
 * @param {{width:number, sandTop:number, unit:number}} layout
 * @returns {{texture: Texture, x:number, y:number, scale:number}}  where to put it
 */
export function makeFarRocks(seed, { width, sandTop, unit }) {
  const rng = makeRng((seed ^ 0x51f15e) >>> 0);
  const u = unit / SHRINK;
  const height = 150 * unit;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width / SHRINK);
  canvas.height = Math.ceil(height / SHRINK);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const sheet = document.createElement('canvas');
  sheet.width = canvas.width;
  sheet.height = canvas.height;
  const s = sheet.getContext('2d', { willReadFrequently: true });
  const foot = canvas.height;

  for (const layer of LAYERS) {
    s.clearRect(0, 0, sheet.width, sheet.height);
    let x = rng.range(-30, 20) * u;
    while (x < canvas.width) {
      const wide = rng.range(...layer.wide) * u;
      const tall = rng.range(...layer.tall) * u;
      paintRock(s, rng, x, foot, wide, tall, layer.colour);
      // A smaller one leaning on it, so the outline is not a row of domes.
      const side = rng.range(0.5, 0.95) * (rng.next() < 0.5 ? -1 : 1);
      paintRock(
        s,
        rng,
        x + side * wide,
        foot,
        wide * 0.55,
        tall * rng.range(0.4, 0.8),
        layer.colour,
      );
      x += wide * layer.gap * rng.range(0.8, 1.35);
    }
    g.globalAlpha = layer.alpha;
    g.filter = `blur(${(layer.blur * u).toFixed(1)}px)`;
    g.drawImage(sheet, 0, 0);
  }
  // The work canvas is not needed any more: its memory goes back at once.
  sheet.width = 0;
  sheet.height = 0;
  return { texture: Texture.from(canvas), x: 0, y: sandTop + 6 * unit - height, scale: SHRINK };
}
