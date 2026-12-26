// How a four-legged animal walks (scenes/farmhouse/DESIGN.md rule R21, DEC-65 and DEC-66). One pure module for every
// animal: a rig (the legs of a kind: where the hips are, how long the two pieces of a leg are, how long a stride is) and a
// few functions that turn the phase of the walk into the angles of the two joints of each leg. A new animal (a goat, a
// dog) is a new entry in `RIGS` and its 3D shape (animal3d/); nothing else changes.
//
// The rules of a natural walk that this module keeps:
//  - the feet do not slide: the phase is the ground covered divided by the stride (`advancePhase`), and a foot that is on
//    the ground moves back against the body by exactly as much as the body goes forward, so it stays where it was put;
//  - the four legs take turns in the order of a real walk (near hind, near fore, far hind, far fore, a quarter of a cycle
//    apart), and at least two feet are on the ground at any moment (a foot is down for more than half a cycle);
//  - a foot lifts and swings forward in an arc and comes down; each leg is two pieces (the upper leg and the lower leg)
//    that bend at a knee, which points forward on a fore leg and back on a hind leg, as on a horse or a cow;
//  - the body is lowered until every foot can reach the ground, so the animal never floats: when it walks it sinks a little
//    (the legs bend), and when its head goes down to graze its body does not lift a foot off the ground.
// Everything is a function of its arguments: the module keeps nothing from one frame to the next. Positions are in the
// animal's own space, as the pictures are: the origin is on the ground at the middle of the hooves, y goes down (so a hip
// is at a negative y), and the nose points to +x.

/**
 * @typedef {object} Leg
 * @property {string} id
 * @property {'far'|'near'} layer  which side of the body (drawn behind or in front of it)
 * @property {number} x            the hip's x
 * @property {1|-1} bend           1: the knee points forward (a fore leg); -1: it points back (a hind leg's hock)
 * @property {number} offset       where in the cycle this leg is, 0 to 1 (a walk is 0, 0.25, 0.5 and 0.75)
 * @property {number} width        the width of the upper leg
 */

/**
 * @typedef {object} Rig
 * @property {number} hipRest   the height of the hips above the ground when the animal stands
 * @property {number} stride    the ground covered in one cycle of the walk (a leg back where it began)
 * @property {number} stance    the share of the cycle a foot is on the ground (0.5 to 1)
 * @property {number} lift      how high a foot comes off the ground at the middle of its swing
 * @property {number} thigh     the length of the upper leg
 * @property {number} shin      the length of the lower leg
 * @property {number} pivot     the x that the body tips about when the head goes down
 * @property {Leg[]} legs
 */

/**
 * How much longer the legs of a horse are than in the first drawing (hips at 38 units): the owner asked for longer legs and a
 * somewhat taller horse. The flat art lifted the whole horse by this much, so the body stayed on its legs; the scene still counts it in the
 * horse's height.
 */
export const HORSE_LIFT = 12;

