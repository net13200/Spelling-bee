/* Every Hebrew line the game can say, collected from js/words.js, so that each has a clip.
 * The game puts its sentences together from these pieces (see SAY in words.js), and
 * js/voice.js joins the clips of the pieces into one sound. after: silence after a clip, in seconds. */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { keyOf } from "../../js/voice.js";

function data() {
  const ctx = { window: {} };
  vm.runInNewContext(readFileSync(new URL("../../js/words.js", import.meta.url), "utf8"), ctx);
  return ctx.window.Game.data;
}

export function lines() {
  const D = data();
  const out = new Map();
  const add = (pack, title, text, after = /[.!?]$/.test(text) ? 0.22 : 0.06) => {
    const key = keyOf(text);
    if (!key) throw new Error("empty line in " + pack);
    if (!out.has(key)) out.set(key, { key, say: text, pack, title, after });
  };
  const S = D.SAY;
  const main = (t, after) => add("main", "הוראות, משוב ורמזים", t, after);
  S.praise.forEach((t) => main(t));
  [S.wordIs, S.wordWas, S.write].forEach((t) => main(t, 0.15));
  [S.almost, S.tryWordAgain, S.otherLetter, S.whichMissing, S.finalOnly, S.tryAgain, S.roundDone, S.newGame].forEach((t) => main(t));
  [S.weWrite, S.midWrite, S.endWrite, S.soundsLike, S.butInWord].forEach((t) => main(t));
  Object.values(D.CATEGORIES).forEach((c) => add("main", "הוראות, משוב ורמזים", `${S.clue} ${c.say}.`));
  Object.values(S.count).forEach((t) => add("main", "הוראות, משוב ורמזים", t));
  // Letter names, said one after another when a word is spelled.
  Object.values(D.LETTERS).forEach((t) => add("letters", "שמות האותיות", t, 0.25));
  D.WORDS.forEach((x) => add("words", "המילים", x.n, 0.3));
  D.WORDS.forEach((x) => add("sentences", "המשפטים", x.s));
  return [...out.values()];
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(lines(), null, 1));
