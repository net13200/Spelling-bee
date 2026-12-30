/* The recorded voice. tools/voice/build.py makes one clip for every line of the
 * app and joins the clips in a few packs (voice/*.pack), listed in voice/clips.json:
 *   { packs: { name: file }, clips: { key: [pack, start, length, id] } }
 * A key is the line's words with niqqud, without punctuation. A text with no
 * clip of its own (a number over 100, a spelled word) is put together from
 * clips and played as one file, so there are no gaps. */
const HOME = "voice/";
const CACHE = "hebrew-voice"; // kept between versions; old packs are removed below

export const keyOf = (t) =>
  t
    .replace(/[^\u05B0-\u05BC\u05C1\u05C2\u05C7א-ת0-9a-z'־… ]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

/* The clips that say this text: always the longest run of words that has one.
 * null when some word has none. */
export function find(clips, text) {
  const w = keyOf(text).split(" ").filter(Boolean);
  const out = [];
  for (let i = 0; i < w.length; ) {
    let j = w.length;
    while (j > i && !Object.hasOwn(clips, w.slice(i, j).join(" "))) j--;
    if (j === i) return null;
    out.push(w.slice(i, j).join(" "));
    i = j;
  }
  return out;
}

let list = null;
const packs = new Map(); // name → promise of its bytes
let asked = null;
const ready = (file = "clips.json", cache = "default") =>
  (asked ??= fetch(HOME + file, { cache })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("voice: " + r.status))))
    .then((l) => (list = l))
    .catch((e) => ((asked = null), console.warn(e))));

/* For listen.html: the list as it is on the site now, not the one kept for offline play. */
export async function newest() {
  asked = null;
  await ready("clips.json?now", "no-cache");
  return list;
}

async function get(file) {
  const store = await globalThis.caches?.open(CACHE).catch(() => null);
  const had = await store?.match(HOME + file).catch(() => null);
  if (had) return had.arrayBuffer();
  const r = await fetch(HOME + file);
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  await store?.put(HOME + file, r.clone()).catch(() => {});
  return r.arrayBuffer();
}
function pack(name) {
  if (!packs.has(name)) {
    const p = get(list.packs[name]);
    packs.set(name, p);
    p.catch(() => packs.delete(name)); // asked for again next time
  }
  return packs.get(name);
}

/* Brings all the packs, the named ones first, and forgets those of older versions. */
export async function load(...first) {
  await ready();
  if (!list) return;
  for (const name of [...first.filter((x) => list.packs[x]), ...Object.keys(list.packs).filter((x) => !first.includes(x))]) await pack(name).catch((e) => console.warn(e));
  const store = await globalThis.caches?.open(CACHE).catch(() => null);
  const now = Object.values(list.packs);
  for (const q of (await store?.keys()) || []) if (!now.some((f) => q.url.endsWith("/" + f))) store.delete(q);
}

/* One sound file that says all the texts, or null when there is no clip for
 * them or their pack does not arrive in time. */
export async function sound(texts, patience = 8000) {
  const work = (async () => {
    await ready();
    if (!list) return null;
    const keys = find(list.clips, texts.join(" "));
    if (!keys) return console.warn("no clip:", texts.join(" ")), null;
    const parts = await Promise.all(
      keys.map(async (k) => {
        const [p, at, size] = list.clips[k];
        return new Uint8Array(await pack(p), at, size);
      })
    );
    return new Blob(parts, { type: "audio/mpeg" });
  })().catch((e) => (console.warn(e), null));
  return Promise.race([work, new Promise((r) => setTimeout(r, patience, null))]);
}