const SPEC = {
  horse: {
    hipRest: 38 + HORSE_LIFT,
    stride: 44,
    stance: 0.64,
    lift: 6.5,
    pivot: 5,
    width: [9, 8],
    hips: { nearHind: -25.5, nearFore: 36.5, farHind: -34, farFore: 26 },
  },
  cow: {
    hipRest: 40,
    stride: 36,
    stance: 0.66,
    lift: 5.5,
    pivot: 5,
    width: [10, 9],
    hips: { nearHind: -25, nearFore: 35, farHind: -33.5, farFore: 28.5 },
  },
  sheep: {
    hipRest: 22,
    stride: 26,
    stance: 0.66,
    lift: 3.5,
    pivot: 4,
    width: [5, 5],
    hips: { nearHind: -7.5, nearFore: 21.5, farHind: -15.5, farFore: 14.5 },
  },
  // The 3D horse (DEC-135): a horse's own proportions instead of the flat drawing's. The legs pivot high in the body (the
  // shoulder and the hip joint), so a leg swings like a pendulum from there; the fore and hind legs differ (the fore stands
  // straight as a column, the hind is angled at the hock with the foot under the point of the buttock); the near and far
  // legs share their x, as on a real horse, because the 3D body shows which is in front. A slow walk takes long strides
  // (about two thirds of the body), the body rides up over a straight stance leg and down between them (`vault`), and a
  // hoof folds back at the fetlock in its swing (`fetlock`).
  horse3d: {
    hipRest: 62,
    stride: 54,
    stance: 0.63,
    lift: 9,
    pivot: 0,
    width: [9, 8],
    hips: { nearHind: -37, nearFore: 31, farHind: -37, farFore: 31 },
    vault: true,
    early: true,
    fetlock: { height: 10, flex: 1.5 },
    // `hip` the height of the joint the leg swings from, `thigh` the share of the upper piece (to the knee or the hock),
    // `foot` where the hoof stands against the hip at rest, `slack` how straight the leg is at its longest (1 is locked),
    // `flex` how far the hoof folds back at the fetlock in the swing, and `ahead` a leg whose hoof starts forward as soon as
    // it leaves the ground (the fore leg reaches out rather than folding up behind, DEC-135).
    fore: { hip: 62, thigh: 0.58, lift: 6.5, foot: 0, slack: 0.997, flex: 0.7, ahead: true },
    hind: { hip: 66, thigh: 0.57, lift: 7, foot: -3, slack: 0.99, flex: 1.2 },
  },
  // The 3D cow (DEC-137): the same kind of walk as the 3D horse, on a cow's legs. They are shorter for the body and thicker,
  // the fore legs straight under the withers and the hind legs angled at the hock under the hip bones; a cow walks with
  // shorter steps than a horse, keeps its hooves low (it shuffles more than it lifts), keeps three hooves down a little
  // longer, and its hoof folds less at the fetlock in the swing.
  cow3d: {
    hipRest: 60,
    stride: 46,
    stance: 0.66,
    lift: 6,
    pivot: 0,
    width: [10, 9],
    hips: { nearHind: -38, nearFore: 30, farHind: -38, farFore: 30 },
    vault: true,
    early: true,
    fetlock: { height: 8, flex: 0.9 },
    fore: { hip: 60, thigh: 0.6, lift: 5, foot: 0, slack: 0.996, flex: 0.5, ahead: true },
    hind: { hip: 64, thigh: 0.56, lift: 5.5, foot: -2, slack: 0.99, flex: 0.8 },
  },
  // The 3D sheep (DEC-142): the same kind of walk on a sheep's thin legs, under a body of wool. A sheep takes short quick
  // steps (its stride is about half its body) and picks its hooves up neatly; the fore legs stand straight under the chest,
  // the hind legs angled at the hock. It also lies down (`lie`): the body comes down to the ground on folded legs, the
  // fore end first (it kneels), and it gets up hind end first.
  sheep3d: {
    hipRest: 30,
    stride: 30,
    stance: 0.64,
    lift: 4.5,
    pivot: 0,
    width: [5, 5],
    hips: { nearHind: -21, nearFore: 18, farHind: -21, farFore: 18 },
    vault: true,
    early: true,
    fetlock: { height: 4, flex: 0.8 },
    fore: { hip: 30, thigh: 0.55, lift: 4, foot: 0, slack: 0.996, flex: 0.6, ahead: true },
    hind: { hip: 32, thigh: 0.52, lift: 4.5, foot: -1.5, slack: 0.99, flex: 0.8 },
    // How far the body comes down to lie (the belly on the ground), and where each fetlock is then against its hip: the
    // fore cannon folded back under the knee, the hind one forward under the belly with the hock behind; `curl` how far a
    // fore hoof folds on past its cannon, its sole turned up.
    lie: { drop: 16, fore: [3.5, 3.4], hind: [-1, 2.8], curl: 1.3 },
  },
};

/** The legs of a real walk: the near hind first, the near fore a quarter of a cycle later, then the far hind and far fore. */
const ORDER = { nearHind: 0, nearFore: 0.25, farHind: 0.5, farFore: 0.75 };

/** The reach of a leg is a little more than the height of the hip, so that a standing leg is almost straight. */
const REACH = 1 / 0.98;
/** How much of a leg's length is used when it is stretched to reach (the rest is slack so that the knee never locks). */
const SLACK = 0.985;

function makeRig(kind) {
  const s = SPEC[kind];
  const length = s.hipRest * REACH;
  const legs = Object.entries(s.hips).map(([id, x]) => {
    const fore = id.endsWith('Fore');
    const near = id.startsWith('near');
    const leg = {
      id,
      layer: near ? 'near' : 'far',
      x,
      bend: fore ? 1 : -1,
      offset: ORDER[id],
      width: near ? s.width[0] : s.width[1],
    };
    // A rig whose fore and hind legs differ gives each leg its own numbers; the others share the rig's.
    const own = fore ? s.fore : s.hind;
    if (own) {
      // As long as the leg is at its longest when the body stands at rest (with a fetlock, the leg to the fetlock is; the
      // hoof below it stands upright).
      const below = s.fetlock?.height ?? 0;
      const full = (own.hip - below) / own.slack + below;
      Object.assign(leg, {
        hipY: own.hip,
        thigh: full * own.thigh,
        shin: full * (1 - own.thigh),
        lift: own.lift,
        foot: own.foot,
        slack: own.slack,
        flex: own.flex,
        ahead: own.ahead ?? false,
      });
    }
    return Object.freeze(leg);
  });
  return Object.freeze({
    kind,
    hipRest: s.hipRest,
    stride: s.stride,
    stance: s.stance,
    lift: s.lift,
    pivot: s.pivot,
    vault: s.vault ?? false,
    early: s.early ?? false,
    fetlock: s.fetlock ?? null,
    lie: s.lie ?? null,
    // The upper leg is a little shorter than the lower one, as on a horse.
    thigh: length * 0.46,
    shin: length * 0.54,
    legs: Object.freeze(legs),
  });
}

