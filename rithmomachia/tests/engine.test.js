// Rules tests for the game engine (js/engine.js). Run with: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const { E, position, gold, red } = require("./helpers.js");

const kinds = (opps) => opps.map((o) => o.type);

test("starting position: 8 pieces a side, gold even-heavy, oxblood odd-heavy", () => {
  const s = E.initialState();
  const w = E.livingPieces(s, "white"), b = E.livingPieces(s, "black");
  assert.equal(w.length, 8);
  assert.equal(b.length, 8);
  assert.ok(w.filter((p) => p.value % 2 === 0).length > 4);
  assert.ok(b.filter((p) => p.value % 2 === 1).length > 4);
  assert.equal(s.turn, "white");
});

test("Assault is reachable: the only shared values (12 and 36) also share a shape", () => {
  const s = E.initialState();
  const w = E.livingPieces(s, "white"), b = E.livingPieces(s, "black");
  const shared = w.filter((p) => b.some((q) => q.value === p.value));
  assert.deepEqual(shared.map((p) => p.value).sort((x, y) => x - y), [12, 36]);
  shared.forEach((p) => assert.ok(b.some((q) => q.value === p.value && q.shape === p.shape)));
});

test("movement: exact distances, no jumping, corners limit the options", () => {
  const s = position([gold("c", "circle", 2, 7, 0), gold("t", "triangle", 14, 7, 1), gold("blocker", "circle", 8, 6, 1), red("far", "circle", 7, 0, 0)]);
  const circle = E.getLegalMoves(s, "c").map((m) => [m.r, m.c]);
  assert.deepEqual(circle, [[6, 0]]); // b1 is own piece, b2 blocked, only a2 open
  const tri = E.getLegalMoves(s, "t").map((m) => [m.r, m.c]);
  tri.forEach(([r, c]) => assert.ok(Math.max(Math.abs(r - 7), Math.abs(c - 1)) === 2));
  assert.ok(!tri.some(([r, c]) => r === 5 && c === 1), "cannot jump over the piece on b2");
  const sq = position([gold("q", "square", 18, 4, 4)]);
  E.getLegalMoves(sq, "q").forEach((m) => assert.equal(Math.max(Math.abs(m.r - 4), Math.abs(m.c - 4)), 3));
});

test("Assault: moving onto an equal-valued enemy captures it, unequal values are not legal", () => {
  const s = position([gold("g36", "pyramid", 36, 3, 3), red("b36", "pyramid", 36, 2, 3), red("b15", "triangle", 15, 3, 4)]);
  const moves = E.getLegalMoves(s, "g36");
  assert.ok(moves.some((m) => m.type === "assault" && m.r === 2 && m.c === 3));
  assert.ok(!moves.some((m) => m.r === 3 && m.c === 4), "cannot step onto an enemy of a different value");
  const res = E.applyMove(s, "g36", 2, 3);
  assert.equal(res.assaultedId, "b36");
  assert.equal(E.livingPieces(s, "black").length, 1);
});

test("Ambush: surrounding pieces whose values add or multiply to the target's value", () => {
  const sum = position([gold("a", "circle", 5, 3, 2), gold("b", "circle", 7, 3, 4), red("t", "triangle", 12, 3, 3), red("far", "circle", 99, 0, 7)]);
  assert.ok(kinds(E.findCaptureOpportunities(sum, "white")).includes("ambush"));
  const prod = position([gold("a", "circle", 3, 3, 2), gold("b", "circle", 4, 2, 4), red("t", "triangle", 12, 3, 3), red("far", "circle", 99, 0, 7)]);
  assert.ok(kinds(E.findCaptureOpportunities(prod, "white")).includes("ambush"));
  const miss = position([gold("a", "circle", 5, 3, 2), gold("b", "circle", 8, 3, 4), red("t", "triangle", 12, 3, 3), red("far", "circle", 99, 0, 7)]);
  assert.ok(!kinds(E.findCaptureOpportunities(miss, "white")).includes("ambush"));
});

test("Siege: every open orthogonal side occupied by the attacker, even in a corner", () => {
  const s = position([red("t", "circle", 7, 0, 0), gold("a", "circle", 2, 0, 1), gold("b", "circle", 4, 1, 0), red("far", "circle", 99, 7, 7)]);
  assert.ok(kinds(E.findCaptureOpportunities(s, "white")).includes("siege"));
  const open = position([red("t", "circle", 7, 0, 0), gold("a", "circle", 2, 0, 1), red("far", "circle", 99, 7, 7)]);
  assert.ok(!kinds(E.findCaptureOpportunities(open, "white")).includes("siege"));
});

test("Sally: value times distance (or divided by it) equals the target, on a clear line", () => {
  // distance counts both squares, so neighbours are 2 apart: 8 x 2 = 16
  const times = position([gold("a", "circle", 8, 4, 3), red("t", "triangle", 16, 3, 3), red("far", "circle", 99, 0, 7)]);
  assert.ok(kinds(E.findCaptureOpportunities(times, "white")).includes("sally"));
  // 36 and 12 with one empty square between them are 3 apart: 36 / 3 = 12
  const divides = position([gold("a", "pyramid", 36, 5, 3), red("t", "triangle", 12, 3, 3), red("far", "circle", 99, 0, 7)]);
  assert.ok(kinds(E.findCaptureOpportunities(divides, "white")).includes("sally"));
  // a piece in the way blocks the line
  const blocked = position([gold("a", "circle", 8, 5, 3), gold("mid", "circle", 2, 4, 3), red("t", "triangle", 16, 3, 3), red("far", "circle", 99, 0, 7)]);
  assert.ok(!E.findCaptureOpportunities(blocked, "white").some((o) => o.type === "sally" && o.targetId === "t"));
});

