// Shared helpers for the tests.
const E = require("../js/engine.js");

// Build a custom position from a list of placements, e.g.
//   position([{ id: "g1", side: "white", shape: "circle", value: 8, r: 4, c: 3 }, ...])
function position(placements) {
  const st = { board: [], pieces: {}, turn: "white", capturedByWhite: [], capturedByBlack: [], winner: null };
  for (let r = 0; r < E.SIZE; r++) st.board.push(new Array(E.SIZE).fill(null));
  placements.forEach((p) => {
    st.pieces[p.id] = { id: p.id, side: p.side, shape: p.shape, value: p.value, moveDist: E.SHAPE_MOVE[p.shape], r: p.r, c: p.c, alive: true };
    st.board[p.r][p.c] = p.id;
  });
  return st;
}
const gold = (id, shape, value, r, c) => ({ id, side: "white", shape, value, r, c });
const red = (id, shape, value, r, c) => ({ id, side: "black", shape, value, r, c });

module.exports = { E, position, gold, red };
