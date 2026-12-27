// The colours of the lake on a summer day at noon (step 1b). Read from the mock-up pictures (`lake-spring.png`, `lake-autumn.png`
// in this folder) and a little greener; step 2 turns each of these into a table of the season and the light (DESIGN.md 4.1 and
// 4.2), so a colour is named by what it is, not by when. No pure white and no pure black (`docs/art-style.md`).

import { mix } from '../../../shared/colour.js';
import { clamp01 } from '../../../shared/math.js';

export const SUMMER_NOON = Object.freeze({
  /** The sky: from the top of the screen to the haze at the horizon (a gradient of the picture, so it is a texture of its own). */
  skyTop: '#82b0c6',
  skyMid: '#a9cad1',
  skyLow: '#d3dfd3',
  skyHorizon: '#ece6cf',
  /** The far ranges, almost the colour of the haze; the near ridge, a green hill; the foothills, darker; the far forest, a muted blue-green. */
  paleRange: '#c1d5d3',
  farRange: '#adc6c6',
  nearRidge: '#8bb19b',
  foothills: '#79a08b',
  farForest: ['#648d7d', '#7fa393', '#5a8070'],
  /** The pale rounded trees among the far spruces. */
  farTufts: ['#a9bf86', '#c4c08c', '#9db88a'],
  /** The hazy leafy trees among the far spruces: yellow-green, tan, light green. */
  farLeafy: ['#9cbd82', '#b8b985', '#8fb686', '#a7c18c'],
  /** The water between the far shore and the banks: the water's own colour under the reflection (step 1c). */
  waterFar: '#79a193',
  /** The deeper water laid over the reflection, more toward the viewer. */
  waterDeep: '#4d8587',
  /** The banks: the body and the lip of lighter grass along the top edge, of the front bank and of the mound behind it. */
  bank: '#4f6c37',
  bankBack: '#61814a',
  bankBackLip: '#7f9c55',
  bankLip: '#6c8c47',
});

/**
 * The leafy trees on a summer day (steps 1d and 1e: the maples, the dogwood, the birch and the ginkgo). `mass` is the darker body behind the leaves, `leaves` five tones
 * from the darkest to the lightest (the light comes from the upper left of the picture), `bark` the trunk, its shade and its
 * lit side.
 */
export const SUMMER_TREES = Object.freeze({
  sugar: {
    mass: '#26532f',
    leaves: ['#2f6a38', '#3f7e43', '#55954b', '#70ad58', '#8cc263'],
  },
  red: {
    mass: '#1d4a33',
    leaves: ['#245c3d', '#2f7048', '#3f8654', '#559c5f', '#6fb26b'],
  },
  dogwood: {
    mass: '#244a2a',
    leaves: ['#2a5a33', '#376b3c', '#46804a', '#589654', '#6bab61'],
  },
  birch: {
    leaves: ['#4f8238', '#699b43', '#85b44e', '#a1cb5c', '#bddf71'],
    bark: { body: '#e4e0d4', shade: '#c8c3b4', light: '#f4f1e8', line: '#2d2824' },
  },
  ginkgo: {
    leaves: ['#4d8a34', '#63a03d', '#7cb648', '#97ca56', '#b3dc6a'],
  },
  /** An evergreen shrub (holly, laurel): the same dark greens in every season. */
  shrub: {
    mass: '#183d2c',
    leaves: ['#1f4f38', '#2a6044', '#357550', '#438a5c', '#58a06e'],
  },
  bark: { body: '#5a4636', shade: '#42332a', light: '#7a6350', line: '#3a2d25' },
});

/** The conifers (step 1f): a spruce is dark or light (the light ones stand farther back), a pine has reddish bark. */
export const CONIFER_COLOURS = Object.freeze({
  dark: { body: '#235a41', lit: '#2d6b4d', shade: '#173f2e', hi: '#4a8a60' },
  light: { body: '#58966b', lit: '#6aaa7b', shade: '#437a58', hi: '#8cc496' },
  trunk: '#4a3326',
  pine: {
    pad: '#2c6347',
    top: '#3f7e58',
    shade: '#1f4a35',
    hi: '#5c9a68',
    trunk: '#6a3b30',
    trunkLit: '#8a5645',
    bark: '#4a2a22',
  },
});

/**
 * The colours of the sky gradient (top, then the haze at the horizon) in each of the five lights `shared/sky.js` blends: the day
 * is the summer noon above, the rest are read from `lake-night.png`, `lake-autumn.png` and `lake-winter.png`.
 */