/** The rigs of the kinds of animal in the scene. */
export const RIGS = Object.freeze({
  horse: makeRig('horse'),
  cow: makeRig('cow'),
  sheep: makeRig('sheep'),
  horse3d: makeRig('horse3d'),
  cow3d: makeRig('cow3d'),
  sheep3d: makeRig('sheep3d'),
});

/** The full length of a leg, from the hip to the sole of the foot. */
export const legLength = (rig) => rig.thigh + rig.shin;

const smooth = (t) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};

/**
 * The phase of the walk (0 to 1, one full cycle) after the animal has covered `ground` more of the ground (in its own
 * size). The feet keep up with the body because the phase follows the ground, not the clock.
 */
export function advancePhase(phase, ground, rig) {
  const next = (phase + ground / rig.stride) % 1;
  return next < 0 ? next + 1 : next;
}

/**
 * Where a leg's foot is against its hip: `x` along the body (positive forward) and `lift` above the ground. On the ground
 * it goes back at the speed of the ground, so it stays put; in the air it swings forward, rising and falling.
 * @returns {{x: number, lift: number, onGround: boolean}}
 */
export function footAt(rig, leg, phase) {
  const u = (((phase + leg.offset) % 1) + 1) % 1;
  const reach = rig.stride * rig.stance * 0.5; // half the length of the step the foot takes on the ground
  if (u < rig.stance) {
    return { x: reach - (u / rig.stance) * 2 * reach, lift: 0, onGround: true };
  }
  const s = (u - rig.stance) / (1 - rig.stance);
  // A real hoof is picked up quickly and then reaches forward to land: with `early` the highest point comes at about two
  // fifths of the swing instead of half way.
  const arc = rig.early && !leg.ahead ? Math.sin(Math.PI * s ** 0.75) : Math.sin(Math.PI * s);
  const forward = leg.ahead ? 1 - (1 - smooth(s)) ** 1.6 : smooth(s);
  return {
    x: -reach + 2 * reach * forward,
    lift: (leg.lift ?? rig.lift) * arc,
    onGround: false,
    swingAt: s,
  };
}

/**
 * The two joint angles of a leg that puts its foot at a place, as rotations for a drawing (positive turns clockwise on the
 * screen, y down, and a leg hangs straight down at 0): `thigh` turns the whole leg at the hip, `shin` turns the lower leg
 * at the knee, against the upper one. A target out of reach is taken as far as the leg will go.
 * @param {Rig} rig
 * @param {Leg} leg
 * @param {[number, number]} hip   the hip, in the animal's space
 * @param {[number, number]} foot  where the foot should be
 * @returns {{thigh: number, shin: number, knee: [number, number], foot: [number, number], stretched: boolean}}
 */
export function solveLeg(rig, leg, hip, foot) {
  const a = leg.thigh ?? rig.thigh;
  const b = leg.shin ?? rig.shin;
  const dx = foot[0] - hip[0];
  const dy = foot[1] - hip[1];
  const wanted = Math.hypot(dx, dy);
  const d = Math.max(Math.abs(a - b) + 1e-3, Math.min(a + b - 1e-3, wanted));
  const toFoot = Math.atan2(dx, dy); // from straight down, towards +x
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const A = Math.acos(Math.max(-1, Math.min(1, cosA)));
  const t1 = toFoot + leg.bend * A;
  const knee = [hip[0] + a * Math.sin(t1), hip[1] + a * Math.cos(t1)];
  // Where the foot really ends up (the target, or as near as the leg reaches along the same line).
  const end = [hip[0] + (dx / (wanted || 1)) * d, hip[1] + (dy / (wanted || 1)) * d];
  const t2 = Math.atan2(end[0] - knee[0], end[1] - knee[1]);
  return { thigh: -t1, shin: -t2 + t1, knee, foot: end, stretched: wanted >= a + b - 1e-3 };
}

