/* Sound effects, synthesized with WebAudio so nothing needs downloading.
 * Speech is the recorded voice in js/voice.js and js/player.js. */
(() => {
  "use strict";

  const Game = (window.Game = window.Game || {});
  let ctx = null;

  // ---------- Sound effects ----------
  function audioCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, start, dur, type = "sine", gain = 0.18) {
    const c = audioCtx();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    const t0 = c.currentTime + start;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  const sfx = {
    correct() {
      tone(784, 0, 0.18, "triangle");
      tone(1175, 0.1, 0.28, "triangle");
    },
    soft() {
      // A gentle, non-punishing "hmm" for a wrong answer.
      tone(330, 0, 0.22, "sine", 0.12);
      tone(294, 0.14, 0.26, "sine", 0.1);
    },
    pop() {
      // A balloon popping: a short noise burst.
      const c = audioCtx();
      if (!c) return;
      const len = Math.floor(c.sampleRate * 0.12);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const src = c.createBufferSource();
      const g = c.createGain();
      g.gain.value = 0.35;
      src.buffer = buf;
      src.connect(g).connect(c.destination);
      src.start();
    },
    tap() {
      tone(660, 0, 0.06, "sine", 0.08);
    },
    sticker() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.3, "triangle", 0.15));
    },
  };

  // iOS only lets audio start from a user gesture; call this from one.
  function unlock() {
    audioCtx();
  }

  Game.audio = { sfx, unlock };
})();
