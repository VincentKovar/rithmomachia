// Page tests: opens index.html in a simulated browser (jsdom) and plays it by clicking.
// Timers are sped up and the computer's randomness is seeded, so runs are quick and repeatable.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { JSDOM } = require("jsdom");

function seeded(seed) {
  let a = seed;
  return function () { // small, well-known seeded random number generator (mulberry32)
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function openGame(opts) {
  opts = opts || {};
  const errors = [];
  const dom = await JSDOM.fromFile(path.join(__dirname, "..", "index.html"), {
    runScripts: "dangerously", resources: "usable", pretendToBeVisual: true,
    beforeParse(w) {
      const st = w.setTimeout.bind(w);
      w.setTimeout = (fn, ms) => st(fn, Math.min(ms || 0, 4));
      w.confirm = () => true;
      if (opts.storage || opts.volume) { // jsdom has no storage for local files, so give the page a simple stand-in
        const store = {};
        if (opts.volume) store.rithmo_volume = opts.volume;
        Object.defineProperty(w, "localStorage", { value: {
          getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; },
        } });
      }
      w.Math.random = seeded(opts.seed || 1);
      if (opts.narrow) w.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
      w.addEventListener("error", (e) => errors.push(String(e.message)));
    },
  });
  const w = dom.window, d = w.document;
  if (d.readyState !== "complete") await new Promise((r) => w.addEventListener("load", r));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const api = {
    w, d, errors, wait,
    click: (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true })),
    sq: (r, c) => d.querySelector('.sq[data-r="' + r + '"][data-c="' + c + '"]'),
    $: (id) => d.getElementById(id),
    step: () => d.getElementById("coachStep").textContent,
    close: () => w.close(),
    gameOver: () => d.getElementById("victoryOverlay").classList.contains("show"),
    // wait until the computer has answered and it is the player's turn again (or the game ended)
    async myTurn() {
      for (let i = 0; i < 200; i++) {
        if (api.gameOver()) return false;
        if (!/ponders/.test(d.getElementById("statusText").textContent)) return true;
        await wait(10);
      }
      throw new Error("the computer never finished its move");
    },
  };
  return api;
}

test("page loads with no errors and a full board of drawn pieces", async () => {
  const g = await openGame();
  try {
    assert.equal(g.d.querySelectorAll(".sq").length, 64);
    assert.equal(g.d.querySelectorAll(".sq .piece").length, 16);
    assert.equal(g.d.querySelectorAll(".piece svg").length > 16, true, "pieces carry their drawn artwork");
    assert.deepEqual(g.errors, []);
  } finally { g.close(); }
});

test("guided first move walks a newcomer through the opening, step by step", async () => {
  const g = await openGame();
  try {
    assert.match(g.step(), /guided/i, "the tour starts for a first-time visitor");
    g.click(g.sq(7, 0));
    assert.equal(g.d.querySelector(".sq.selected"), null, "board is locked behind the welcome card");
    g.click(g.$("coachNext"));
    assert.match(g.step(), /Step 1 of 3/);
    assert.ok(g.sq(7, 0).classList.contains("tour-piece"));
    g.click(g.sq(7, 1));
    assert.equal(g.d.querySelector(".sq.selected"), null, "other pieces are ignored in step 1");
    g.click(g.sq(7, 0));
    assert.match(g.step(), /Step 2 of 3/);
    assert.ok(g.sq(6, 1).classList.contains("tour-dest"));
    g.click(g.sq(6, 0));
    assert.ok(g.sq(7, 0).classList.contains("selected"), "other squares are ignored in step 2");
    g.click(g.sq(7, 0));
    assert.match(g.step(), /Step 1 of 3/, "tapping the piece again goes back a step");
    g.click(g.sq(7, 0)); g.click(g.sq(6, 1));
    assert.ok(g.sq(6, 1).querySelector(".piece.white.circle"), "the guided move is played");
    assert.match(g.step(), /Step 3 of 3/);
    for (let i = 0; i < 200 && !/Well done/.test(g.step()); i++) await g.wait(10);
    assert.match(g.step(), /Well done/);
    g.click(g.$("coachNext"));
    assert.equal(g.$("coachBar").hidden, true);
    assert.deepEqual(g.errors, []);
  } finally { g.close(); }
});

test("skipping the tour frees the board; the Tour button and New Game behave", async () => {
  const g = await openGame();
  try {
    g.click(g.$("coachSkip"));
    assert.equal(g.$("coachBar").hidden, true);
    g.click(g.sq(7, 1));
    assert.ok(g.d.querySelector(".sq.selected"), "board is usable after skipping");
    g.click(g.d.querySelector(".sq.move-target")); await g.wait(30);
    g.click(g.$("btnTour"));
    assert.equal(g.$("coachBar").hidden, false, "the Tour button restarts the tour");
    assert.ok(g.sq(7, 0).querySelector(".piece.white.circle"), "from a fresh board");
    g.click(g.$("btnNewGame"));
    assert.equal(g.$("coachBar").hidden, true, "New Game ends the tour");
  } finally { g.close(); }
});

