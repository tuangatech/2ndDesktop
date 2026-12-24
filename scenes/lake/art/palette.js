// The colours of the lake on a summer day at noon (step 1b). Read from the mock-up pictures (`lake-spring.png`, `lake-autumn.png`
// in this folder) and a little greener; step 2 turns each of these into a table of the season and the light (DESIGN.md 4.1 and
// 4.2), so a colour is named by what it is, not by when. No pure white and no pure black (`docs/art-style.md`).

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
  bark: { body: '#5a4636', shade: '#42332a', light: '#7a6350', line: '#3a2d25' },
});

/** The conifers (step 1f): a spruce is dark or light (the light ones stand farther back), a pine has reddish bark. */
export const CONIFER_COLOURS = Object.freeze({
  dark: { body: '#235a41', lit: '#2d6b4d' },
  light: { body: '#58966b', lit: '#6aaa7b' },
  trunk: '#4a3326',
  pine: { pad: '#2c6347', top: '#3f7e58', trunk: '#6a3b30', trunkLit: '#8a5645' },
});

/**
 * The colours of the sky gradient (top, then the haze at the horizon) in each of the five lights `shared/sky.js` blends: the day
 * is the summer noon above, the rest are read from `lake-night.png`, `lake-autumn.png` and `lake-winter.png`.
 */
export const LAKE_SKY = Object.freeze({
  day: [SUMMER_NOON.skyTop, SUMMER_NOON.skyHorizon],
  golden: ['#8da4c6', '#f2c49a'],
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