export const LAKE_SKY = Object.freeze({
  day: [SUMMER_NOON.skyTop, SUMMER_NOON.skyHorizon],
  golden: ['#7b8fbd', '#f2b088'],
  night: ['#0c1530', '#2d3d63'],
  grey: ['#9aa7ad', '#d5d7cf'],
  storm: ['#65727b', '#98a1a3'],
});

/**
 * What the grade multiplies into every layer below the sky (white is no change), in each light. The night is deeper than the
 * farm house's, so a tree is nearly black against a sky that is still blue.
 */
export const LAKE_GRADE = Object.freeze({
  night: '#46548a',
  golden: '#ffd5a6',
  cloud: '#d4dadc',
  storm: '#bcc3c8',
  dim: '#4a4f5c',
});

// ---- The year (step 2c): the leafy trees in their young spring leaves and in their autumn colour, read from `trees.png` ----
// A tree's leaves are one of three sets, mixed by a number `c` from 0 to 2: 0 young spring leaves, 1 a summer's (`SUMMER_TREES`),
// 2 autumn colour. Each set is five tones from the darkest to the lightest, and a darker `mass` behind the leaves where the
// species has one (the maples and the dogwood).
const SPRING_TREES = Object.freeze({
  sugar: { mass: '#3c6a2c', leaves: ['#4c7633', '#69983d', '#8cb948', '#afd05d', '#d4e784'] },
  red: { mass: '#4a5a2c', leaves: ['#566b31', '#8e8e3f', '#abab47', '#bdcb5d', '#dde382'] },
  dogwood: { mass: '#2e5236', leaves: ['#38603a', '#568543', '#6b9d49', '#8cb758', '#b2d174'] },
  birch: { leaves: ['#82a842', '#a6c650', '#a8c756', '#c5da6a', '#e1eb95'] },
  ginkgo: { leaves: ['#6b7a3f', '#80ab42', '#98c34a', '#bbdb60', '#d5e887'] },
});
const AUTUMN_RAW = {
  sugar: { mass: '#7a3314', leaves: ['#b04a1a', '#d2791f', '#e09a22', '#eeb02a', '#fdc95a'] },
  red: { mass: '#4a0f1c', leaves: ['#5a101c', '#98203a', '#bd2f2c', '#d73f31', '#f2704a'] },
  dogwood: { mass: '#4a1830', leaves: ['#601f3a', '#852c45', '#aa4050', '#cf4a45', '#e0705f'] },
  birch: { leaves: ['#ae8a22', '#d2aa2c', '#d7b031', '#ecc841', '#fce380'] },
  ginkgo: { leaves: ['#a17b14', '#cea921', '#ebbe1a', '#fcd830', '#fde870'] },
};

/**
 * The autumn colours a little lighter and softer (the owner, 2026-12-24: "too red and too orange"): each tone is mixed part of the
 * way toward a pale warm yellow, the darker mass behind the leaves less than the leaves.
 */
const AUTUMN_PALE = '#f3dfa8';
const AUTUMN_SOFTEN = 0.3;
const AUTUMN_TREES = Object.freeze(
  Object.fromEntries(
    Object.entries(AUTUMN_RAW).map(([species, set]) => [
      species,
      {
        ...(set.mass ? { mass: mix(set.mass, AUTUMN_PALE, AUTUMN_SOFTEN * 0.7) } : {}),
        leaves: set.leaves.map((c) => mix(c, AUTUMN_PALE, AUTUMN_SOFTEN)),
      },
    ]),
  ),
);

/**
 * What the season multiplies into a tree's leaves and needles (white is no change), for the trees that stood too green (the
 * owner, 2026-12-24): the evergreens in winter; in spring every tree a little and some of them more.
 */
export const TREE_TONES = Object.freeze({
  winter: '#aea6b0',
  spring: '#e8e2e8',
  springDeep: '#c0bac4',
});

/**
 * The leaf colours of a species at `c`: 0 young spring leaves, 1 summer, 2 autumn, mixed between (so a tree's colour moves
 * smoothly with the days).
 * @returns {{leaves: string[], mass?: string}}
 */
export function treeColours(species, c) {
  if (!SPRING_TREES[species]) return SUMMER_TREES[species]; // an evergreen: one look all year
  const [a, b, t] =
    c <= 1
      ? [SPRING_TREES[species], SUMMER_TREES[species], clamp01(c)]
      : [SUMMER_TREES[species], AUTUMN_TREES[species], clamp01(c - 1)];
  const out = { leaves: a.leaves.map((colour, i) => mix(colour, b.leaves[i], t)) };
  if (a.mass) out.mass = mix(a.mass, b.mass, t);
  return out;
}

