// Visual numbers: bubble timings, sway, decor placement. They are starting values for
// the default 480 x 320 window, in units of height / 320 (see layout.js), and are tuned by eye.
// The contents of the tank are in scenes/fishtank/game/tank.js; these are only the look and the movement.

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
    // Wandering: `share` of the new targets lie in the outer `band` of the width or of the depth.
    edges: { share: 0.45, band: 0.12 },
    // A target is kept until the fish arrives; it gives up after `slack` times the swim's time plus `extraSeconds`.
    hopGiveUp: { slack: 1.6, extraSeconds: 4 },
    verticalSpeedFraction: 0.65, // vertical speed limit, as a fraction of the swim speed
    routeTries: 8, // places it tries for one it can reach without going through the stone at the front
    wallMargin: 14, // units; the soft margin around the sides, the surface and the sand
    separationRadius: 36, // units
    chaseSeparation: 1.0, // how hard a fish chasing food keeps apart from the others (wandering uses 1.2)
    chaseSeparationFade: 20, // units from its pellet at which that push starts to fade out
    speedScale: 2 / 3, // the share of its species' `baseSpeed` that a fish swims at
    chaseSpeed: 1.4, // times the swim speed while chasing food
    chaseSpeedMax: 4, // never faster than this, even to catch a pellet that is about to land (they swim from farther off)
    eatRadius: 11, // units
    wiggleSeconds: 0.9,
    startArea: 0.6, // new fish start inside the middle part of the tank
  },
  // Feeding on the sand (DEC-197): one fish at a time. Times in seconds, lengths in units.
  peck: {
    firstWait: [3, 6], // before the first one after the start
    wait: [34, 52], // of plain swimming between two
    retrySeconds: 2, // when neither of the two lowest fish could start
    minDepth: -0.35, // a fish farther back than this is too small to be seen at it
    ahead: [14, 55], // how far in front of the fish the spot is
    sandRow: [0.15, 0.55], // where in the sand band the spot is, for the back and the front of the tank
    tip: 0.95, // radians, the head down
    lift: 5, // how far it comes up between two pecks
    count: [1, 2],
    tipSeconds: 0.8,
    peckSeconds: 1.2, // slow down and up: it touches the sand gently
    speed: 1, // times the swim speed on the way down
    arrive: 4, // near enough to the spot to begin
  },
  // The sand a peck raises (SandPuffs.js). Speeds in units a second.
  puff: {
    pool: 96, // the stingray shaking off takes five puffs at once (DEC-228)
    clouds: 12,
    grains: 9,
    colour: 0xa8854c, // darker than the floor, or the grains are not seen against it
    alpha: 0.95,
    spread: 16,
    rise: [9, 22],
    gravity: 24,
    size: [0.45, 0.95],
    seconds: [0.9, 1.5],
    cloud: { colour: 0xcdb074, radius: 7, grow: 2.3, alpha: 0.7, seconds: 1.3 },
  },
  food: {
    pelletDiameter: 3.4, // units, the size of a flake of food (an adult clownfish is 38 units long)
    sinkSeconds: 6, // from the top of the water to the sand
    swayAmplitude: 1.6, // units
    swaySpeed: 1.9, // radians per second
    maxInWater: 5, // flakes not yet eaten; a further drop does nothing (DEC-125)
  },
  // The crabs (DEC-120): scenery that walks sideways on the sand. Times in seconds, distances and speeds in units.
  crab: {
    size: 15.4, // units, the width of the shell; with the legs about 24 (DEC-198)
    sandRow: 0.16, // where its feet are in the sand band (a fraction of the band): far back, behind the stingray
    walkSeconds: [0.8, 1.6], // one burst of walking
    restSeconds: [2, 8],
    speed: [10, 16],
    keepDirection: 0.6, // the chance that a burst goes the same way as the last one
    // The crab turns round this far from the sides: the stingray's margin and `rayGap`, so it always has room to get away.
    margin: 82,
    secondCrab: 0.4, // the chance of a second crab
    scuttleSteps: 3, // a click makes it run this many bursts away from the pointer
    scuttleSeconds: 0.5,
    scuttleSpeed: 1.8, // times its walking speed
    hitPadding: 6,
    rayGap: 38, // a crab this near a low stingray scuttles off (DEC-198)
    rayLift: 24, // the stingray is low when it is not this far above where it rests
    // With the 3D rock: where its feet are in the sand in sight, and its place in the depth buffer, nearer than any
    // coral of the rock and farther than the stingray (DEC-198).
    beforeRock: { sandRow: 0.55, depth: -0.75 },
  },
  // The stingray (DEC-121, DEC-122): scenery that lies on the sand and swims up into the water and down again.
  ray: {
    length: 45, // units, the disc; with the tail about twice that (an adult clownfish is 38 units long)
    sandRow: 0.65, // where it lies in the sand in sight (`sandRowY`): in front of the crabs, above the taskbar or Dock
    margin: 44, // it turns back this far from the sides
    // With the 3D rock: its place in the depth buffer (-1 is nearest). The corals reach -0.73, so nothing of the rock
    // pokes through it; only a fish right at the front passes before it (DEC-198).
    depthBeforeRock: -0.78,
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
    // What it does besides swimming (DEC-228), after a rest. Times are seconds of plain resting and swimming.
    activityFirst: [8, 16],
    activityWait: [35, 60],
    rootShare: 0.6, // of them it noses along the sand; otherwise it digs itself in
    rootSeconds: [6, 9],
    rootSpeed: 5,
    rootPitch: 0.24, // radians, the nose down
    puffEvery: 1.2,
    digSeconds: 2.8,
    digEvery: 0.45,
    lieSeconds: [10, 16], // under the sand, only the eyes showing
    shakeSeconds: 0.5,
  },
  touch: {
    pokeSeconds: 0.5, // a click on a fish makes it wiggle this long (no label since DEC-71)
  },
  // The fish come to a click and to a resting pointer (DEC-227, pointer.js). Distances are in units.
  pointer: {
    jitter: 2, // a move this small is a hand at rest
    restSeconds: 1, // rest this long and the first fish comes
    everySeconds: 1.5, // then another this often
    staySeconds: 20, // after this long without a move they wander off
    followSpeed: 30, // how fast, a second, they can be led
    loseDistance: 90, // a pointer this far ahead of them has lost them
    callStaySeconds: 5, // called fish stay this long once all are there
    callMostSeconds: 30,
    callInset: 40, // they meet at least this far inside the water they swim in
    ring: 50, // how far from the spot a fish circles
    shyRing: 75,
    circle: 0.2, // radians a second round the spot
    arrived: 20, // this much outside its ring still counts as there
    speed: 1.5, // times the swim speed, on the way
    curiousShare: 0.6,
  },
};
