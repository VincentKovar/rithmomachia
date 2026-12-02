/* ============================================================
   RITHMOMACHIA ENGINE  (pure game logic, no DOM)
   ============================================================ */
var RithmoEngine = (function () {
  "use strict";
  var SIZE = 8;
  var DIRS = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1]
  ];
  var SHAPE_MOVE = { circle: 1, triangle: 2, square: 3, pyramid: 1 };

  function initialState() {
    var state = {
      board: [], pieces: {}, turn: "white",
      capturedByWhite: [], capturedByBlack: [], winner: null, winReason: null
    };
    for (var r = 0; r < SIZE; r++) state.board.push(new Array(SIZE).fill(null));
    var whiteRow = [["circle",2],["triangle",14],["square",18],["pyramid",36],["square",34],["triangle",12],["circle",8],["circle",10]];
    var blackRow = [["circle",7],["triangle",15],["square",17],["pyramid",36],["square",19],["triangle",12],["circle",11],["circle",13]];
    whiteRow.forEach(function (p, c) { placePiece(state, "w"+(c+1), "white", p[0], p[1], 7, c); });
    blackRow.forEach(function (p, c) { placePiece(state, "b"+(c+1), "black", p[0], p[1], 0, c); });
    return state;
  }
  function placePiece(state, id, side, shape, value, r, c) {
    var piece = { id:id, side:side, shape:shape, value:value, moveDist:SHAPE_MOVE[shape], r:r, c:c, alive:true };
    state.pieces[id] = piece; state.board[r][c] = id;
  }
  function inBounds(r, c) { return r >= 0 && r < SIZE && c >= 0 && c < SIZE; }
  function otherSide(side) { return side === "white" ? "black" : "white"; }
  function pieceAt(state, r, c) { var id = state.board[r][c]; return id ? state.pieces[id] : null; }
  function livingPieces(state, side) {
    return Object.keys(state.pieces).map(function (id) { return state.pieces[id]; })
      .filter(function (p) { return p.alive && p.side === side; });
  }
  function cloneState(state) { return JSON.parse(JSON.stringify(state)); }

  function getLegalMoves(state, pieceId) {
    var piece = state.pieces[pieceId]; var moves = [];
    if (!piece || !piece.alive) return moves;
    var d = piece.moveDist;
    DIRS.forEach(function (dir) {
      var dr = dir[0], dc = dir[1], blocked = false;
      for (var step = 1; step < d; step++) {
        var pr = piece.r + dr*step, pc = piece.c + dc*step;
        if (!inBounds(pr, pc) || state.board[pr][pc] !== null) { blocked = true; break; }
      }
      if (blocked) return;
      var tr = piece.r + dr*d, tc = piece.c + dc*d;
      if (!inBounds(tr, tc)) return;
      var occ = pieceAt(state, tr, tc);
      if (!occ) moves.push({ r: tr, c: tc, type: "move" });
      else if (occ.side !== piece.side && occ.value === piece.value) moves.push({ r: tr, c: tc, type: "assault" });
    });
    return moves;
  }
  function getAllLegalMoves(state, side) {
    var out = [];
    livingPieces(state, side).forEach(function (p) {
      getLegalMoves(state, p.id).forEach(function (m) { out.push({ pieceId:p.id, toR:m.r, toC:m.c, type:m.type }); });
    });
    return out;
  }
  function applyMove(state, pieceId, toR, toC) {
    var piece = state.pieces[pieceId]; var assaultedId = null;
    var occ = pieceAt(state, toR, toC);
    if (occ && occ.side !== piece.side) { assaultedId = occ.id; removePiece(state, occ.id, piece.side); }
    state.board[piece.r][piece.c] = null;
    piece.r = toR; piece.c = toC; state.board[toR][toC] = piece.id;
    return { assaultedId: assaultedId };
  }
  function removePiece(state, targetId, capturingSide) {
    var target = state.pieces[targetId];
    if (!target || !target.alive) return;
    target.alive = false; state.board[target.r][target.c] = null;
    var tray = capturingSide === "white" ? state.capturedByWhite : state.capturedByBlack;
    tray.push({ id: target.id, shape: target.shape, value: target.value, side: target.side });
  }
  function adjacentOwn(state, r, c, side) {
    var out = [];
    DIRS.forEach(function (dir) {
      var nr = r + dir[0], nc = c + dir[1];
      if (!inBounds(nr, nc)) return;
      var p = pieceAt(state, nr, nc);
      if (p && p.side === side) out.push(p);
    });
    return out;
  }
  function popcount(x) { var c = 0; while (x) { c += x & 1; x >>= 1; } return c; }
  function describeAmbush(participants, target, isSum) {
    var vals = participants.map(function (p) { return p.value; }).join(isSum ? " + " : " \u00D7 ");
    return vals + " = " + target.value;
  }
  function findAmbushes(state, side) {
    var results = [];
    livingPieces(state, otherSide(side)).forEach(function (e) {
      var own = adjacentOwn(state, e.r, e.c, side);
      if (own.length < 2) return;
      var n = own.length, bestSum = null, bestProduct = null;
      for (var mask = 1; mask < (1 << n); mask++) {
        var bits = popcount(mask);
        if (bits < 2) continue;
        var sum = 0, chosen = [];
        for (var i = 0; i < n; i++) if (mask & (1 << i)) { sum += own[i].value; chosen.push(own[i]); }
        if (sum === e.value && !bestSum) bestSum = chosen;
        if (bits === 2 && chosen[0] && chosen[1] && chosen[0].value*chosen[1].value === e.value && !bestProduct) bestProduct = chosen;
      }
      var participants = bestSum || bestProduct;
      if (participants) results.push({ targetId:e.id, type:"ambush", participants:participants.map(function(p){return p.id;}), detail:describeAmbush(participants, e, !!bestSum) });
    });
    return results;
  }
  function findSieges(state, side) {
    var results = []; var orth = [[-1,0],[1,0],[0,-1],[0,1]];
    livingPieces(state, otherSide(side)).forEach(function (e) {
      var neighbors = orth.map(function (d) { return [e.r+d[0], e.c+d[1]]; }).filter(function (p) { return inBounds(p[0], p[1]); });
      if (neighbors.length === 0) return;
      var allOwn = neighbors.every(function (p) { var occ = pieceAt(state, p[0], p[1]); return occ && occ.side === side; });
      if (allOwn) {
        var ids = neighbors.map(function (p) { return pieceAt(state, p[0], p[1]).id; });
        results.push({ targetId:e.id, type:"siege", participants:ids, detail:"Surrounded on all sides" });
      }
    });
    return results;
  }
  function findSallies(state, side) {
    var results = [];
    var own = livingPieces(state, side), enemies = livingPieces(state, otherSide(side));
    own.forEach(function (p) {
      enemies.forEach(function (e) {
        var dr = e.r-p.r, dc = e.c-p.c;
        var sameRow = dr===0, sameCol = dc===0, sameDiag = Math.abs(dr)===Math.abs(dc);
        if (!sameRow && !sameCol && !sameDiag) return;
        var steps = Math.max(Math.abs(dr), Math.abs(dc));
        if (steps === 0) return;
        var stepR = dr===0?0:dr/steps, stepC = dc===0?0:dc/steps, blocked = false;
        for (var s = 1; s < steps; s++) { var rr=p.r+stepR*s, cc=p.c+stepC*s; if (state.board[rr][cc] !== null) { blocked = true; break; } }
        if (blocked) return;
        var distance = steps + 1, hit = null;
        if (p.value*distance === e.value) hit = p.value+" \u00D7 "+distance+" = "+e.value;
        else if (distance>0 && p.value%distance===0 && p.value/distance===e.value) hit = p.value+" \u00F7 "+distance+" = "+e.value;
        if (hit) results.push({ targetId:e.id, type:"sally", participants:[p.id], detail:hit });
      });
    });
    return results;
  }
  function findCaptureOpportunities(state, side) {
    var all = findAmbushes(state, side).concat(findSieges(state, side)).concat(findSallies(state, side));
    var seen = {}, out = [];
    all.forEach(function (opp) { if (seen[opp.targetId]) return; seen[opp.targetId] = true; out.push(opp); });
    return out;
  }
  function applyCapture(state, side, targetId) { removePiece(state, targetId, side); }
  function checkElimination(state) {
    if (livingPieces(state, "black").length === 0) return "white";
    if (livingPieces(state, "white").length === 0) return "black";
    return null;
  }
  function opponentHalf(side, r) { return side === "white" ? r <= 3 : r >= 4; }
  function checkTriumph(state, side) {
    var pieces = livingPieces(state, side).filter(function (p) { return opponentHalf(side, p.r); });
    var n = pieces.length;
    for (var i=0;i<n;i++) for (var j=i+1;j<n;j++) for (var k=j+1;k<n;k++) {
      var triple = orderCollinear(pieces[i], pieces[j], pieces[k]);
      if (!triple) continue;
      var a=triple[0].value,b=triple[1].value,c=triple[2].value;
      var kind = progressionKind(a,b,c);
      if (kind) return { pieces: triple.map(function(p){return p.id;}), kind:kind };
    }
    return null;
  }
  function orderCollinear(p1, p2, p3) {
    var pts=[p1,p2,p3], perms=[[0,1,2],[0,2,1],[1,0,2]];
    for (var pi=0; pi<perms.length; pi++) {
      var a=pts[perms[pi][0]], b=pts[perms[pi][1]], c=pts[perms[pi][2]];
      var dr1=b.r-a.r, dc1=b.c-a.c, dr2=c.r-b.r, dc2=c.c-b.c;
      if (dr1===dr2 && dc1===dc2 && !(dr1===0 && dc1===0)) {
        if (dr1===0 || dc1===0 || Math.abs(dr1)===Math.abs(dc1)) return [a,b,c];
      }
    }
    return null;
  }
  function progressionKind(a,b,c) {
    if (b-a === c-b) return "arithmetic";
    if (b*b === a*c) return "geometric";
    if (b*(a+c) === 2*a*c) return "harmonic";
    return null;
  }
  function materialValue(state, side) { return livingPieces(state, side).reduce(function(s,p){return s+p.value;},0); }
  function evaluate(state, side) {
    var opp = otherSide(side);
    var score = materialValue(state, side) - materialValue(state, opp);
    livingPieces(state, side).forEach(function (p) {
      if (opponentHalf(side, p.r)) score += 1.5;
      // gentle pull toward the enemy side so pieces do not idle at home
      score += 0.4 * (side === "white" ? 7 - p.r : p.r);
    });
    var elim = checkElimination(state);
    if (elim === side) score += 10000;
    if (elim === opp) score -= 10000;
    if (checkTriumph(state, side)) score += 5000;
    return score;
  }
  function playMoveWithCaptures(state, move) {
    applyMove(state, move.pieceId, move.toR, move.toC);
    var side = state.pieces[move.pieceId].side, guard = 0;
    while (guard++ < 20) {
      var opps = findCaptureOpportunities(state, side);
      if (opps.length === 0) break;
      applyCapture(state, side, opps[0].targetId);
      if (checkElimination(state)) break;
    }
    return state;
  }
  /* ---- Harmony threats: can `side` complete a Harmony with a single move? ---- */
  function findHarmonyThreats(state, side) {
    var out = [];
    getAllLegalMoves(state, side).forEach(function (m) {
      var s2 = cloneState(state);
      playMoveWithCaptures(s2, m);
      var tri = checkTriumph(s2, side);
      if (tri) out.push({
        move: m, kind: tri.kind, pieces: tri.pieces,
        values: tri.pieces.map(function (id) { return s2.pieces[id].value; })
      });
    });
    return out;
  }
  // moves for `side` after which the opponent has no one-move Harmony (best-scoring first)
  function findDefensiveMoves(state, side) {
    var opp = otherSide(side), out = [];
    getAllLegalMoves(state, side).forEach(function (m) {
      var s2 = cloneState(state);
      playMoveWithCaptures(s2, m);
      if (checkElimination(s2) === side || checkTriumph(s2, side)) { out.push({ move: m, score: 1e6 }); return; }
      if (findHarmonyThreats(s2, opp).length === 0) out.push({ move: m, score: evaluate(s2, side) });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }

  /* ---- draw detection: repeated positions and long quiet stretches ---- */
  var DRAW_REPEAT = 3;
  var DRAW_QUIET_PLIES = 80; // 40 moves each with no capture
  function positionKey(state, sideToMove) {
    return sideToMove + ":" + state.board.map(function (row) {
      return row.map(function (id) { return id || "-"; }).join(",");
    }).join("|");
  }
  function newTracker(state) {
    var t = { counts: {}, quiet: 0, capTotal: 0 };
    t.counts[positionKey(state, "white")] = 1;
    return t;
  }
  // call once after every completed turn; returns {draw: null|"repetition"|"quiet", count, quiet}
  function recordPosition(tracker, state, sideToMove) {
    var total = state.capturedByWhite.length + state.capturedByBlack.length;
    if (total !== tracker.capTotal) { tracker.capTotal = total; tracker.quiet = 0; }
    else tracker.quiet++;
    var key = positionKey(state, sideToMove);
    tracker.counts[key] = (tracker.counts[key] || 0) + 1;
    var draw = null;
    if (tracker.counts[key] >= DRAW_REPEAT) draw = "repetition";
    else if (tracker.quiet >= DRAW_QUIET_PLIES) draw = "quiet";
    return { draw: draw, count: tracker.counts[key], quiet: tracker.quiet };
  }

  function sampleArray(arr, n) {
    var copy = arr.slice();
    for (var i=copy.length-1;i>0;i--) { var j=Math.floor(Math.random()*(i+1)); var t=copy[i]; copy[i]=copy[j]; copy[j]=t; }
    return copy.slice(0, n);
  }
  function chooseAIMove(state, side, opts) {
    opts = opts || {};
    var depth = opts.depth || 2, randomness = opts.randomness || 0;
    var moves = getAllLegalMoves(state, side);
    if (moves.length === 0) return null;
    var scored = moves.map(function (m) {
      var s2 = cloneState(state);
      playMoveWithCaptures(s2, m);
      var score;
      if (checkElimination(s2) || checkTriumph(s2, side)) score = evaluate(s2, side);
      else if (depth > 1) {
        var oppMoves = getAllLegalMoves(s2, otherSide(side));
        var worst = -Infinity;
        var sample = oppMoves.length > 40 ? sampleArray(oppMoves, 40) : oppMoves;
        if (sample.length === 0) worst = 0;
        else sample.forEach(function (om) {
          var s3 = cloneState(s2); playMoveWithCaptures(s3, om);
          var oppScore = evaluate(s3, otherSide(side));
          if (oppScore > worst) worst = oppScore;
        });
        score = evaluate(s2, side) - worst*0.5;
      } else score = evaluate(s2, side);
      // steer away from positions that have already happened, so the game keeps moving
      if (opts.counts) {
        var seen = opts.counts[positionKey(s2, otherSide(side))] || 0;
        score -= 30 * seen;
      }
      return { move: m, score: score };
    });
    scored.sort(function (a,b) { return b.score - a.score; });
    var pool = scored;
    if (randomness > 0 && scored.length > 1) {
      var top = scored[0].score, margin = Math.max(2, Math.abs(top)*0.15);
      pool = scored.filter(function (s) { return s.score >= top - margin; });
      if (Math.random() < randomness && pool.length > 1) return pool[Math.floor(Math.random()*pool.length)].move;
    }
    return scored[0].move;
  }

  return {
    SIZE:SIZE, DIRS:DIRS, SHAPE_MOVE:SHAPE_MOVE, initialState:initialState, cloneState:cloneState,
    getLegalMoves:getLegalMoves, getAllLegalMoves:getAllLegalMoves, applyMove:applyMove, removePiece:removePiece,
    findCaptureOpportunities:findCaptureOpportunities, findAmbushes:findAmbushes, findSieges:findSieges, findSallies:findSallies,
    applyCapture:applyCapture, checkElimination:checkElimination, checkTriumph:checkTriumph, evaluate:evaluate,
    playMoveWithCaptures:playMoveWithCaptures, chooseAIMove:chooseAIMove, livingPieces:livingPieces, otherSide:otherSide, pieceAt:pieceAt,
    positionKey:positionKey, newTracker:newTracker, recordPosition:recordPosition, DRAW_REPEAT:DRAW_REPEAT, DRAW_QUIET_PLIES:DRAW_QUIET_PLIES,
    findHarmonyThreats:findHarmonyThreats, findDefensiveMoves:findDefensiveMoves
  };
})();

// lets the tests (and anyone using Node) load this file; browsers ignore it
if (typeof module !== "undefined" && module.exports) { module.exports = RithmoEngine; }
