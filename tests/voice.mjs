/* Every sentence the game can say must be made of recorded clips.
 * Run: node tests/voice.mjs   (also runs the kit's missing.mjs check) */
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { find } from "../js/voice.js";
import "../tools/voice/missing.mjs";

const ctx = { window: {} };
vm.runInNewContext(readFileSync(new URL("../js/words.js", import.meta.url), "utf8"), ctx);
const D = ctx.window.Game.data;
const T = D.SAY;
const { clips } = JSON.parse(readFileSync(new URL("../voice/clips.json", import.meta.url), "utf8"));
const name = (ch) => D.LETTERS[ch];
const spell = (w) => [...w].map(name).join(", ");

const said = [];
const say = (...t) => said.push(t.flat().filter(Boolean).join(" "));
T.praise.forEach((p) => say(T.roundDone, p));
say(T.roundDone, T.newGame);
say(T.tryAgain);
say(T.finalOnly);
for (const x of D.WORDS) {
  const L = [...x.w];
  say(`${T.clue} ${D.CATEGORIES[x.c].say}.`, T.count[L.length]);
  T.praise.forEach((p) => say(p, T.wordIs, x.n, spell(x.w)));
  say(T.wordWas, x.n, spell(x.w), x.n);
  say(T.write, x.n, x.s, x.n);
  say(x.s, x.n);
  say(T.whichMissing, x.n);
  say(T.praise[0], x.n, spell(x.w));
  say(x.n, spell(x.w));
  for (const want of L) {
    for (const got of [...D.ALEPHBET, ...D.FINALS]) {
      if (got === want) continue;
      say(T.almost, [want === D.base(want) ? T.midWrite : T.endWrite, name(want)], T.weWrite, x.n, spell(x.w), T.tryWordAgain);
      say(T.almost, [name(got), T.soundsLike, name(want), T.butInWord, x.n, T.weWrite, name(want)], T.weWrite, x.n, spell(x.w), T.tryWordAgain);
      say(name(got), T.soundsLike, name(want), T.butInWord, x.n, T.otherLetter);
      say(T.endWrite, name(want));
    }
  }
}
const gaps = [...new Set(said.filter((t) => !find(clips, t)))];
if (gaps.length) {
  console.error("no clips for:\n  " + gaps.slice(0, 20).join("\n  "));
  process.exit(1);
}
console.log(`all ${new Set(said).size} sentences the game can say are made of clips`);