test("phone layout: header rolls up after the first move and unrolls on tap", async () => {
  const g = await openGame({ narrow: true });
  try {
    g.click(g.$("coachSkip"));
    const banner = g.$("banner");
    assert.equal(banner.classList.contains("rolled"), false);
    g.click(g.sq(7, 0)); g.click(g.d.querySelector(".sq.move-target"));
    assert.equal(banner.classList.contains("rolled"), true);
    g.click(banner);
    assert.equal(banner.classList.contains("rolled"), false, "tap unrolls it");
    g.click(banner);
    assert.equal(banner.classList.contains("rolled"), true, "tap rolls it up again");
    assert.equal(banner.getAttribute("role"), "button");
  } finally { g.close(); }
});

test("difficulty button and selector stay in step", async () => {
  const g = await openGame();
  try {
    g.click(g.$("coachSkip"));
    assert.equal(g.d.querySelector("#difficultySeg .active").dataset.diff, "apprentice");
    g.click(g.$("btnLevel"));
    assert.equal(g.d.querySelector("#difficultySeg .active").dataset.diff, "scholar");
    assert.equal(g.d.querySelector("#btnLevel .lbl").textContent, "Scholar");
    g.click(g.d.querySelector('#difficultySeg button[data-diff="apprentice"]'));
    assert.equal(g.d.querySelector("#btnLevel .lbl").textContent, "Apprentice");
  } finally { g.close(); }
});

test("the Hint button points at a real move", async () => {
  const g = await openGame();
  try {
    g.click(g.$("coachSkip"));
    g.click(g.$("btnHint"));
    assert.ok(g.d.querySelector(".sq.hint-src") && g.d.querySelector(".sq.hint-dest"), "source and destination are marked");
    assert.match(g.$("statusText").textContent, /Court Mathematician/);
  } finally { g.close(); }
});

test("a whole game by clicking: scores, captured-piece popup and ending all work", async () => {
  const g = await openGame({ seed: 7 });
  try {
    g.click(g.$("coachSkip"));
    let moves = 0, checkedPopup = false;
    while (!g.gameOver() && moves < 220) {
      if (!(await g.myTurn())) break;
      const end = g.$("btnEndTurn");
      if (end.style.display !== "none") {
        const cap = g.d.querySelector(".sq.capturable");
        g.click(cap || end); await g.wait(5); continue;
      }
      const target = g.d.querySelector(".sq.move-target, .sq.assault-target");
      if (target) { g.click(target); moves++; await g.wait(5); continue; }
      const mine = [...g.d.querySelectorAll(".sq")].filter((s) => s.querySelector(".piece.white"));
      g.click(mine[Math.floor(g.w.Math.random() * mine.length)]);
      // popups once something has been captured
      if (!checkedPopup && (+g.$("chipYouNum").textContent > 0 || +g.$("chipThemNum").textContent > 0)) {
        checkedPopup = true;
        g.click(g.$("chipYou"));
        assert.equal(g.d.querySelectorAll("#capsList .piece").length, g.d.querySelectorAll("#trayWhiteItems .piece").length);
        assert.equal(g.$("capsOverlay").classList.contains("show"), true);
        g.click(g.$("capsClose"));
        g.click(g.$("chipThem"));
        assert.equal(g.d.querySelectorAll("#capsList .piece").length, g.d.querySelectorAll("#trayBlackItems .piece").length);
        g.click(g.$("capsClose"));
        assert.equal(g.$("capsOverlay").classList.contains("show"), false);
      }
    }
    assert.ok(checkedPopup, "this seeded game should include at least one capture");
    assert.ok(g.gameOver() || moves >= 220);
    assert.deepEqual(g.errors, []);
  } finally { g.close(); }
});

test("the Sound button opens a volume panel, and the slider sets the level (zero is silent)", async () => {
  const g = await openGame({ storage: true });
  const pop = g.$("volPop"), slider = g.$("volSlider");
  assert.ok(!pop.classList.contains("show"), "panel starts closed");
  assert.equal(slider.value, "50", "default is half volume");
  g.click(g.$("btnSound"));
  assert.ok(pop.classList.contains("show"), "tapping Sound opens the panel");
  slider.value = "20";
  slider.dispatchEvent(new g.w.Event("input", { bubbles: true }));
  assert.equal(g.w.localStorage.getItem("rithmo_volume"), "0.2", "the level is remembered");
  assert.equal(g.$("btnSound").querySelector(".ico").textContent, "\u{1F509}", "icon shows a quiet speaker");
  assert.equal(g.d.getElementById("btnMute"), null, "there is no separate Mute button");
  slider.value = "0";
  slider.dispatchEvent(new g.w.Event("input", { bubbles: true }));
  assert.equal(g.$("btnSound").querySelector(".ico").textContent, "\u{1F507}", "icon shows muted at zero");
  slider.value = "70";
  slider.dispatchEvent(new g.w.Event("input", { bubbles: true }));
  assert.equal(g.$("btnSound").querySelector(".ico").textContent, "\u{1F50A}", "icon returns when raised");
  g.click(g.d.body);
  assert.ok(!pop.classList.contains("show"), "clicking elsewhere closes the panel");
  g.click(g.$("btnSound"));
  g.d.dispatchEvent(new g.w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.ok(!pop.classList.contains("show"), "Escape closes the panel");
  assert.deepEqual(g.errors, []);
  g.close();
});

test("a saved volume is restored when the page loads", async () => {
  const g = await openGame({ volume: "0.8" });
  assert.equal(g.$("volSlider").value, "80");
  g.close();
});
