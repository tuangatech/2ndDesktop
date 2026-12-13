// Visual numbers: bubble timings, sway, decor placement. They are starting values for
// the default 480 x 320 window, in units of height / 320 (see layout.js), and are tuned by eye.
// The game economy lives in scenes/fishtank/game/config.js; the server never needs these.

export const visual = {
  bubbles: {
    poolSize: 60,
    // The player's "Bubbles" choice (scene.json option `bubbles`): the share of a chain that is made. Normal is today's tank.
    levels: { normal: 1, fewer: 1 / 3, off: 0 },
    chainMin: 5,
    chainMax: 12,
    spacing: 0.12, // seconds between bubbles in a chain
    pauseMin: 4, // seconds between chains
    pauseMax: 15,
    firstPauseMax: 4, // the first chain of each source starts soon after launch
    sizeMin: 3, // diameter in units
    sizeMax: 10,
    riseMin: 22, // units per second
    riseMax: 34,
    wobbleAmplitude: [1.5, 4], // units
    wobbleSpeed: [1.6, 3.2], // radians per second
    growth: 0.2, // grows by 20% on the way up
    popSeconds: 0.3,
    alpha: 0.85,
  },
  // Light from the surface (DEC-121). The strengths are how much of the light is laid over what is there, at most.
  light: {
    sand: 0.2,
    cell: 17, // units, the size of a mesh of the net of light
    shafts: 0.11,
    shaftDepth: 0.95, // of the water above the sand: where the shafts have faded out
  },
  sand: {
    waveAmplitude: 2, // units
    lipFraction: 0.2, // height of the front sand lip, as a fraction of the sand height
    grainScale: 0.5, // tile scale in units
  },
  decor: {
    // The back row is paler and bluer than the front row: one veil of water colour over the whole row (so a back
    // coral never shows through a back rock, which per-piece transparency did).
    backHaze: 0.22,
    backTint: 0xe3f3f9,
    // Where the base of a decoration sits inside the sand band (fractions of its height).
    backBase: [0.05, 0.3],
    frontBase: [0.45, 0.85],
  },
  sway: {
    verticesY: 8,
  },
  fish: {
    turnAt: 0.18, // a fish turns round when it wants to go the other way this fast (times its swim speed)
    pitchMaxDegrees: 25, // the body tilts up when climbing and down when diving
    pitchSmoothing: 5, // per second
    acceleration: 2.2, // how fast the velocity follows the wanted velocity, in 1/second
    chaseAcceleration: 8, // `acceleration` while it chases food
    chaseMargin: 0.65, // it picks a speed that gets to a flake in this share of the fall of the flake
    hopSeconds: [4, 10], // time between new horizontal targets
    verticalSpeedFraction: 0.65, // vertical speed limit, as a fraction of the swim speed
    wallMargin: 38, // units; the soft margin around the sides, the surface and the sand
    separationRadius: 30, // units, times the size of the fish
    chaseSeparation: 1.0, // how hard a fish chasing food keeps apart from the others (wandering uses 1.2)
    chaseSeparationFade: 20, // units from its pellet at which that push starts to fade out
    drowsySpeed: 0.55,
    sizeSmoothing: 3, // per second; points are applied smoothly
    stageBlendSeconds: 2, // palette blend at a stage change
    chaseSpeed: 1.4, // times the swim speed while chasing food
    chaseSpeedMax: 3.2, // never faster than this, even to catch a pellet that is about to land
    eatRadius: 7, // units, plus 4 per size
    wiggleSeconds: 0.9,
    fadeInSeconds: 1, // a freshly hatched fish fades in
    startArea: 0.6, // new fish start inside the middle part of the tank
  },
  food: {
    pelletDiameter: 3.4, // units, the size of a flake of food (an adult clownfish is 38 units long)
    sinkSeconds: 6, // from the top of the water to the sand
    swayAmplitude: 1.6, // units
    swaySpeed: 1.9, // radians per second
    feedLoopSeconds: 2, // "Feed everyone" drops a flake this often, in scene time
  },
  eggs: {
    width: 13, // units
    hitRadius: 13,
    maxShown: 4, // eggs drawn at once; the rest wait
    hatchSeconds: 0.9,
    slots: [0.42, 0.58, 0.3, 0.7], // where on the sand they rest, as fractions of the width
  },
  // The crabs (DEC-120): scenery that walks sideways on the sand. Times in seconds, distances and speeds in units.
  crab: {
    scale: 0.9, // of the picture (about 43 units wide at 1)
    sandRow: 0.38, // where its feet are in the sand band (a fraction of the band): in front of the back decor
    walkSeconds: [0.8, 1.6], // one burst of walking
    restSeconds: [2, 8],
    speed: [10, 16],
    keepDirection: 0.6, // the chance that a burst goes the same way as the last one
    margin: 36, // the crab turns round this far from the sides
    secondCrab: 0.4, // the chance of a second crab
    scuttleSteps: 3, // a click makes it run this many bursts away from the pointer
    scuttleSeconds: 0.5,
    scuttleSpeed: 1.8, // times its walking speed
    bobUnits: 0.5, // the body rises and falls this much while it walks
    bobHz: 5,
    hitPadding: 6,
  },
  // The stingray (DEC-121, DEC-122): scenery that lies on the sand and swims up into the water and down again.
  ray: {
    length: 32, // units, the disc; with the tail about twice that (an adult clownfish is 38 units long)
    sandRow: 0.42, // where it lies in the sand band (a fraction of the band): beside the crab
    margin: 44, // it turns back this far from the sides
    lift: [10, 170], // how high above where it rests it swims, lowest and highest
    ceiling: 0.8, // but never higher than this share of the water above the sand
    aimSeconds: [2.5, 5], // how often it picks another height while it swims
    fleeLift: 60, // a click sends it at least this high
    climb: 22, // units per second, the fastest it rises or sinks
    fleeClimb: 45,
    pitchMax: 0.45, // radians, the nose up or down
    speed: 15,
    fleeSpeed: 48,
    turn: 1.5, // radians per second
    fleeTurn: 3.5,
    restSeconds: [4, 12],
    settle: 40, // it starts to slow and sink this far from where it will rest
    arrive: 4,
    fleeRoom: 70, // a click sends it at least this far
    hitPadding: 6,
  },
  touch: {
    pokeSeconds: 0.5, // a click on a fish makes it wiggle this long (no label since DEC-71)
  },
  // Fish react to the mouse pointer. Distances are in units.
  pointer: {
    noticeDistance: 120,
    movedRecentlySeconds: 2, // the pointer must have moved this recently to be noticed
    followDistance: 40, // a curious fish stops about this far away
    giveUpSeconds: 8,
    stillSeconds: 3, // a curious fish loses interest when the pointer rests this long
    cooldownSeconds: 20,
    curiousShare: 0.6,
    seekSpeed: 0.85, // times the swim speed
    fleeSpeed: 1.15,
    fleeFastBoost: 1.6, // flee speed is scaled up to this when the pointer is fast
    fastSpeed: 700, // units per second that counts as a fast pointer
    fleeClearDistance: 1.5, // a shy fish is calm again at this many times the notice distance
  },
};