/** Where a joint ends up from the two rotations of `solveLeg` (the reverse of it; for the tests and the sprites' check). */
export function legEnds(rig, hip, thigh, shin, leg = {}) {
  const a = leg.thigh ?? rig.thigh;
  const b = leg.shin ?? rig.shin;
  const t1 = -thigh;
  const t2 = -(thigh + shin);
  const knee = [hip[0] + a * Math.sin(t1), hip[1] + a * Math.cos(t1)];
  return { knee, foot: [knee[0] + b * Math.sin(t2), knee[1] + b * Math.cos(t2)] };
}

/**
 * How far a hoof is folded back at the fetlock (radians, positive folds it back): only in the swing, most just after it
 * leaves the ground, and flat again before it lands. 0 for a rig without a fetlock.
 */
export function fetlockAt(rig, step, leg = {}) {
  if (!rig.fetlock || step.onGround) return 0;
  return (leg.flex ?? rig.fetlock.flex) * Math.sin(Math.PI * step.swingAt ** 0.6) ** 2;
}

/**
 * Everything the picture of an animal needs for one frame: how far its body is lowered, and the hip, knee and foot and the
 * rotations of each leg.
 * @param {Rig} rig
 * @param {object} state
 * @param {number} state.phase  the walk's phase, 0 to 1
 * @param {number} state.swing  how much it walks, 0 (stands) to 1 (walks): ramp it, so that nothing steps
 * @param {number} state.tilt   how far the body tips forward (head down), in radians
 * @param {number} [state.lie]  how far it has lain down, 0 (stands) to 1 (lies), for a rig that lies (`rig.lie`)
 * @returns {{drop: number, bob: number, tilt: number, legs: {id: string, layer: string, hip: [number, number],
 *   knee: [number, number], foot: [number, number], thigh: number, shin: number, onGround: boolean}[]}}
 */
export function poseAt(rig, { phase, swing, tilt, lie = 0 }) {
  if (rig.vault) return vaultAt(rig, { phase, swing, tilt, lie: rig.lie ? lie : 0 });
  const length = legLength(rig) * SLACK;
  const px = rig.pivot;
  const py = -rig.hipRest;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  // The hips where the tipped body puts them (the body turns about the pivot).
  const hips = rig.legs.map((leg) => {
    const rx = leg.x - px;
    return [px + rx * cos, py + rx * sin];
  });
  // Lower the body until every foot can reach the ground from its hip, a step ahead and a step behind.
  const half = rig.stride * rig.stance * 0.5 * swing;
  const reachY = Math.sqrt(Math.max(0, length * length - half * half));
  let drop = 0;
  for (const hip of hips) drop = Math.max(drop, -hip[1] - reachY);
  // A little rise and fall twice in a cycle: the body is highest when the legs pass under it.
  const bob = swing * rig.lift * 0.12 * (Math.cos(4 * Math.PI * phase) - 1) * 0.5;
  const legs = rig.legs.map((leg, i) => {
    const hip = [hips[i][0], hips[i][1] + drop + bob];
    const step = footAt(rig, leg, phase);
    const foot = [hip[0] + step.x * swing, -step.lift * swing];
    const joints = solveLeg(rig, leg, hip, foot);
    return {
      id: leg.id,
      layer: leg.layer,
      hip,
      knee: joints.knee,
      foot: joints.foot,
      thigh: joints.thigh,
      shin: joints.shin,
      onGround: step.onGround,
    };
  });
  return { drop: drop + bob, bob, tilt, legs };
}

/**
 * `poseAt` for a rig that vaults over its legs (the 3D horse, DEC-135): instead of sinking by a fixed amount while it walks,
 * the body is as high as its legs allow at this moment. The fore and the hind end are worked out apart, each as low as its
 * most stretched leg needs (a leg in the air needs less, by its lift, so nothing jumps when a hoof lands), and the body
 * tips between them. A stance leg is then almost straight, the withers rise over it and fall between the steps, and the
 * back rocks a little from end to end, as on a walking horse.
 * @param {Rig} rig
 * @param {{phase: number, swing: number, tilt: number}} state
 */
/** How much of the difference between the fore and the hind end the back follows. */
const ROCK = 0.4;

/**
 * How far the fore and the hind end have gone down, from how far the animal has lain (0 to 1): the fore end first (it kneels)
 * and the hind end after; getting up runs the same way back, so the hind end comes up first and the fore end last.
 * @param {number} lie
 */
export const lieEnds = (lie) => ({ fore: smooth(lie / 0.6), hind: smooth((lie - 0.4) / 0.6) });

