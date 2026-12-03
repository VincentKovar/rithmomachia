/* ============================================================
   MEDIEVAL SOUND  (all synthesized with WebAudio, no audio files)
   Plucked strings (a lute-like Karplus-Strong model), church bells
   (inharmonic partials), a tabor drum, and a vowel-like choir drone.
   Notes come from the Dorian mode on D, the sound of much medieval music.
   ============================================================ */
var RithmoSound = (function () {
  var D = { D2: 73.42, D3: 146.83, A3: 220.0, Ab3: 207.65, D4: 293.66, F4: 349.23, A4: 440.0, D5: 587.33, F5: 698.46, A5: 880.0 };
  var SCALE = [293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25, 587.33]; // D4 to D5, Dorian

  function create(c, dest) {
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.25;
    var MASTER_MAX = 0.85; // loudness at full volume
    var master = c.createGain(); master.gain.value = MASTER_MAX * 0.25; // starts at the game's default of half volume
    var bus = c.createGain();
    var hall = c.createConvolver(); hall.buffer = hallImpulse(c);
    var wet = c.createGain(); wet.gain.value = 0.3;
    bus.connect(master); bus.connect(hall); hall.connect(wet); wet.connect(master);
    master.connect(comp); comp.connect(dest || c.destination);

    var pluckCache = {}, noise = null, lastIdx = 3;

    function hallImpulse(ctx) { // a short stone-hall echo made from fading noise
      var len = Math.floor(ctx.sampleRate * 1.8), buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = buf.getChannelData(ch);
        for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
      }
      return buf;
    }
    function noiseBuf() {
      if (noise) return noise;
      var len = Math.floor(c.sampleRate * 0.2); noise = c.createBuffer(1, len, c.sampleRate);
      var d = noise.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return noise;
    }
    function pluckBuf(freq) {
      var key = Math.round(freq * 10);
      if (pluckCache[key]) return pluckCache[key];
      var sr = c.sampleRate, n = Math.floor(sr * 1.6);
      var N = Math.max(2, Math.floor(sr / freq - 0.5)), real = sr / (N + 0.5);
      var line = new Float32Array(N), prev = 0, i;
      for (i = 0; i < N; i++) { prev = 0.55 * prev + 0.45 * (Math.random() * 2 - 1); line[i] = prev; } // softened pluck
      var buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0), idx = 0, peak = 0;
      for (i = 0; i < n; i++) {
        var nx = idx + 1; if (nx === N) nx = 0;
        var v = line[idx]; d[i] = v; if (Math.abs(v) > peak) peak = Math.abs(v);
        line[idx] = 0.9965 * 0.5 * (v + line[nx]); idx = nx;
      }
      var k = peak ? 0.9 / peak : 1, fade = Math.floor(sr * 0.2);
      for (i = 0; i < n; i++) d[i] *= k * (i > n - fade ? (n - i) / fade : 1);
      return (pluckCache[key] = { buf: buf, rate: freq / real });
    }
    function pluck(freq, when, gain) {
      var pb = pluckBuf(freq), src = c.createBufferSource();
      src.buffer = pb.buf; src.playbackRate.value = pb.rate;
      var lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3200;
      var g = c.createGain(); g.gain.value = gain == null ? 0.5 : gain;
      src.connect(lp); lp.connect(g); g.connect(bus); src.start(c.currentTime + (when || 0));
    }
    var PARTIALS = [[0.5, 0.7, 1.0], [1, 1, 0.9], [1.2, 0.6, 0.7], [1.5, 0.45, 0.55], [2, 0.5, 0.45], [2.5, 0.22, 0.3], [3.01, 0.15, 0.22]];
    function bell(freq, when, gain, dur) {
      var t0 = c.currentTime + (when || 0);
      PARTIALS.forEach(function (p) {
        [1, 1.004].forEach(function (det, k) {
          if (k && p[0] !== 1 && p[0] !== 0.5) return; // slight detune on the two lowest partials gives the bell its slow shimmer
          var o = c.createOscillator(); o.type = "sine"; o.frequency.value = freq * p[0] * det;
          var g = c.createGain(), a = gain * p[1] * (k ? 0.6 : 1) * 0.35, end = t0 + dur * p[2];
          g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(a, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, end);
          o.connect(g); g.connect(bus); o.start(t0); o.stop(end + 0.05);
        });
      });
    }
    function tabor(when, gain) {
      var t0 = c.currentTime + (when || 0);
      var o = c.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(150, t0); o.frequency.exponentialRampToValueAtTime(55, t0 + 0.14);
      var g = c.createGain(); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      o.connect(g); g.connect(bus); o.start(t0); o.stop(t0 + 0.3);
      var n = c.createBufferSource(); n.buffer = noiseBuf();
      var bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 0.8;
      var ng = c.createGain(); ng.gain.setValueAtTime(gain * 0.5, t0); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
      n.connect(bp); bp.connect(ng); ng.connect(bus); n.start(t0); n.stop(t0 + 0.1);
    }
    function voice(freq, when, dur, gain) { // one chanting voice: a sawtooth with vibrato, shaped by "ah" vowel filters
      var t0 = c.currentTime + (when || 0), t1 = t0 + dur;
      var o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = freq;
      var lfo = c.createOscillator(); lfo.frequency.value = 5.1;
      var lg = c.createGain(); lg.gain.value = freq * 0.005; lfo.connect(lg); lg.connect(o.frequency);
      var env = c.createGain(), att = Math.min(0.4, dur * 0.3);
      env.gain.setValueAtTime(0, t0); env.gain.linearRampToValueAtTime(gain, t0 + att);
      env.gain.setValueAtTime(gain, Math.max(t0 + att + 0.01, t1 - 0.7)); env.gain.linearRampToValueAtTime(0, t1);
      [[700, 5, 1], [1150, 6, 0.6], [2500, 8, 0.15]].forEach(function (f) {
        var bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f[0]; bp.Q.value = f[1];
        var fg = c.createGain(); fg.gain.value = f[2]; o.connect(bp); bp.connect(fg); fg.connect(env);
      });
      var body = c.createOscillator(); body.type = "triangle"; body.frequency.value = freq;
      var bg = c.createGain(); bg.gain.value = 0.25; body.connect(bg); bg.connect(env);
      env.connect(bus);
      [o, lfo, body].forEach(function (x) { x.start(t0); x.stop(t1 + 0.05); });
    }
    function nextNote() { // wander gently up and down the scale so moves sound like a tune, not a beep
      var step = Math.floor(Math.random() * 5) - 2;
      lastIdx = Math.max(0, Math.min(SCALE.length - 1, lastIdx + (step === 0 ? 1 : step)));
      return SCALE[lastIdx];
    }

    function play(kind) {
      if (kind === "move") { pluck(nextNote(), 0, 0.85); }
      else if (kind === "toggle") { pluck(D.A4, 0, 0.7); }
      else if (kind === "capture") { bell(D.A3, 0, 0.35, 1.8); pluck(D.D3, 0.02, 0.7); pluck(D.A3, 0.1, 0.5); }
      else if (kind === "assault") { tabor(0, 0.8); tabor(0.16, 0.6); bell(110, 0.05, 0.5, 2.4); pluck(D.D3, 0.06, 0.7); }
      else if (kind === "hint") { pluck(D.A4, 0, 0.45); pluck(D.D5, 0.11, 0.42); pluck(D.F5, 0.22, 0.4); }
      else if (kind === "warn") { bell(D.D3, 0, 0.45, 2.6); bell(D.Ab3, 0, 0.35, 2.6); bell(D.D3, 0.75, 0.3, 2.2); bell(D.Ab3, 0.75, 0.22, 2.2); }
      else if (kind === "win") {
        [D.D4, D.F4, D.A4, D.D5, D.F5, D.A5].forEach(function (f, i) { pluck(f, i * 0.13, 0.5); });
        [D.D3, D.A3, D.D4, D.A4].forEach(function (f) { voice(f, 0.7, 2.8, 0.5); });
        bell(D.D4, 0.7, 0.3, 3.2); bell(D.A4, 1.0, 0.22, 3.0);
      }
      else if (kind === "lose") {
        [D.A4, 392.0, D.F4, 329.63, D.D4].forEach(function (f, i) { pluck(f, i * 0.22, 0.5 - i * 0.04); });
        [D.D3, D.A3].forEach(function (f) { voice(f, 1.1, 2.4, 0.45); });
        bell(D.D2, 1.1, 0.5, 3.6);
      }
    }
    function setVolume(v) { // v runs 0 to 1; the squared curve makes the slider feel even to the ear
      v = Math.max(0, Math.min(1, +v || 0));
      var g = MASTER_MAX * v * v, now = c.currentTime || 0;
      if (master.gain.setTargetAtTime) master.gain.setTargetAtTime(g, now, 0.015); else master.gain.value = g;
    }
    return { play: play, setVolume: setVolume };
  }
  return { create: create };
})();

// lets the tests load this file in Node; browsers ignore it
if (typeof module !== "undefined" && module.exports) { module.exports = RithmoSound; }