test("capturing every enemy piece wins by elimination", () => {
  const s = position([gold("a", "circle", 8, 4, 3), red("t", "triangle", 16, 3, 3)]);
  const opp = E.findCaptureOpportunities(s, "white")[0];
  E.applyCapture(s, "white", opp.targetId);
  assert.equal(E.checkElimination(s), "white");
});

test("Harmony: arithmetic, geometric and harmonic triples on the enemy side win", () => {
  const row = (vals, r) => position([gold("a", "circle", vals[0], r, 1), gold("b", "circle", vals[1], r, 3), gold("c", "circle", vals[2], r, 5), red("far", "circle", 99, 7, 7)]);
  [[[2, 4, 6], "arithmetic"], [[4, 8, 16], "geometric"], [[3, 4, 6], "harmonic"]].forEach(([vals, kind]) => {
    const t = E.checkTriumph(row(vals, 1), "white");
    assert.ok(t, vals.join(",") + " should be a Harmony");
    assert.equal(t.kind, kind);
  });
  assert.equal(E.checkTriumph(row([2, 4, 6], 6), "white"), null, "the same triple in your own half does not count");
  assert.equal(E.checkTriumph(row([2, 5, 6], 1), "white"), null, "not a progression");
  const wrongOrder = row([4, 2, 6], 1);
  assert.equal(E.checkTriumph(wrongOrder, "white"), null, "the middle value must sit in the middle");
});

test("draws: a third repetition and a long quiet stretch both end the game", () => {
  assert.equal(E.DRAW_REPEAT, 3, "the rules promise a draw on the third repetition");
  assert.equal(E.DRAW_QUIET_PLIES, 80, "the rules promise a draw after forty moves each with no capture");
  const s = E.initialState();
  const t = E.newTracker(s);
  assert.equal(E.recordPosition(t, s, "black").draw, null, "one repeat is not yet a draw");
  const t2 = E.newTracker(s);
  let last = null;
  for (let i = 0; i < 2; i++) { last = E.recordPosition(t2, s, "black"); assert.equal(last.draw, null, "a second repeat is only a warning"); }
  last = E.recordPosition(t2, s, "black");
  assert.equal(last.draw, "repetition");
  const t3 = E.newTracker(s);
  const fresh = E.cloneState(s);
  for (let i = 1; i <= E.DRAW_QUIET_PLIES; i++) {
    fresh.board[3][0] = "marker" + i; // a never-seen-before position, so only the quiet counter can end it
    const r = E.recordPosition(t3, fresh, i % 2 ? "black" : "white");
    if (i < E.DRAW_QUIET_PLIES) assert.equal(r.draw, null);
    else assert.equal(r.draw, "quiet", "80 plies without a capture must end the game");
  }
});

test("danger finder: sees a one-move Harmony and its defences match brute force", () => {
  const s = position([
    red("b1", "circle", 13, 5, 0), red("b2", "circle", 15, 5, 1), red("b3", "triangle", 17, 3, 2),
    gold("w1", "circle", 10, 6, 3), gold("w2", "circle", 2, 7, 7),
  ]);
  const threats = E.findHarmonyThreats(s, "black");
  assert.ok(threats.some((t) => t.move.pieceId === "b3" && t.move.toR === 5 && t.move.toC === 2 && t.kind === "arithmetic"));
  assert.equal(E.findHarmonyThreats(s, "white").length, 0);
  const key = (m) => m.pieceId + ">" + m.toR + "," + m.toC;
  const brute = E.getAllLegalMoves(s, "white").filter((m) => {
    const s2 = E.cloneState(s); E.playMoveWithCaptures(s2, m); return E.findHarmonyThreats(s2, "black").length === 0;
  });
  const defs = E.findDefensiveMoves(s, "white");
  assert.equal(defs.length, brute.length);
  assert.ok(defs.every((d) => brute.some((b) => key(b) === key(d.move))));
  assert.ok(defs.some((d) => key(d.move) === "w1>5,2"), "blocking the landing square is a defence");
  assert.equal(E.findHarmonyThreats(E.initialState(), "black").length, 0);
});

test("the computer always returns a legal move, at both difficulty levels", () => {
  [{ depth: 1, randomness: 0.35 }, { depth: 2, randomness: 0.08 }].forEach((opts) => {
    const s = E.initialState();
    const m = E.chooseAIMove(s, "white", opts);
    assert.ok(E.getAllLegalMoves(s, "white").some((x) => x.pieceId === m.pieceId && x.toR === m.toR && x.toC === m.toC));
  });
});

test("full computer-versus-computer games finish without errors", () => {
  for (let g = 0; g < 4; g++) {
    const s = E.initialState(); const tracker = E.newTracker(s);
    let side = "white", plies = 0, over = false;
    while (!over && plies < 400) {
      const m = E.chooseAIMove(s, side, { depth: 1, randomness: 0.35, counts: tracker.counts });
      if (!m) break;
      E.applyMove(s, m.pieceId, m.toR, m.toC);
      for (let guard = 0; guard < 20; guard++) {
        const opps = E.findCaptureOpportunities(s, side);
        if (!opps.length) break;
        E.applyCapture(s, side, opps[0].targetId);
      }
      plies++;
      over = !!E.checkElimination(s) || !!E.checkTriumph(s, side) || !!E.recordPosition(tracker, s, E.otherSide(side)).draw;
      side = E.otherSide(side);
    }
    assert.ok(over, "game " + g + " should end by elimination, Harmony or a draw within 400 plies (ended after " + plies + ")");
  }
});
