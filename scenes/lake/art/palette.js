// The colours of the lake on a summer day at noon (step 1b). Read from the mock-up pictures (`lake-spring.png`, `lake-autumn.png`
// in this folder) and a little greener; step 2 turns each of these into a table of the season and the light (DESIGN.md 4.1 and
// 4.2), so a colour is named by what it is, not by when. No pure white and no pure black (`docs/art-style.md`).

export const SUMMER_NOON = Object.freeze({
  /** The sky: from the top of the screen to the haze at the horizon (a gradient of the picture, so it is a texture of its own). */
  skyTop: '#82b0c6',
  skyMid: '#a9cad1',
  skyLow: '#d3dfd3',
  skyHorizon: '#ece6cf',
  /** The far range, almost the colour of the haze; the near ridge, a green hill; the far forest, a muted blue-green. */
  farRange: '#adc6c6',
  nearRidge: '#8bb19b',
  farForest: ['#648d7d', '#7fa393', '#5a8070'],
  /** The water between the far shore and the banks: a flat placeholder until the water is drawn (step 1c). */
  waterFar: '#79a193',
  /** The banks: the body and the lip of lighter grass along the top edge. */
  bank: '#4f6c37',
  bankLip: '#6c8c47',
});
