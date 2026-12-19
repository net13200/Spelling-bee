/* Progress, saved on the device only.
 *
 * Words open by level: the next level opens once most words of the current
 * one have been solved in Hangman. The treasure chest and "what's missing"
 * use only words the child has already met in Hangman, so he sees a word
 * before he is asked to spell it. A word is "learned" once he spells it with
 * no mistakes in the treasure chest on two different days. Any mistake puts
 * the word first in line for that game's next round. */
(() => {
  "use strict";
  const Game = (window.Game = window.Game || {});
  const D = Game.data;
  const KEY = "secret-word-v1";

  const UNLOCK = { treasure: 20, missing: 15 }; // see unlockInfo()
  const LEVEL_OPEN_SHARE = 0.7;
  const ROUND = 5;

  const fresh = () => ({
    stars: 0,
    words: {},
    games: { treasure: "auto", missing: "auto", mix: "auto" }, // auto | open | closed
    allLevels: false,
    rate: 0.85,
    days: {}, // "YYYY-MM-DD": minutes-ish counter (rounds)
  });

  let st = load();
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.words) return Object.assign(fresh(), s);
    } catch (_) {}
    return fresh();
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(st));
    } catch (_) {}
  }

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  function w(id) {
    const k = D.WORDS[id].w;
    if (!st.words[k]) st.words[k] = { hs: 0, hf: 0, tc: 0, tw: 0, mc: 0, mw: 0, perfectDays: [], again: {}, mix: {} };
    return st.words[k];
  }
  const peek = (id) => st.words[D.WORDS[id].w];

  // ---------- Levels ----------
  function openLevels() {
    if (st.allLevels) return [1, 2, 3, 4];
    const open = [1];
    for (let lv = 1; lv < 4; lv++) {
      const ws = D.WORDS.filter((x) => x.lv === lv);
      const solved = ws.filter((x) => (peek(x.id) || {}).hs > 0).length;
      if (solved / ws.length >= LEVEL_OPEN_SHARE) open.push(lv + 1);
      else break;
    }
    return open;
  }

  // ---------- Game unlocks ----------
  const metCount = () => D.WORDS.filter((x) => (peek(x.id) || {}).hs > 0).length;
  const spelledCount = () => D.WORDS.filter((x) => (peek(x.id) || {}).tc > 0).length;
  function unlockInfo(game) {
    if (game === "hangman") return { open: true };
    const mode = st.games[game] || "auto";
    if (mode === "open") return { open: true };
    if (mode === "closed") return { open: false, left: null };
    // The mix opens once at least two of the games are open.
    if (game === "mix") {
      const open = ["treasure", "missing"].filter((g) => unlockInfo(g).open).length;
      return open ? { open: true } : { open: false, left: unlockInfo("treasure").left };
    }
    const have = game === "treasure" ? metCount() : spelledCount();
    const left = Math.max(0, UNLOCK[game] - have);
    return { open: left === 0, left };
  }

  // ---------- Picking a round ----------
  const shuffle = (a) => {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  function pickRound(game) {
    const levels = openLevels();
    let pool = D.WORDS.filter((x) => levels.includes(x.lv));
    if (game !== "hangman") {
      const met = pool.filter((x) => (peek(x.id) || {}).hs > 0);
      if (met.length >= ROUND) pool = met;
    }
    const stat = (x) => peek(x.id) || { hs: 0, tc: 0, perfectDays: [], again: {} };
    const again = shuffle(pool.filter((x) => stat(x).again[game]));
    let fresh, rest;
    if (game === "hangman") {
      fresh = pool.filter((x) => !stat(x).hs && !stat(x).again[game]);
      rest = pool.filter((x) => stat(x).hs && !stat(x).again[game]);
    } else {
      fresh = pool.filter((x) => !learned(x.id) && !stat(x).again[game]);
      rest = pool.filter((x) => learned(x.id) && !stat(x).again[game]);
    }
    // New words come in level order, shuffled within a level.
    fresh = [1, 2, 3, 4].flatMap((lv) => shuffle(fresh.filter((x) => x.lv === lv)));
    const out = [];
    // At most 3 review words per round, so every round has something new.
    out.push(...again.slice(0, 3));
    for (const x of fresh) if (out.length < ROUND) out.push(x);
    for (const x of shuffle(rest)) if (out.length < ROUND) out.push(x);
    for (const x of again.slice(3)) if (out.length < ROUND) out.push(x);
    return shuffle(out.slice(0, ROUND)).map((x) => x.id);
  }

  // A mixed round: each word gets one of the open games, in a shuffled
  // order with no game twice in a row where possible.
  const MIX_ROUND = 6;
  function pickMix() {
    const games = ["hangman", "treasure", "missing"].filter((g) => unlockInfo(g).open);
    const lists = Object.fromEntries(games.map((g) => [g, pickRound(g)]));
    let order = [];
    while (order.length < MIX_ROUND) order.push(...shuffle(games));
    order = order.slice(0, MIX_ROUND);
    for (let i = 1; i < order.length; i++)
      if (order[i] === order[i - 1]) {
        const j = order.findIndex((g, k) => k > i && g !== order[i] && order[k - 1] !== g);
        if (j > 0) [order[i], order[j]] = [order[j], order[i]];
      }
    const used = new Set();
    const open = openLevels();
    return order.map((game) => {
      let id = lists[game].find((x) => !used.has(x));
      if (id === undefined) id = shuffle(D.WORDS.filter((x) => open.includes(x.lv) && !used.has(x.id)))[0].id;
      used.add(id);
      return { game, id };
    });
  }

  // ---------- Results ----------
  // mix: what he wrote instead of what, e.g. {"ט>ת": 2}
  function record(game, id, ok, mixups = []) {
    const s = w(id);
    if (game === "hangman") ok ? s.hs++ : s.hf++;
    if (game === "treasure") {
      if (ok) {
        s.tc++;
        if (!s.perfectDays.includes(today())) s.perfectDays.push(today());
      } else s.tw++;
    }
    if (game === "missing") ok ? s.mc++ : s.mw++;
    if (ok) delete s.again[game];
    else s.again[game] = true;
    mixups.forEach((m) => (s.mix[m] = (s.mix[m] || 0) + 1));
    if (ok) st.stars++;
    save();
  }

  function roundDone() {
    st.days[today()] = (st.days[today()] || 0) + 1;
    save();
  }

  const learned = (id) => ((peek(id) || {}).perfectDays || []).length >= 2;

  // For the parent table.
  function status(id) {
    const s = peek(id);
    if (!s) return "new";
    if (learned(id)) return "learned";
    const wrong = s.hf + s.tw + s.mw;
    const right = s.hs + s.tc + s.mc;
    if (Object.keys(s.again).length && wrong >= 2 && wrong >= right) return "hard";
    if (s.tc > 0) return "spelled";
    if (s.hs > 0) return "met";
    return "tried";
  }

  Game.store = {
    get: () => st,
    save,
    openLevels,
    unlockInfo,
    pickRound,
    pickMix,
    record,
    roundDone,
    learned,
    status,
    peek,
    UNLOCK,
    reset() {
      const keep = { rate: st.rate };
      st = Object.assign(fresh(), keep);
      save();
    },
  };
})();
