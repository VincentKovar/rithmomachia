// Computer-versus-computer balance report. Not part of `npm test` because it takes a little while.
// Usage:  npm run simulate -- [games] [goldLevel] [oxbloodLevel]
//   npm run simulate                      200 games, Apprentice against Apprentice
//   npm run simulate -- 500 scholar scholar
const E = require("../js/engine.js");
const LEVELS = { apprentice: { depth: 1, randomness: 0.35 }, scholar: { depth: 2, randomness: 0.08 } };
const N = +(process.argv[2] || 200);
const goldLevel = (process.argv[3] || "apprentice").toLowerCase(), redLevel = (process.argv[4] || "apprentice").toLowerCase();
if (!LEVELS[goldLevel] || !LEVELS[redLevel]) { console.error("Levels are: apprentice, scholar"); process.exit(1); }
const cfg = { white: LEVELS[goldLevel], black: LEVELS[redLevel] };
const MAX_PLIES = 400;

function playGame() {
  const g = E.initialState(), tracker = E.newTracker(g);
  const caps = { assault: 0, ambush: 0, siege: 0, sally: 0 };
  let side = "white", plies = 0;
  while (plies < MAX_PLIES) {
    const move = E.chooseAIMove(g, side, Object.assign({ counts: tracker.counts }, cfg[side]));
    if (!move) return { result: "stalemate", plies, caps };
    if (E.applyMove(g, move.pieceId, move.toR, move.toC).assaultedId) caps.assault++;
    for (let guard = 0; guard < 20; guard++) {
      const opps = E.findCaptureOpportunities(g, side);
      if (!opps.length) break;
      caps[opps[0].type]++;
      E.applyCapture(g, side, opps[0].targetId);
      if (E.checkElimination(g)) break;
    }
    plies++;
    const elim = E.checkElimination(g);
    if (elim) return { result: "elimination", winner: elim, plies, caps };
    const tri = E.checkTriumph(g, side);
    if (tri) return { result: "harmony", winner: side, plies, caps };
    const rec = E.recordPosition(tracker, g, E.otherSide(side));
    if (rec.draw) return { result: "draw", plies, caps };
    side = E.otherSide(side);
  }
  return { result: "move limit", plies, caps };
}

const tally = { white: 0, black: 0, none: 0 }, how = {}, totalCaps = { assault: 0, ambush: 0, siege: 0, sally: 0 }, plies = [];
for (let i = 0; i < N; i++) {
  const r = playGame();
  tally[r.winner || "none"]++; how[r.result] = (how[r.result] || 0) + 1; plies.push(r.plies);
  Object.keys(r.caps).forEach((k) => (totalCaps[k] += r.caps[k]));
}
plies.sort((a, b) => a - b);
const pct = (n, d) => (d ? Math.round((100 * n) / d) + "%" : "n/a");
const decided = tally.white + tally.black, capSum = Object.values(totalCaps).reduce((a, b) => a + b, 0);
console.log("Rithmomachia balance report: " + N + " games, gold (" + goldLevel + ") vs oxblood (" + redLevel + ")");
console.log("  gold wins " + tally.white + ", oxblood wins " + tally.black + ", draws or no result " + tally.none);
console.log("  gold share of decided games: " + pct(tally.white, decided));
console.log("  how games ended: " + Object.keys(how).map((k) => k + " " + how[k]).join(", "));
console.log("  median length: " + plies[Math.floor(N / 2)] + " plies (a ply is one player's turn)");
console.log("  captures by kind: " + Object.keys(totalCaps).map((k) => k + " " + pct(totalCaps[k], capSum)).join(", "));
