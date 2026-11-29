// Where things stand in the shop street's design space (a first concept: the art only, no scene yet). The street is one
// picture 2400 x 1300, painted from pure modules that return lists of drawing operations (art/draw.js, the same
// operations as the farm house: docs/scenes/shopstreet/README.md). Facades stand on the ground line, the sidewalk is
// the deep strip below it where the people walk, then the curb and a narrow one-way road of a single lane that runs from
// left to right. The view is low and close: the floors above the shops are tall and the car is large.
//
// Depth is the y of the feet. From the shops to the curb: the cafe tables and pots by the walls, the two walking lanes
// of the people, then the planting line where the lamps and the trees stand at the curb. A thing that stands further
// down the picture is nearer the viewer and is drawn over what is above it, so a person always passes behind a tree
// and a lamp and never into one.

export const DESIGN = Object.freeze({ width: 2400, height: 1300 });

/** The horizontal lines of the street, top to bottom (design units, y). */
export const LINES = Object.freeze({
  roof: 300, // the highest parapet
  belt: 560, // between the ground floor and the floor above
  storefront: 574, // the top of the shop fronts (the sign bands start here)
  ground: 860, // facades meet the sidewalk
  curb: 1090, // the front edge of the sidewalk
  road: 1110, // the road surface starts
  bottom: 1300,
});

/** The five shops from left to right (x and width in design units; together they cover the whole width). */
export const SHOPS = Object.freeze([
  { id: 'boutique-rose', kind: 'boutique', x: 0, w: 460, top: 304 },
  { id: 'cafe-luma', kind: 'cafe', x: 460, w: 520, top: 306 },
  { id: 'boutique-oak', kind: 'boutique', x: 980, w: 480, top: 298 },
  { id: 'decor-hearth', kind: 'decor', x: 1460, w: 460, top: 310 },
  { id: 'restaurant-nora', kind: 'restaurant', x: 1920, w: 480, top: 302 },
]);

/** The door of each shop: the middle (x) and the width of the door in design units. People of a later scene walk in by it. */
export const DOORS = Object.freeze({
  'boutique-rose': { x: 340, w: 92 },
  'cafe-luma': { x: 910, w: 92 },
  'boutique-oak': { x: 1220, w: 92 },
  'decor-hearth': { x: 1580, w: 92 },
  'restaurant-nora': { x: 2020, w: 92 },
});

/** Where the three street lamps and the three street trees stand (x). The lamps stand in the gaps between the sign lettering. */
export const LAMPS_X = Object.freeze([395, 1385, 1970]);
export const TREES_X = Object.freeze([470, 1470, 2372]);

/** The feet line of the planting at the curb (y): lamps, tree pits. People walk behind it. */
export const PLANTING = Object.freeze({ lamp: 1056, tree: 1064 });

/** The feet line of the people (y): the lane by the shops and the lane nearer the street. Both are behind the planting. */
export const LANE = Object.freeze({ far: 944, near: 986 });