/**
 * The land's colours through the year: the banks' grass (green, then straw in autumn, then dull in winter) and the pale trees of
 * the far forest (young, summer, autumn colours, then bare). `grow` 0 (winter) to 1 (growing), `turn` 0 to 1 (autumn), `leaf`
 * 0 (bare) to 1, `c` the leaves' colour as in `treeColours`.
 */
export function landColours({ grow, turn, leaf, c, snow = 0 }) {
  const grass = (summer, autumn, winter) => mix(winter, mix(summer, autumn, turn), grow);
  // a pale far tree: young and light in spring, its summer colour, an autumn tone, bare (a muted brown-grey) without leaves
  const far = (summer, autumn, bare) => {
    const coloured =
      c <= 1
        ? mix(mix(summer, '#d4e48e', 0.45), summer, clamp01(c))
        : mix(summer, autumn, clamp01(c - 1));
    return mix(mix(bare, SUMMER_NOON.foothills, 0.4), coloured, clamp01(leaf * 1.4));
  };
  // snow lies on the banks and the low hills; the far trees and the ranges keep more of their own colour
  const white = (colour, amount, to = SNOW.white) => mix(colour, to, clamp01(snow) * amount);
  return {
    bank: white(grass(SUMMER_NOON.bank, '#7d6c38', '#6b6a4b'), 0.94),
    bankLip: white(grass(SUMMER_NOON.bankLip, '#9a8545', '#85805a'), 0.96, SNOW.bright),
    bankBack: white(grass(SUMMER_NOON.bankBack, '#8c7a42', '#7a7757'), 0.92),
    bankBackLip: white(grass(SUMMER_NOON.bankBackLip, '#a8924c', '#928c66'), 0.95, SNOW.bright),
    paleRange: white(SUMMER_NOON.paleRange, 0.3, SNOW.shade),
    farRange: white(SUMMER_NOON.farRange, 0.3, SNOW.shade),
    nearRidge: white(SUMMER_NOON.nearRidge, 0.7, SNOW.shade),
    foothills: white(SUMMER_NOON.foothills, 0.78, SNOW.shade),
    farForest: SUMMER_NOON.farForest.map((tone) => white(tone, 0.3, SNOW.shade)),
    farLeafy: SUMMER_NOON.farLeafy.map((tone, i) =>
      white(far(tone, AUTUMN_FAR[i], BARE_FAR[i]), 0.35, SNOW.shade),
    ),
    farTufts: SUMMER_NOON.farTufts.map((tone, i) =>
      white(far(tone, AUTUMN_FAR[i], BARE_FAR[i]), 0.35, SNOW.shade),
    ),
    snowCap: SNOW.cap,
    litter: mix(LITTER_DULL, LITTER_FRESH, clamp01(turn)),
  };
}
/** The snow: the white of a bank, the brighter lip of it, the blue-white of a hill under it and the cap on a peak (read from `lake-winter.png`). */
export const SNOW = Object.freeze({
  white: '#e6eef2',
  bright: '#f4f9fb',
  shade: '#d3e1e7',
  cap: '#eef4f7',
  ice: '#e9f2f6',
  iceEdge: '#c9dde6',
  floe: '#f2f8fa',
});
/** The colour a fallen leaf is tinted: fresh (autumn) and dull (winter). */
const LITTER_FRESH = '#ffffff';
const LITTER_DULL = '#b49a7c';
/** The fallen leaves' own colours: ochre, rust, crimson, yellow (`lake-autumn.png`). */
export const LITTER_COLOURS = Object.freeze(
  ['#d9a03a', '#bd5d26', '#a53a36', '#e6c14a'].map((c) => mix(c, '#f3dfa8', 0.2)),
);
const AUTUMN_FAR = ['#e0a04a', '#d9784a', '#e6b84e', '#c4506a'].map((c) =>
  mix(c, AUTUMN_PALE, 0.25),
);
const BARE_FAR = ['#8d8a72', '#8a8470', '#7d8470', '#948a74'];

/**
 * The colour of the tufts along the banks: `grass` and `tall` are green, then straw, then dull; a reed is green in summer and
 * straw from autumn through the winter. `grow` 0 (winter) to 1, `turn` 0 to 1 as in `landColours`.
 */
export function tuftColour(kind, { grow, turn }) {
  if (kind === 'reed') return mix('#c9b068', mix('#86a557', '#c9b068', turn), grow);
  const summer = kind === 'tall' ? '#7fa24c' : '#74a04b';
  return mix('#a89d70', mix(summer, '#c4aa5c', turn), grow);
}
