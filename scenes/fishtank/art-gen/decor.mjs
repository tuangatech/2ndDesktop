// The decor of the reef: two rocks, a staghorn coral, a sea fan and two weeds in natural, muted colours, and the
// grey silhouettes of the far background. Every piece stands at (0, 0) with its base on y = 0.
import { mix, rock3, seaFan2, staghorn, weedBlades, weedPlume } from './kit.mjs';

const WATER = '#1c7ba0';
const GREY = mix('#9aaab6', WATER, 0.3);
const far = (inner) => `<g opacity="0.85" style="filter:blur(3px)">${inner}</g>`;

export const decorPieces = [
  {
    name: 'rock-large',
    group: 'decor',
    note: 'Rock family',
    draw: () => rock3(0, 0, 170, 125, '#b39b84', 61),
  },
  {
    name: 'rock-small',
    group: 'decor',
    note: 'Rock family',
    draw: () => rock3(0, 0, 100, 80, '#a58f7a', 52),
  },
  {
    name: 'coral-branch',
    group: 'decor',
    note: 'Coral family',
    draw: () => staghorn(0, 0, 190, '#d29078', 45, 1),
  },
  {
    name: 'coral-fan',
    group: 'decor',
    note: 'Coral family',
    draw: () => seaFan2(0, 0, 210, '#a8647c', 62),
  },
  {
    name: 'weed-tall',
    group: 'decor',
    note: 'Weed family',
    draw: () => weedBlades(0, 0, 300, '#5d8f4e', 71),
  },
  {
    name: 'weed-short',
    group: 'decor',
    note: 'Weed family',
    draw: () => weedPlume(0, 0, 240, '#5f9a4a', 72),
  },
  {
    name: 'far-rock-a',
    group: 'far',
    note: 'grey far background',
    draw: () => far(rock3(0, 0, 300, 140, GREY, 31)),
  },
  {
    name: 'far-rock-b',
    group: 'far',
    note: 'grey far background',
    draw: () => far(rock3(0, 0, 200, 100, GREY, 33)),
  },
  {
    name: 'far-coral',
    group: 'far',
    note: 'grey far background',
    draw: () => far(staghorn(0, 0, 200, GREY, 32, 1)),
  },
  {
    name: 'far-fan',
    group: 'far',
    note: 'grey far background',
    draw: () => far(seaFan2(0, 0, 170, GREY, 35)),
  },
];
