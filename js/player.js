/* Plays the recorded voice; the device's own Hebrew voice speaks only when the clips have not arrived.
 *   unlock()           call on every pointerdown and click: iPhone allows sound only after a touch
 *   await say(text)    text or a list of texts, said as one sentence; true when finished,
 *                      false when something newer was said, null when nothing could be heard (show the text)
 *   hush()             stops */
import { sound } from "./voice.js";

const player = new Audio(); // one for everything: once a tap has started it, iPhone lets it go on
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
const synth = window.speechSynthesis;
let primed = false;
let turn = 0;
let finish = null; // ends the clip that plays now

export function unlock() {
  if (primed) return;
  player.src = SILENCE;
  player.play().then(() => (primed = true), () => {});
}

function play(blob) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const done = (ok) => {
      if (finish !== done) return;
      finish = null;
      clearTimeout(guard);
      player.onended = player.onerror = null;
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    const guard = setTimeout(done, 4000 + blob.size / 5, true); // 5 bytes a millisecond; never hang on a lost "ended"
    finish = done;
    primed = true;
    player.onended = () => done(true);
    player.onerror = () => done(false);
    player.src = url;
    player.play().catch(() => done(false));
  });
}

function device(text) {
  const voice = synth?.getVoices().find((v) => /^(he|iw)/i.test(v.lang));
  if (!voice) return Promise.resolve(false);
  return new Promise((resolve) => {
    const u = Object.assign(new SpeechSynthesisUtterance(text), { lang: "he-IL", voice, rate: 0.85 });
    const guard = setTimeout(resolve, 1500 + text.length * 190, true);
    u.onend = u.onerror = () => (clearTimeout(guard), resolve(true));
    setTimeout(() => synth.speak(u), 60); // Safari drops a speak() right after cancel()
  });
}

export function hush() {
  turn++;
  synth?.cancel();
  if (finish) player.pause(), finish(true);
}

export async function say(texts) {
  hush();
  const mine = turn;
  texts = [texts].flat();
  const clip = await sound(texts);
  if (mine !== turn) return false;
  const ok = (clip && (await play(clip))) || (mine === turn && (await device(texts.join(" "))));
  return mine === turn ? ok || null : false;
}
