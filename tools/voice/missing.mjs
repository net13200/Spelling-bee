/* Put this in the app's tests: fails when a line has no clip, or has no niqqud. */
import { readFileSync } from "node:fs";
import { lines } from "./lines.mjs";
const { clips } = JSON.parse(readFileSync(new URL("../../voice/clips.json", import.meta.url), "utf8"));
const all = lines();
const gone = all.filter((x) => !clips[x.key]).map((x) => x.key);
const bare = all.filter((x) => x.key.split(" ").some((w) => (w.match(/[א-ת]/g) || []).length > 1 && !/[\u05B0-\u05BC\u05C1\u05C2\u05C7]/.test(w))).map((x) => x.key);
if (gone.length) console.error("no clip (run build.py):\n  " + gone.join("\n  "));
if (bare.length) console.error("a word without niqqud:\n  " + bare.join("\n  "));
if (gone.length || bare.length) process.exit(1);
console.log(`all ${all.length} lines have a clip and niqqud`);
