// Tunable numbers of the game rules. Nothing else in the code base holds game numbers
// (plan section 5). Visual numbers (bubbles, sway, decor, food) are in scenes/fishtank/view/visualConfig.js and are
// never needed by a server.

export const config = {
  start: {
    fish: 6, // a new tank starts with 6 fish (DEC-122): the species in turn, so two of each and always a clownfish
  },
};