function vaultAt(rig, { phase, swing, tilt, lie = 0 }) {
  const px = rig.pivot;
  const py = -rig.hipRest;
  const place = (angle) => {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return rig.legs.map((leg) => {
      const rx = leg.x - px;
      const ry = -leg.hipY - py;
      return [px + rx * cos - ry * sin, py + rx * sin + ry * cos];
    });
  };
  const steps = rig.legs.map((leg) => footAt(rig, leg, phase));
  // The leg is solved down to the fetlock; the hoof below it stands upright while it carries weight.
  const below = rig.fetlock?.height ?? 0;
  const reachOf = (leg) => (leg.thigh + leg.shin - below) * leg.slack;
  // How far each end must come down for its legs to reach their fetlocks.
  const ends = { fore: { need: -Infinity, x: 0 }, hind: { need: -Infinity, x: 0 } };
  place(tilt).forEach((hip, i) => {
    const leg = rig.legs[i];
    const step = steps[i];
    const dx = step.x * swing + leg.foot;
    const l = reachOf(leg);
    const need = -hip[1] - step.lift * swing - below - Math.sqrt(Math.max(0, l * l - dx * dx));
    const end = leg.bend > 0 ? ends.fore : ends.hind;
    end.need = Math.max(end.need, need);
    end.x = hip[0];
  });
  // The back tips only part of the way (a horse's back is stiff); the end that is then higher than its legs need comes down
  // a little more and its legs bend for it.
  const lean = (ROCK * (ends.fore.need - ends.hind.need)) / (ends.fore.x - ends.hind.x);
  const drop = Math.max(
    ends.fore.need - (ends.fore.x - px) * lean,
    ends.hind.need - (ends.hind.x - px) * lean,
  );
  let angle = tilt + Math.atan(lean);
  let down = drop;
  // Lying down: each end comes down by its share of the drop, and the back tips between them.
  const lying = lieEnds(lie);
  if (lie > 0) {
    const fore = rig.lie.drop * lying.fore;
    const hind = rig.lie.drop * lying.hind;
    const span = ends.fore.x - ends.hind.x;
    angle += Math.atan((fore - hind) / span);
    down += hind + ((fore - hind) * (px - ends.hind.x)) / span;
  }
  const hips = place(angle);
  const legs = rig.legs.map((leg, i) => {
    const step = steps[i];
    const hip = [hips[i][0], hips[i][1] + down];
    const sole = [hip[0] + step.x * swing + leg.foot, -step.lift * swing];
    let fetlockTo = [sole[0], sole[1] - below];
    // How far this leg has folded to lie: its fetlock goes from under it to where it lies against the hip (it stays put
    // at first, while the knee bends, then slides in).
    const fold = lie > 0 ? (leg.bend > 0 ? lying.fore : lying.hind) : 0;
    if (fold > 0) {
      const [dx, up] = leg.bend > 0 ? rig.lie.fore : rig.lie.hind;
      const f = smooth((fold - 0.2) / 0.8);
      // It comes down to its lying height as the hoof turns over (below), and is lifted a little while the hoof turns, so
      // the toe never goes into the ground.
      const over = smooth((fold - 0.45) / 0.5);
      fetlockTo = [
        fetlockTo[0] + (hip[0] + dx - fetlockTo[0]) * f,
        fetlockTo[1] + (-up - fetlockTo[1]) * over - below * Math.sin(Math.PI * over),
      ];
    }
    const cannon = { ...leg, shin: leg.shin - below };
    const joints = solveLeg(rig, cannon, hip, fetlockTo);
    // The way the hoof hangs from the fetlock (0 is straight down): upright on the ground; in the air it follows the
    // cannon and folds back, and is upright again as it lands; folded under a lying body it lies along the cannon.
    const along = joints.thigh + joints.shin;
    const air = step.onGround ? 0 : Math.sin(Math.PI * step.swingAt) ** 0.5 * swing;
    const stood = air * along + fetlockAt(rig, step, leg) * swing;
    const curl = leg.bend > 0 ? (rig.lie?.curl ?? 0) : 0;
    // (It turns only once the cannon has folded back: before, the toe would dig into the ground.)
    const hoof = stood + (along + curl - stood) * smooth((fold - 0.45) / 0.5);
    const fetlock = joints.foot;
    return {
      id: leg.id,
      layer: leg.layer,
      hip,
      knee: joints.knee,
      foot: [fetlock[0] - below * Math.sin(hoof), fetlock[1] + below * Math.cos(hoof)],
      fetlock,
      thigh: joints.thigh,
      shin: joints.shin,
      hoof: hoof - along,
      onGround: step.onGround,
    };
  });
  return { drop: down, bob: 0, tilt: angle, legs };
}
