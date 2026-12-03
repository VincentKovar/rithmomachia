/* ============================================================
   UI LAYER
   ============================================================ */
(function () {
  "use strict";
  var E = RithmoEngine;
  var game = E.initialState();
  var tracker = E.newTracker(game); // remembers past positions so repeats and quiet stretches can end in a draw
  var phase = "select"; // select | targeting | captures | post-move-none | ai-thinking | over
  var selectedPieceId = null;
  var legalMoves = [];
  var captureOpps = [];
  var capturableTargets = {}; // id -> type
  var hintSrc = null, hintDest = null;
  var threatInfo = null; // {pieceIds, dest} while the opponent threatens a Harmony
  var soundOn = true;
  var VOL_KEY = "rithmo_volume";
  var volume = 0.5; // 0 to 1, the slider's setting; half volume is the default
  try { var savedVol = parseFloat(localStorage.getItem(VOL_KEY)); if (savedVol >= 0 && savedVol <= 1) volume = savedVol; } catch (e) { /* storage unavailable */ }
  var difficulty = "apprentice";
  var autoEndTimer = null;

  var boardEl = document.getElementById("board");
  var ranksEl = document.getElementById("ranks");
  var filesEl = document.getElementById("files");
  var statusText = document.getElementById("statusText");
  var turnDot = document.getElementById("turnDot");
  var logPanel = document.getElementById("logPanel");
  var btnEndTurn = document.getElementById("btnEndTurn");
  var trayWhiteItems = document.getElementById("trayWhiteItems");
  var trayBlackItems = document.getElementById("trayBlackItems");
  var whiteScoreTotal = document.getElementById("whiteScoreTotal");
  var blackScoreTotal = document.getElementById("blackScoreTotal");

  var FILES = "abcdefgh";
  function squareName(r, c) { return FILES[c] + (8 - r); }
  function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function describePiece(p) { return capitalize(p.shape) + " " + p.value; }
  function withArticle(kind) { return (kind === "arithmetic" ? "an " : "a ") + kind; } // "an arithmetic", "a geometric"

  /* ---------- board scaffolding (built once) ---------- */
  function buildBoardDom() {
    boardEl.innerHTML = "";
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var sq = document.createElement("button");
        sq.className = "sq " + (((r + c) % 2 === 0) ? "light" : "dark") + (r === 3 ? " midline" : "");
        sq.dataset.r = r; sq.dataset.c = c;
        boardEl.appendChild(sq);
      }
    }
    ranksEl.innerHTML = "";
    for (var rr = 0; rr < 8; rr++) {
      var s = document.createElement("span"); s.textContent = 8 - rr; ranksEl.appendChild(s);
    }
    filesEl.innerHTML = "";
    for (var cc = 0; cc < 8; cc++) {
      var f = document.createElement("span"); f.textContent = FILES[cc]; filesEl.appendChild(f);
    }
  }

  /* ---------- piece artwork (original SVG, drawn in code) ---------- */
  var ART = {
    white: { fill: "url(#gGold)", rim: "#2b2118", line: "#5a3d0e" },
    black: { fill: "url(#gOx)",   rim: "#140708", line: "#f2dfa5" }
  };
  function pieceArt(side, shape) {
    var a = ART[side], f = a.fill, rim = a.rim, ln = a.line, g = "";
    var gloss = '<ellipse cx="36" cy="26" rx="22" ry="8" fill="#fff" opacity="0.17" transform="rotate(-22 36 26)"/>';
    if (shape === "circle") {
      g += '<circle cx="50" cy="50" r="46" fill="' + f + '" stroke="' + rim + '" stroke-width="3"/>';
      g += '<circle cx="50" cy="50" r="39" fill="none" stroke="' + ln + '" stroke-width="1.5" opacity="0.85"/>';
      for (var i = 0; i < 16; i++) {
        var ang = i * Math.PI / 8;
        g += '<circle cx="' + (50 + 42.6 * Math.cos(ang)).toFixed(1) + '" cy="' + (50 + 42.6 * Math.sin(ang)).toFixed(1) + '" r="1.5" fill="' + ln + '" opacity="0.9"/>';
      }
      g += gloss;
    } else if (shape === "triangle") {
      g += '<polygon points="50,8 4,92 96,92" fill="' + f + '" stroke="' + rim + '" stroke-width="3" stroke-linejoin="round"/>';
      g += '<polygon points="50,17 11.4,87.5 88.6,87.5" fill="none" stroke="' + ln + '" stroke-width="1.5" stroke-linejoin="round" opacity="0.85"/>';
      g += '<circle cx="50" cy="23" r="2" fill="' + ln + '"/><circle cx="17" cy="83" r="2" fill="' + ln + '"/><circle cx="83" cy="83" r="2" fill="' + ln + '"/>';
      g += '<polygon points="50,12 38,33 50,28" fill="#fff" opacity="0.15"/>';
    } else if (shape === "square") {
      g += '<rect x="5" y="5" width="90" height="90" rx="8" fill="' + f + '" stroke="' + rim + '" stroke-width="3"/>';
      g += '<rect x="13" y="13" width="74" height="74" rx="4" fill="none" stroke="' + ln + '" stroke-width="1.5" opacity="0.85"/>';
      g += '<circle cx="9" cy="9" r="2.2" fill="' + ln + '"/><circle cx="91" cy="9" r="2.2" fill="' + ln + '"/><circle cx="9" cy="91" r="2.2" fill="' + ln + '"/><circle cx="91" cy="91" r="2.2" fill="' + ln + '"/>';
      g += gloss;
    } else { // pyramid: three stepped tiers with a small finial
      g += '<polygon points="32,10 68,10 95,92 5,92" fill="' + f + '" stroke="' + rim + '" stroke-width="3" stroke-linejoin="round"/>';
      g += '<polygon points="23.4,36 76.6,36 85.1,62 14.9,62" fill="#000" opacity="0.14"/>';
      g += '<line x1="23.4" y1="36" x2="76.6" y2="36" stroke="' + ln + '" stroke-width="1.5" opacity="0.9"/>';
      g += '<line x1="14.9" y1="62" x2="85.1" y2="62" stroke="' + ln + '" stroke-width="1.5" opacity="0.9"/>';
      g += '<circle cx="50" cy="6.5" r="3.6" fill="' + f + '" stroke="' + rim + '" stroke-width="1.6"/>';
      g += '<polygon points="32,10 44,10 30,60 10,92 5,92" fill="#fff" opacity="0.10"/>';
    }
    return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' + g + '</svg>';
  }
  function addArt(div, side, shape) { div.insertAdjacentHTML("afterbegin", pieceArt(side, shape)); }

  function pieceEl(piece, mini) {
    var div = document.createElement("div");
    div.className = "piece " + piece.side + " " + piece.shape + (mini ? " mini-piece" : "");
    addArt(div, piece.side, piece.shape);
    var plaque = document.createElement("div"); plaque.className = "plaque";
    var span = document.createElement("span"); span.textContent = piece.value;
    plaque.appendChild(span); div.appendChild(plaque);
    return div;
  }

  function renderBoard() {
    var squares = boardEl.children;
    for (var i = 0; i < squares.length; i++) {
      var sq = squares[i];
      var r = +sq.dataset.r, c = +sq.dataset.c;
      sq.classList.remove("selected", "move-target", "assault-target", "capturable", "hint-src", "hint-dest", "threat-piece", "threat-dest", "tour-piece", "tour-dest");
      var tag = sq.querySelector(".cap-tag");
      if (tag) tag.remove();
      // clear existing piece node (keep only one child besides potential tag)
      Array.prototype.slice.call(sq.querySelectorAll(".piece")).forEach(function (n) { n.remove(); });

      var id = game.board[r][c];
      if (id) sq.appendChild(pieceEl(game.pieces[id], false));

      if (selectedPieceId) {
        var sp = game.pieces[selectedPieceId];
        if (sp.r === r && sp.c === c) sq.classList.add("selected");
      }
      legalMoves.forEach(function (m) {
        if (m.r === r && m.c === c) sq.classList.add(m.type === "assault" ? "assault-target" : "move-target");
      });
      if (id && capturableTargets[id]) {
        sq.classList.add("capturable");
        var t = document.createElement("div"); t.className = "cap-tag";
        t.textContent = capturableTargets[id].toUpperCase();
        sq.appendChild(t);
      }
      if (tour.step === 1 && r === TOUR_FROM.r && c === TOUR_FROM.c) sq.classList.add("tour-piece");
      if (tour.step === 2 && r === TOUR_TO.r && c === TOUR_TO.c) sq.classList.add("tour-dest");
      if (hintSrc && hintSrc.r === r && hintSrc.c === c) sq.classList.add("hint-src");
      if (hintDest && hintDest.r === r && hintDest.c === c) sq.classList.add("hint-dest");
      if (threatInfo) {
        if (id && threatInfo.pieceIds.indexOf(id) !== -1) sq.classList.add("threat-piece");
        if (threatInfo.dest.r === r && threatInfo.dest.c === c) sq.classList.add("threat-dest");
      }
    }
  }

  function renderTrays() {
    trayWhiteItems.innerHTML = ""; trayBlackItems.innerHTML = "";
    var wTotal = 0, bTotal = 0;
    game.capturedByWhite.forEach(function (p) { wTotal += p.value; trayWhiteItems.appendChild(pieceEl(p, true)); });
    game.capturedByBlack.forEach(function (p) { bTotal += p.value; trayBlackItems.appendChild(pieceEl(p, true)); });
    whiteScoreTotal.textContent = wTotal;
    blackScoreTotal.textContent = bTotal;
    document.getElementById("chipYouNum").textContent = wTotal;
    document.getElementById("chipThemNum").textContent = bTotal;
  }

  function setStatus(msg) {
    statusText.textContent = msg;
    // long messages drop to their own line in the phone strip so the score chips stay put
    document.getElementById("statusBar").classList.toggle("long", msg.length > 44);
  }
  function renderTurnDot() {
    turnDot.className = "turn-dot " + (phase === "ai-thinking" ? "black" : "white");
  }
  function renderButtons() {
    var showEnd = (phase === "captures" || phase === "post-move-none");
    btnEndTurn.style.display = showEnd ? "inline-block" : "none";
    document.getElementById("btnHint").disabled = (phase === "ai-thinking" || phase === "over" || phase === "targeting");
  }
  function renderAll() { renderBoard(); renderTrays(); renderTurnDot(); renderButtons(); }

  function addLog(msg) {
    var d = document.createElement("div"); d.textContent = msg;
    logPanel.appendChild(d);
    logPanel.scrollTop = logPanel.scrollHeight;
    while (logPanel.children.length > 60) logPanel.removeChild(logPanel.firstChild);
  }
  function clearLog() { logPanel.innerHTML = ""; }

  /* ---------- sound (see RithmoSound above; synthesized, no audio files) ---------- */
  var actx = null, synth = null;
  function playSound(kind) {
    if (!soundOn) return;
    try {
      if (!synth) {
        actx = new (window.AudioContext || window.webkitAudioContext)();
        synth = RithmoSound.create(actx);
        synth.setVolume(volume);
      }
      if (actx.state === "suspended") actx.resume();
      synth.play(kind);
    } catch (e) { /* audio unavailable, ignore */ }
  }

  /* ---------- guided first move (the Tour) ---------- */
  var TOUR_KEY = "rithmo_tour_done";
  var TOUR_FROM = { r: 7, c: 0 }, TOUR_TO = { r: 6, c: 1 }; // gold Circle 2 steps diagonally to b2 (checked safe by simulation)
  var tour = { step: -1 }; // -1 off | 0 welcome | 1 pick the piece | 2 pick the square | 3 opponent replies | 4 wrap-up
  var coachBar = document.getElementById("coachBar");
  var coachNext = document.getElementById("coachNext");
  var coachSkip = document.getElementById("coachSkip");

  function tourActive() { return tour.step >= 0; }
  function renderCoach() {
    if (!tourActive()) { coachBar.hidden = true; return; }
    var label, html, nextLabel = null, showSkip = true;
    if (tour.step === 0) {
      label = "A guided first move";
      html = "You lead the <b>gold</b> army (mostly even numbers) against the oxblood army (mostly odd). Each shape walks differently: " +
        "<b>Circles</b> 1 square, <b>Triangles</b> 2, <b>Squares</b> 3. Win by capturing every enemy piece, or by lining up " +
        "three of yours in a Harmony beyond the gold line.";
      nextLabel = "Begin";
    } else if (tour.step === 1) {
      label = "Step 1 of 3";
      html = "Choose a piece. Tap the glowing <b>Circle 2</b> in the bottom-left corner. A Circle moves exactly 1 square.";
    } else if (tour.step === 2) {
      label = "Step 2 of 3";
      html = "Choose a square. The green dots show every square this Circle can reach: exactly 1 square away, in any of 8 directions, " +
        "diagonals included. Tap the glowing square <b>b2</b>.";
    } else if (tour.step === 3) {
      label = "Step 3 of 3";
      html = "The opponent replies. Watch the oxblood army answer, and read the move log below the board.";
      showSkip = false;
    } else {
      label = "Well done, scholar";
      html = "That is every turn: pick a piece, then pick a square. When a capture becomes possible, the enemy piece glows and you tap it " +
        "to claim it. If you ever feel stuck, press <b>Hint</b> and the Court Mathematician will advise you.";
      nextLabel = "Start playing";
      showSkip = false;
    }
    document.getElementById("coachStep").textContent = label;
    document.getElementById("coachText").innerHTML = html;
    coachNext.style.display = nextLabel ? "inline-block" : "none";
    if (nextLabel) coachNext.textContent = nextLabel;
    coachSkip.style.display = showSkip ? "inline-block" : "none";
    coachBar.hidden = false;
  }
  function startTour() { tour.step = 0; renderCoach(); renderBoard(); }
  function endTour(markDone) {
    var wasOn = tourActive();
    tour.step = -1; coachBar.hidden = true;
    if (markDone) { try { localStorage.setItem(TOUR_KEY, "1"); } catch (e) { /* storage unavailable, fine */ } }
    if (wasOn) renderBoard();
  }
  function tourAllows(r, c) {
    if (tour.step === 0) return false;
    if (tour.step === 1) return r === TOUR_FROM.r && c === TOUR_FROM.c;
    if (tour.step === 2) return (r === TOUR_TO.r && c === TOUR_TO.c) || (r === TOUR_FROM.r && c === TOUR_FROM.c);
    return true;
  }
  function tourNudge() {
    coachBar.classList.remove("nudge"); void coachBar.offsetWidth; coachBar.classList.add("nudge");
  }
  coachNext.addEventListener("click", function () {
    if (tour.step === 0) { tour.step = 1; renderCoach(); renderBoard(); }
    else if (tour.step === 4) endTour(true);
  });
  coachSkip.addEventListener("click", function () { endTour(true); });

  /* ---------- selection / moves ---------- */
  function clearSelection() { selectedPieceId = null; legalMoves = []; }
  function clearHighlights() { capturableTargets = {}; hintSrc = null; hintDest = null; }

  function selectPiece(id) {
    clearHighlights();
    selectedPieceId = id;
    legalMoves = E.getLegalMoves(game, id);
    phase = "targeting";
    var p = game.pieces[id];
    setStatus(describePiece(p) + " selected at " + squareName(p.r,p.c) + ". Choose a destination (" + legalMoves.length + " legal " + (legalMoves.length===1?"move":"moves") + ").");
    if (tour.step === 1) { tour.step = 2; renderCoach(); }
    renderAll();
  }

  function highlightCaptureOpps() {
    capturableTargets = {};
    captureOpps.forEach(function (o) { capturableTargets[o.targetId] = o.type; });
    renderBoard();
  }

  function scheduleAutoEndTurn() {
    clearTimeout(autoEndTimer);
    autoEndTimer = setTimeout(function () { endTurn(); }, 900);
  }
  function clearAutoEndTimer() { clearTimeout(autoEndTimer); autoEndTimer = null; }

  function doHumanMove(pieceId, r, c) {
    clearAutoEndTimer();
    hideThreat();
    if (!headerAutoRolled) { headerAutoRolled = true; setHeaderRolled(true); } // frees up room for the board on phones
    if (tour.step === 2) { tour.step = 3; renderCoach(); }
    else if (tour.step === 4) endTour(true);
    var piece = game.pieces[pieceId];
    var fromN = squareName(piece.r, piece.c);
    var result = E.applyMove(game, pieceId, r, c);
    var toN = squareName(r, c);
    if (result.assaultedId) {
      var target = game.pieces[result.assaultedId];
      playSound("assault");
      addLog("\u2694 Assault! Your " + describePiece(piece) + " struck down their " + describePiece(target) + " at " + toN + ".");
    } else {
      playSound("move");
      addLog("Your " + describePiece(piece) + " advanced from " + fromN + " to " + toN + ".");
    }
    clearSelection(); clearHighlights();
    if (checkGameOverAndMaybeStop()) return;
    captureOpps = E.findCaptureOpportunities(game, "white");
    if (captureOpps.length > 0) {
      phase = "captures";
      highlightCaptureOpps();
      setStatus("Capture opportunities glow on the board. Tap one to strike, or press End Turn.");
    } else {
      phase = "post-move-none";
      setStatus("No further captures available. Passing to the opponent shortly.");
      scheduleAutoEndTurn();
    }
    renderAll();
  }

  function doCapture(targetId) {
    clearAutoEndTimer();
    var opp = captureOpps.find(function (o) { return o.targetId === targetId; });
    if (!opp) return;
    var target = game.pieces[targetId];
    E.applyCapture(game, "white", targetId);
    playSound("capture");
    addLog(capitalize(opp.type) + "! Your pieces (" + opp.detail + ") captured their " + describePiece(target) + ".");
    clearHighlights();
    renderAll();
    if (checkGameOverAndMaybeStop()) return;
    captureOpps = E.findCaptureOpportunities(game, "white");
    if (captureOpps.length > 0) {
      highlightCaptureOpps();
      setStatus("More captures available. Tap another, or press End Turn.");
    } else {
      setStatus("No further captures available.");
      scheduleAutoEndTurn();
    }
  }

  function endTurn() {
    clearAutoEndTimer();
    hideThreat();
    clearHighlights();
    if (checkGameOverAndMaybeStop()) return;
    var tri = E.checkTriumph(game, "white");
    if (tri) { declareWin("white", "triumph", tri); return; }
    var rec = E.recordPosition(tracker, game, "black");
    if (rec.draw) { declareDraw(rec.draw); return; }
    warnAboutDraw(rec);
    game.turn = "black";
    phase = "ai-thinking";
    selectedPieceId = null; legalMoves = []; captureOpps = [];
    setStatus("The opponent ponders its move...");
    renderAll();
    setTimeout(runAITurn, 650 + Math.random() * 450);
  }

  function runAITurn() {
    var depth = difficulty === "scholar" ? 2 : 1;
    var randomness = difficulty === "scholar" ? 0.08 : 0.35;
    var move = E.chooseAIMove(game, "black", { depth: depth, randomness: randomness, counts: tracker.counts });
    if (!move) { addLog("The opponent has no legal moves and forfeits the turn."); finishAITurn(); return; }
    var piece = game.pieces[move.pieceId];
    var fromN = squareName(piece.r, piece.c);
    var res = E.applyMove(game, move.pieceId, move.toR, move.toC);
    var toN = squareName(move.toR, move.toC);
    if (res.assaultedId) {
      var target = game.pieces[res.assaultedId];
      playSound("assault");
      addLog("\u2694 The opponent's " + describePiece(piece) + " assaulted your " + describePiece(target) + " at " + toN + ".");
    } else {
      playSound("move");
      addLog("The opponent's " + describePiece(piece) + " moved from " + fromN + " to " + toN + ".");
    }
    renderAll();
    if (checkGameOverAndMaybeStop()) return;
    executeAICapturesSequentially();
  }

  function executeAICapturesSequentially() {
    var opps = E.findCaptureOpportunities(game, "black");
    if (opps.length === 0) { finishAITurn(); return; }
    var opp = opps[0];
    var target = game.pieces[opp.targetId];
    setTimeout(function () {
      E.applyCapture(game, "black", opp.targetId);
      playSound("capture");
      addLog(capitalize(opp.type) + "! The opponent's pieces (" + opp.detail + ") captured your " + describePiece(target) + ".");
      renderAll();
      if (checkGameOverAndMaybeStop()) return;
      executeAICapturesSequentially();
    }, 550);
  }

  function finishAITurn() {
    var tri = E.checkTriumph(game, "black");
    if (tri) { declareWin("black", "triumph", tri); return; }
    var rec = E.recordPosition(tracker, game, "white");
    if (rec.draw) { declareDraw(rec.draw); return; }
    warnAboutDraw(rec);
    game.turn = "white"; phase = "select";
    setStatus("Your move: select one of your pieces.");
    if (tour.step === 3) { tour.step = 4; renderCoach(); }
    updateThreat();
    renderAll();
  }

  function checkGameOverAndMaybeStop() {
    var winnerSide = E.checkElimination(game);
    if (winnerSide) { declareWin(winnerSide, "elimination", null); return true; }
    return false;
  }

  /* ---------- win handling ---------- */
  function declareWin(side, reason, detail) {
    phase = "over";
    clearAutoEndTimer();
    clearHighlights(); clearSelection(); hideThreat(); endTour(true);
    renderAll();
    var humanWon = side === "white";
    playSound(humanWon ? "win" : "lose");
    var title = document.getElementById("victoryTitle");
    var detailEl = document.getElementById("victoryDetail");
    var harmonyRow = document.getElementById("harmonyRow");
    harmonyRow.innerHTML = "";
    if (reason === "elimination") {
      title.textContent = humanWon ? "Victory by Elimination!" : "Defeat by Elimination";
      detailEl.textContent = humanWon
        ? "You have captured every piece in the opponent's army. Well fought!"
        : "The opponent has captured your entire army. The board falls silent.";
      addLog(humanWon ? "You have won by total elimination of the enemy army!" : "You have been eliminated. The opponent wins.");
    } else {
      title.textContent = humanWon ? "Victory by Harmony!" : "The Opponent Achieves Harmony";
      detailEl.textContent = (humanWon ? "You" : "The opponent") + " arranged three pieces into " + withArticle(detail.kind) + " progression on enemy territory, the most celebrated victory in the Philosophers' Game.";
      detail.pieces.forEach(function (id) {
        var p = game.pieces[id];
        harmonyRow.appendChild(pieceEl(p, true));
      });
      addLog((humanWon ? "You have" : "The opponent has") + " achieved " + withArticle(detail.kind) + " Harmony. Victory!");
    }
    document.getElementById("victoryOverlay").classList.add("show");
  }

  /* ---------- Harmony threat warning ---------- */
  function hideThreat() {
    threatInfo = null;
    document.getElementById("threatBar").hidden = true;
  }
  // called at the start of the player's turn: can the opponent complete a Harmony next move?
  function updateThreat() {
    var bar = document.getElementById("threatBar");
    var threats = E.findHarmonyThreats(game, "black");
    if (!threats.length) { hideThreat(); return; }
    var t = threats[0];
    var mover = game.pieces[t.move.pieceId];
    threatInfo = { pieceIds: t.pieces, dest: { r: t.move.toR, c: t.move.toC } };
    var kind = withArticle(t.kind);
    var text = " On its next move the opponent can slide its " + describePiece(mover) + " to " + squareName(t.move.toR, t.move.toC) +
      ", lining up " + t.values.join(", ") + " as " + kind + " Harmony, and win. Capture or block one of the ringed pieces, or press Hint.";
    if (threats.length > 1) text += " (" + (threats.length - 1) + " other " + (threats.length === 2 ? "way" : "ways") + " exist too.)";
    bar.textContent = "";
    var b = document.createElement("b"); b.textContent = "Danger!";
    bar.appendChild(b);
    bar.appendChild(document.createTextNode(text));
    bar.hidden = false;
    playSound("warn");
    addLog("Warning: the opponent threatens " + kind + " Harmony (" + t.values.join(", ") + ") next move.");
  }

  /* ---------- draws ---------- */
  function warnAboutDraw(rec) {
    if (rec.count === 2) {
      addLog("This position has now occurred twice. If it happens a third time, the game ends in a draw.");
    } else if (rec.quiet === E.DRAW_QUIET_PLIES - 10) {
      addLog("No piece has been captured for a long while. Five more moves each without a capture will end the game in a draw.");
    }
  }

  function declareDraw(reason) {
    phase = "over";
    clearAutoEndTimer();
    clearHighlights(); clearSelection(); hideThreat(); endTour(true);
    renderAll();
    playSound("hint");
    document.getElementById("victoryTitle").textContent = "A Draw";
    document.getElementById("harmonyRow").innerHTML = "";
    var detailEl = document.getElementById("victoryDetail");
    if (reason === "repetition") {
      detailEl.textContent = "The same position has now appeared three times. Neither army can make progress, so the scholars call the game even.";
      addLog("Draw: the same position appeared three times.");
    } else {
      detailEl.textContent = "Forty moves each have passed with no capture. Neither army has made progress, so the scholars call the game even.";
      addLog("Draw: forty moves each with no capture.");
    }
    document.getElementById("victoryOverlay").classList.add("show");
  }

  /* ---------- hint ---------- */
  function giveHint() {
    if (phase === "select") {
      var threats = E.findHarmonyThreats(game, "black");
      var defenders = threats.length ? E.findDefensiveMoves(game, "white") : [];
      var best = defenders.length ? defenders[0].move : E.chooseAIMove(game, "white", { depth: 2, randomness: 0, counts: tracker.counts });
      if (!best) { setStatus("No moves available to suggest."); return; }
      clearHighlights();
      hintSrc = { r: game.pieces[best.pieceId].r, c: game.pieces[best.pieceId].c };
      hintDest = { r: best.toR, c: best.toC };
      var piece = game.pieces[best.pieceId];
      var s2 = E.cloneState(game);
      E.applyMove(s2, best.pieceId, best.toR, best.toC);
      var opps = E.findCaptureOpportunities(s2, "white");
      var msg;
      if (defenders.length) msg = "The opponent is about to complete a Harmony. The Court Mathematician advises: move your " + describePiece(piece) + " to " + squareName(best.toR, best.toC) + ", which leaves them no way to finish it next turn.";
      else if (threats.length) msg = "The opponent threatens a Harmony and no single move stops it. The Court Mathematician suggests your best chance: move your " + describePiece(piece) + " to " + squareName(best.toR, best.toC) + ".";
      else msg = "The Court Mathematician suggests: move your " + describePiece(piece) + " to " + squareName(best.toR, best.toC) + ".";
      if (best.type === "assault") msg += " This strikes an equal-valued foe by Assault!";
      else if (opps.length > 0) msg += " This sets up a " + opps[0].type + " on their " + describePiece(game.pieces[opps[0].targetId]) + " (" + opps[0].detail + ").";
      playSound("hint");
      setStatus(msg);
      renderBoard();
    } else if ((phase === "captures" || phase === "post-move-none") && captureOpps.length > 0) {
      var sorted = captureOpps.slice().sort(function (a, b) { return game.pieces[b.targetId].value - game.pieces[a.targetId].value; });
      var b = sorted[0];
      var target = game.pieces[b.targetId];
      playSound("hint");
      setStatus("The Court Mathematician suggests: claim their " + describePiece(target) + " first, by " + b.type + " (" + b.detail + ").");
    } else {
      playSound("hint");
      setStatus("No advice needed right now. Finish your current action, then ask again.");
    }
  }

  /* ---------- events ---------- */
  boardEl.addEventListener("click", function (e) {
    var btn = e.target.closest(".sq");
    if (!btn) return;
    onSquareClick(+btn.dataset.r, +btn.dataset.c);
  });

  function onSquareClick(r, c) {
    if (phase === "ai-thinking" || phase === "over") return;
    if (tourActive() && !tourAllows(r, c)) { tourNudge(); return; }
    var id = game.board[r][c];
    if (phase === "select") {
      if (id && game.pieces[id].side === "white") selectPiece(id);
      return;
    }
    if (phase === "targeting") {
      if (id === selectedPieceId) {
        clearSelection(); clearHighlights(); phase = "select"; setStatus("Select one of your pieces to move.");
        if (tour.step === 2) { tour.step = 1; renderCoach(); }
        renderAll(); return;
      }
      if (id && game.pieces[id].side === "white") { selectPiece(id); return; }
      var mv = legalMoves.find(function (m) { return m.r === r && m.c === c; });
      if (mv) doHumanMove(selectedPieceId, r, c);
      return;
    }
    if (phase === "captures" || phase === "post-move-none") {
      if (id && capturableTargets[id]) doCapture(id);
      return;
    }
  }

  document.getElementById("btnEndTurn").addEventListener("click", endTurn);
  document.getElementById("btnHint").addEventListener("click", giveHint);
  /* ---------- volume: the Sound button opens a small slider panel ---------- */
  var btnSound = document.getElementById("btnSound");
  var volPop = document.getElementById("volPop");
  var volSlider = document.getElementById("volSlider");
  var btnMute = document.getElementById("btnMute");
  function refreshSoundUI() {
    var silent = !soundOn || volume === 0;
    btnSound.querySelector(".ico").textContent = silent ? "\u{1F507}" : (volume < 0.4 ? "\u{1F509}" : "\u{1F50A}");
    btnMute.textContent = soundOn ? "Mute" : "Unmute";
    volSlider.value = Math.round(volume * 100);
  }
  function placeVolPop() { // sit just under the Sound button, kept inside the toolbar
    var bar = volPop.parentNode;
    var left = btnSound.offsetLeft + btnSound.offsetWidth / 2 - volPop.offsetWidth / 2;
    left = Math.max(0, Math.min(left, bar.clientWidth - volPop.offsetWidth));
    volPop.style.left = left + "px";
    volPop.style.top = (btnSound.offsetTop + btnSound.offsetHeight + 6) + "px";
  }
  function closeVolPop() { volPop.classList.remove("show"); btnSound.setAttribute("aria-expanded", "false"); }
  btnSound.setAttribute("aria-haspopup", "true");
  btnSound.setAttribute("aria-expanded", "false");
  btnSound.addEventListener("click", function (e) {
    e.stopPropagation();
    if (volPop.classList.contains("show")) { closeVolPop(); return; }
    volPop.classList.add("show"); placeVolPop(); btnSound.setAttribute("aria-expanded", "true");
  });
  volPop.addEventListener("click", function (e) { e.stopPropagation(); });
  document.addEventListener("click", closeVolPop);
  volSlider.addEventListener("input", function () {
    volume = volSlider.value / 100;
    if (volume > 0) soundOn = true; // moving the slider up un-mutes
    if (synth) synth.setVolume(volume);
    try { localStorage.setItem(VOL_KEY, String(volume)); } catch (e) { /* ignore */ }
    refreshSoundUI();
  });
  volSlider.addEventListener("change", function () { playSound("toggle"); }); // let you hear the new level
  btnMute.addEventListener("click", function () {
    soundOn = !soundOn;
    if (soundOn && volume === 0) { volume = 0.5; if (synth) synth.setVolume(volume); }
    refreshSoundUI();
    if (soundOn) playSound("toggle");
  });
  refreshSoundUI();
  function gameInProgress() {
    return Object.keys(game.pieces).some(function (id) {
      var p = game.pieces[id];
      return !p.alive || p.r !== (p.side === "white" ? 7 : 0);
    });
  }
  document.getElementById("btnNewGame").addEventListener("click", function () {
    if (gameInProgress() && !confirm("Start a new game? Your current match will be lost.")) return;
    resetGame();
  });
  document.getElementById("btnTour").addEventListener("click", function () {
    if (gameInProgress() && !confirm("The tour starts from a fresh board. Start a new game? Your current match will be lost.")) return;
    document.getElementById("victoryOverlay").classList.remove("show");
    resetGame();
    startTour();
  });
  document.getElementById("btnPlayAgain").addEventListener("click", function () {
    document.getElementById("victoryOverlay").classList.remove("show");
    resetGame();
  });

  document.getElementById("btnRules").addEventListener("click", function () { document.getElementById("rulesOverlay").classList.add("show"); });
  document.getElementById("rulesClose").addEventListener("click", function () { document.getElementById("rulesOverlay").classList.remove("show"); });
  document.getElementById("rulesOverlay").addEventListener("click", function (e) { if (e.target === this) this.classList.remove("show"); });

  var difficultySeg = document.getElementById("difficultySeg");
  var btnLevel = document.getElementById("btnLevel");
  function setDifficulty(d) {
    difficulty = d;
    Array.prototype.forEach.call(difficultySeg.children, function (c) { c.classList.toggle("active", c.dataset.diff === d); });
    btnLevel.querySelector(".lbl").textContent = capitalize(d);
  }
  difficultySeg.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-diff]");
    if (b) setDifficulty(b.dataset.diff);
  });
  btnLevel.addEventListener("click", function () { setDifficulty(difficulty === "apprentice" ? "scholar" : "apprentice"); });

  /* ---------- captured pieces popup ---------- */
  var capsOverlay = document.getElementById("capsOverlay");
  function showCaptures(side) {
    var list = side === "white" ? game.capturedByWhite : game.capturedByBlack;
    var box = document.getElementById("capsList"); box.innerHTML = "";
    var total = 0;
    list.forEach(function (p) { total += p.value; box.appendChild(pieceEl(p, true)); });
    document.getElementById("capsTitle").textContent = side === "white" ? "Your captures" : "Their captures";
    document.getElementById("capsSum").textContent = list.length === 0
      ? (side === "white" ? "You have not captured anything yet." : "They have not captured anything yet.")
      : list.length + (list.length === 1 ? " piece" : " pieces") + " taken, total value " + total + ": " +
        list.map(describePiece).join(", ") + ".";
    capsOverlay.classList.add("show");
  }
  document.getElementById("chipYou").addEventListener("click", function () { showCaptures("white"); });
  document.getElementById("chipThem").addEventListener("click", function () { showCaptures("black"); });
  document.getElementById("capsClose").addEventListener("click", function () { capsOverlay.classList.remove("show"); });
  capsOverlay.addEventListener("click", function (e) { if (e.target === capsOverlay) capsOverlay.classList.remove("show"); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { closeVolPop(); capsOverlay.classList.remove("show"); document.getElementById("rulesOverlay").classList.remove("show"); }
  });

  /* ---------- the header rolls up like a scroll on phones ---------- */
  var banner = document.getElementById("banner");
  var headerAutoRolled = false;
  var narrowMQ = window.matchMedia ? window.matchMedia("(max-width: 640px)") : null;
  function isNarrow() { return !!(narrowMQ && narrowMQ.matches); }
  function setHeaderRolled(on) {
    banner.classList.toggle("rolled", on);
    banner.setAttribute("aria-expanded", String(!on));
  }
  function syncBannerAccess() { // only a button on phones; on larger screens it is plain decoration
    if (isNarrow()) {
      banner.setAttribute("role", "button"); banner.setAttribute("tabindex", "0");
      banner.setAttribute("aria-label", "Title banner. Press to roll it up or unroll it.");
      banner.setAttribute("aria-expanded", String(!banner.classList.contains("rolled")));
    } else {
      ["role", "tabindex", "aria-label", "aria-expanded"].forEach(function (a) { banner.removeAttribute(a); });
    }
  }
  function toggleHeader() { if (isNarrow()) setHeaderRolled(!banner.classList.contains("rolled")); }
  banner.addEventListener("click", toggleHeader);
  banner.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleHeader(); }
  });
  if (narrowMQ && narrowMQ.addEventListener) narrowMQ.addEventListener("change", syncBannerAccess);
  syncBannerAccess();

  function resetGame() {
    clearAutoEndTimer();
    endTour(false);
    game = E.initialState();
    tracker = E.newTracker(game);
    hideThreat();
    phase = "select";
    clearSelection(); clearHighlights();
    captureOpps = [];
    clearLog();
    addLog("A new game begins. You lead the gold army (mostly even); the opponent leads the oxblood army (mostly odd).");
    setStatus("Your move: select one of your pieces.");
    renderAll();
  }

  /* ---------- init ---------- */
  // the example pieces in the rules window are plain HTML, so give them artwork too
  Array.prototype.forEach.call(document.querySelectorAll(".piece"), function (d) {
    if (d.querySelector("svg")) return;
    var shape = ["circle", "triangle", "square", "pyramid"].filter(function (k) { return d.classList.contains(k); })[0];
    addArt(d, d.classList.contains("white") ? "white" : "black", shape);
  });
  buildBoardDom();
  addLog("A new game begins. You lead the gold army (mostly even); the opponent leads the oxblood army (mostly odd).");
  renderAll();
  var tourSeen = false;
  try { tourSeen = localStorage.getItem(TOUR_KEY) === "1"; } catch (e) { /* storage unavailable: offer the tour */ }
  if (!tourSeen) startTour();
})();
