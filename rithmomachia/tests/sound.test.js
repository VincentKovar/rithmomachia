// The sound module (js/sound.js) needs a browser's WebAudio. Here a stand-in "fake speaker" is used
// to check that every sound plays without errors and actually schedules some noise.
const test = require("node:test");
const assert = require("node:assert/strict");
const RithmoSound = require("../js/sound.js");

function fakeAudio() {
  const log = { started: 0, nodes: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = (extra) => { log.nodes++; return Object.assign({ connect() {}, start() { log.started++; }, stop() {}, gain: param(), frequency: param(), Q: param(), playbackRate: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }, extra); };
  const ctx = {
    sampleRate: 44100, currentTime: 0, destination: {},
    createGain: () => node(), createOscillator: () => node(), createBiquadFilter: () => node(),
    createBufferSource: () => node(), createConvolver: () => node(), createDynamicsCompressor: () => node(),
    createBuffer: (ch, len) => { const data = Array.from({ length: ch }, () => new Float32Array(len)); return { getChannelData: (i) => data[i] }; },
  };
  return { ctx, log };
}

const KINDS = ["move", "toggle", "capture", "assault", "hint", "warn", "win", "lose"];

test("every game sound plays without errors and makes some noise", () => {
  KINDS.forEach((kind) => {
    const { ctx, log } = fakeAudio();
    const synth = RithmoSound.create(ctx);
    assert.doesNotThrow(() => synth.play(kind), kind);
    assert.ok(log.started > 0, kind + " should start at least one sound source");
  });
});

test("an unknown sound name is ignored rather than crashing", () => {
  const { ctx } = fakeAudio();
  assert.doesNotThrow(() => RithmoSound.create(ctx).play("no-such-sound"));
});

test("celebration and defeat are bigger than a plain move", () => {
  const count = (kind) => { const { ctx, log } = fakeAudio(); RithmoSound.create(ctx).play(kind); return log.started; };
  assert.ok(count("win") > count("move"));
  assert.ok(count("lose") > count("move"));
});
