// Checks that the game really is self-contained: no web addresses to load, every font file present.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

test("every font the stylesheet asks for is bundled in /fonts", () => {
  const css = read("css/styles.css");
  const files = [...css.matchAll(/url\('\.\.\/(fonts\/[^']+)'\)/g)].map((m) => m[1]);
  assert.ok(files.length >= 8, "expected the @font-face rules");
  files.forEach((f) => assert.ok(fs.existsSync(path.join(root, f)), f + " is missing"));
  ["Cinzel", "Cinzel-Decorative", "EB-Garamond"].forEach((n) => assert.ok(fs.existsSync(path.join(root, "fonts", "LICENSE-" + n + ".txt")), n + " licence file"));
});

test("nothing is loaded from the internet, so the game works offline", () => {
  ["index.html", "css/styles.css", "js/engine.js", "js/sound.js", "js/ui.js"].forEach((f) => {
    const text = read(f).replace(/http:\/\/www\.w3\.org\/\d+\/svg/g, ""); // the SVG namespace is a label, not a download
    assert.ok(!/https?:\/\//.test(text), f + " mentions a web address that would be fetched");
  });
});

test("the em dash is not used anywhere in the game's text", () => {
  ["index.html", "css/styles.css", "js/ui.js", "js/engine.js", "js/sound.js"].forEach((f) => {
    assert.ok(!/—|&mdash;/.test(read(f)), f + " contains an em dash");
  });
});
