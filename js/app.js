/* המילה הסודית — screens, the three games and the parent area. */
(() => {
  "use strict";
  const Game = window.Game;
  const D = Game.data;
  const S = Game.store;
  const A = Game.audio;

  const app = document.getElementById("app");
  const $ = (q) => app.querySelector(q);
  const $$ = (q) => [...app.querySelectorAll(q)];
  const on = (q, ev, fn) => {
    const el = $(q);
    if (el) el.addEventListener(ev, fn);
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const PRAISE = ["כֹּל הַכָּבוֹד!", "מְצֻיָּן!", "יוֹפִי!", "אַלּוּף!", "נָכוֹן מְאוֹד!"];
  const say = (...texts) => A.say(texts.filter(Boolean).map((text) => ({ text })));
  const spellOut = (word) => [...word].map((ch) => D.LETTERS[ch]).join(", ");
  const letterName = (ch) => D.LETTERS[ch];

  const GAMES = {
    hangman: { title: "איש תלוי", sub: "נחשו את האותיות", emoji: "🕵️" },
    treasure: { title: "תיבת האוצר", sub: "שומעים מילה וכותבים אותה", emoji: "💎" },
    missing: { title: "מה חסר?", sub: "מוצאים את האות החסרה", emoji: "🧩" },
    mix: { title: "מיקס", sub: "כל המשחקים ביחד", emoji: "🎲" },
  };

  const ICON = {
    home: `<svg viewBox="0 0 24 24"><path d="M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" fill="currentColor"/></svg>`,
    lock: `<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>`,
    speaker: `<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  };

  function show(html, cls = "") {
    A.stop();
    app.className = "screen " + cls;
    app.innerHTML = html;
  }

  function topbar(extra = "") {
    return `<div class="topbar"><button class="icon-btn" id="home" aria-label="בית">${ICON.home}</button>${extra}<span class="stars">⭐ <b>${S.get().stars}</b></span></div>`;
  }
  function bumpStars() {
    const b = $(".stars b");
    if (!b) return;
    b.textContent = S.get().stars;
    b.parentElement.classList.remove("bump");
    void b.offsetWidth;
    b.parentElement.classList.add("bump");
  }

  // ---------- Home ----------
  function home() {
    const tiles = Object.entries(GAMES)
      .map(([key, g]) => {
        const u = S.unlockInfo(key);
        const lockNote = u.open ? "" : u.left ? `🔒 עוד ${u.left} מילים` : "🔒 סגור";
        return `<button class="tile ${u.open ? "" : "locked"}" data-game="${key}" ${u.open ? "" : "aria-disabled=true"}>
          <span class="tile-emoji">${g.emoji}</span>
          <span class="tile-text"><b>${g.title}</b><small>${u.open ? g.sub : lockNote}</small></span>
        </button>`;
      })
      .join("");
    show(
      `<button class="corner lock" id="lock" aria-label="אזור הורים (לחיצה ארוכה)">
         <svg class="ring" viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"/></svg>${ICON.lock}</button>
       <div class="home">
         <div class="logo"><span>מ</span><span class="q">?</span><span>ל</span><span>ה</span></div>
         <h1>המילה הסודית</h1>
         <div class="stars big">⭐ <b>${S.get().stars}</b></div>
         <div class="tiles">${tiles}</div>
       </div>`,
      "home-screen"
    );
    $$(".tile").forEach((t) =>
      t.addEventListener("click", () => {
        A.unlock();
        const key = t.dataset.game;
        if (!S.unlockInfo(key).open) {
          A.sfx.soft();
          t.classList.remove("shake");
          void t.offsetWidth;
          t.classList.add("shake");
          return;
        }
        startRound(key);
      })
    );
    longPress($("#lock"), parentGate);
  }

  function longPress(btn, fn) {
    let t = null;
    const cancel = () => {
      clearTimeout(t);
      btn.classList.remove("holding");
    };
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      btn.classList.add("holding");
      t = setTimeout(() => {
        btn.classList.remove("holding");
        fn();
      }, 1200);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => btn.addEventListener(ev, cancel));
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  // ---------- Rounds ----------
  let round = null;
  function startRound(game) {
    const items = game === "mix" ? S.pickMix() : S.pickRound(game).map((id) => ({ game, id }));
    round = { mode: game, items, i: 0, right: 0, retried: new Set(), unlockedBefore: unlockedSet() };
    nextWord();
  }
  function unlockedSet() {
    return Object.keys(GAMES).filter((g) => S.unlockInfo(g).open);
  }
  function nextWord() {
    if (round.i >= round.items.length) return roundEnd();
    const it = round.items[round.i];
    ({ hangman, treasure, missing })[it.game](it.id);
  }
  // A word answered wrong comes back once at the end of the round.
  function finishWord(id, ok) {
    const game = round.items[round.i].game;
    if (ok) round.right++;
    else if (!round.retried.has(game + id) && game !== "hangman") {
      round.retried.add(game + id);
      round.items.push({ game, id });
    }
    round.i++;
  }
  function progressDots() {
    return `<div class="dots">${round.items.map((_, i) => `<i class="${i < round.i ? "done" : i === round.i ? "now" : ""}"></i>`).join("")}</div>`;
  }

  // "Next" stays disabled until the app has finished reading the spelling,
  // so the child hears the whole word spelled before moving on.
  function nextBtn() {
    return `<button class="btn primary waiting" id="next" disabled>${round.i >= round.items.length ? "סיום" : "המילה הבאה ←"}</button>`;
  }
  let speechTurn = 0;
  function nextAfter(speech) {
    const turn = ++speechTurn;
    const btn = $("#next");
    if (btn) {
      btn.disabled = true;
      btn.classList.add("waiting");
    }
    return speech.then(() => {
      const b = $("#next");
      if (turn !== speechTurn || !b) return;
      b.disabled = false;
      b.classList.remove("waiting");
    });
  }

  function roundEnd() {
    S.roundDone();
    const newly = unlockedSet().filter((g) => !round.unlockedBefore.includes(g));
    const unlockHtml = newly.map((g) => `<div class="unlocked">🎉 נפתח משחק חדש: <b>${GAMES[g].title}</b></div>`).join("");
    show(
      `<div class="end">
        <div class="trophy">🏆</div>
        <h2>סיימת סיבוב!</h2>
        <p class="end-stars">${"⭐".repeat(Math.min(round.right, 10)) || "💪"}</p>
        ${unlockHtml}
        <div class="end-actions">
          <button class="btn primary" id="again">עוד סיבוב</button>
          <button class="btn" id="home">למסך הבית</button>
        </div>
      </div>`,
      "end-screen"
    );
    A.sfx.sticker();
    say("סִיַּמְתָּ סִבּוּב! " + (newly.length ? "נִפְתַּח מִשְׂחָק חָדָשׁ!" : pick(PRAISE)));
    const g = round.mode;
    on("#again", "click", () => startRound(g));
    on("#home", "click", home);
  }

  // ---------- Game 1: Hangman ----------
  const MAX_MISSES = 8;
  function hangmanSvg() {
    return `<svg class="gallows" viewBox="0 0 200 200" aria-hidden="true">
      <g class="frame"><path d="M20 190h110"/><path d="M50 190V14"/></g>
      <path class="part p1" d="M50 14h92"/>
      <path class="part p2" d="M142 14v24"/>
      <g class="part p3"><circle cx="142" cy="54" r="16"/><circle class="eye" cx="136" cy="51" r="1.8"/><circle class="eye" cx="148" cy="51" r="1.8"/><path class="mouth" d="M135 59q7 6 14 0"/></g>
      <path class="part p4" d="M142 70v52"/>
      <path class="part p5" d="M142 84l-22 22"/>
      <path class="part p6" d="M142 84l22 22"/>
      <path class="part p7" d="M142 122l-20 36"/>
      <path class="part p8" d="M142 122l20 36"/>
    </svg>`;
  }

  function hangman(id) {
    const x = D.WORDS[id];
    const cat = D.CATEGORIES[x.c];
    const letters = [...x.w];
    const guessed = new Set();
    let misses = 0;
    const mixups = [];
    let over = false;

    const keys = D.ALEPHBET.map((ch) => `<button class="key" data-ch="${ch}">${ch}</button>`).join("");
    show(
      `${topbar(progressDots())}
       <div class="game hang">
         <button class="clue" id="clue">${ICON.speaker}<span>${cat.icon} ${cat.label}</span></button>
         <div class="hang-art">${hangmanSvg()}<div class="reveal" id="reveal"></div></div>
         <div class="slots" id="slots"></div>
         <div class="tries" id="tries"></div>
         <div class="keyboard k22">${keys}</div>
         <div class="after" id="after"></div>
       </div>`,
      "game-screen"
    );

    const draw = () => {
      $("#slots").innerHTML = letters
        .map((ch) => {
          const shown = over || guessed.has(D.base(ch));
          const cls = shown ? (guessed.has(D.base(ch)) ? "on" : "missed") : "";
          return `<span class="slot ${cls}">${shown ? ch : ""}</span>`;
        })
        .join("");
      for (let i = 1; i <= MAX_MISSES; i++) $(".gallows .p" + i).classList.toggle("on", i <= misses);
      $("#tries").textContent = over ? "" : `נשארו ${MAX_MISSES - misses} ניסיונות`;
    };
    draw();
    const clue = () => say("רֶמֶז: " + cat.say + ". " + letters.length + " אוֹתִיּוֹת.");
    clue();
    on("#clue", "click", clue);
    on("#home", "click", home);

    $$(".key").forEach((k) =>
      k.addEventListener("click", () => {
        if (over || k.disabled) return;
        const ch = k.dataset.ch;
        k.disabled = true;
        guessed.add(ch);
        if (letters.some((l) => D.base(l) === ch)) {
          k.classList.add("hit");
          A.sfx.correct();
        } else {
          k.classList.add("miss");
          misses++;
          A.sfx.soft();
          // A same-sounding letter is the spelling trap worth noting.
          const rival = letters.find((l) => D.soundsAlike(ch, D.base(l)));
          if (rival) mixups.push(`${ch}>${D.base(rival)}`);
        }
        draw();
        const won = letters.every((l) => guessed.has(D.base(l)));
        if (won || misses >= MAX_MISSES) end(won);
      })
    );

    async function end(won) {
      over = true;
      draw();
      S.record("hangman", id, won, mixups);
      finishWord(id, won);
      bumpStars();
      $(".gallows").classList.add(won ? "won" : "lost");
      $("#reveal").innerHTML = `<span class="pic">${x.e}</span>`;
      $("#reveal").classList.add("on");
      $(".keyboard").classList.add("done");
      $("#after").innerHTML = `${nextBtn()}
        <button class="btn small" id="hear">${ICON.speaker} שוב</button>`;
      on("#next", "click", nextWord);
      const sayWord = () => nextAfter(say((won ? pick(PRAISE) + " הַמִּלָּה הִיא: " : "הַמִּלָּה הָיְתָה: ") + x.n + ".", spellOut(x.w) + ".", x.n));
      on("#hear", "click", sayWord);
      if (won) A.sfx.sticker();
      await wait(won ? 500 : 200);
      sayWord();
    }
  }

  // ---------- Game 2: Treasure chest (spelling contest) ----------
  function chestSvg() {
    return `<svg viewBox="0 0 120 100" aria-hidden="true">
      <g class="gold"><circle cx="45" cy="44" r="9"/><circle cx="62" cy="38" r="10"/><circle cx="78" cy="45" r="9"/><path d="M56 30l4-12 4 12z"/></g>
      <rect x="14" y="48" width="92" height="46" rx="6" fill="#a0612f"/>
      <rect x="14" y="62" width="92" height="7" fill="#7a4520"/>
      <rect x="28" y="48" width="8" height="46" fill="#f2b632"/><rect x="84" y="48" width="8" height="46" fill="#f2b632"/>
      <g class="lid"><path d="M14 50V36q0-20 46-20t46 20v14z" fill="#b8733a"/>
        <rect x="28" y="18" width="8" height="32" fill="#f2b632"/><rect x="84" y="18" width="8" height="32" fill="#f2b632"/></g>
      <rect class="lock-plate" x="52" y="44" width="16" height="18" rx="3" fill="#f2b632"/><circle cx="60" cy="52" r="3" fill="#7a4520"/>
    </svg>`;
  }

  function treasure(id) {
    const x = D.WORDS[id];
    let typed = [];
    let over = false;
    const keys =
      D.ALEPHBET.map((ch) => `<button class="key" data-ch="${ch}">${ch}</button>`).join("") +
      `<span class="gap"></span><span class="gap"></span>` +
      D.FINALS.map((ch) => `<button class="key final" data-ch="${ch}">${ch}</button>`).join("");
    show(
      `${topbar(progressDots())}
       <div class="game treasure">
         <div class="chest" id="chest">${chestSvg()}</div>
         <div class="hear-row">
           <button class="btn hear" id="hear">${ICON.speaker} המילה</button>
           <button class="btn hear" id="sentence">💬 במשפט</button>
         </div>
         <div class="answer" id="answer"></div>
         <div class="compare" id="compare"></div>
         <div class="keyboard k27">${keys}
           <button class="key wide del" id="del" aria-label="מחיקה">⌫</button>
           <button class="key wide ok" id="ok">סיימתי ✓</button>
         </div>
         <div class="after" id="after"></div>
       </div>`,
      "game-screen"
    );
    const draw = () => {
      $("#answer").innerHTML = typed.length ? typed.map((ch) => `<span class="slot on">${ch}</span>`).join("") : `<span class="placeholder">כתוב את המילה</span>`;
      $("#ok").disabled = !typed.length;
    };
    draw();
    const sayWord = () => say(x.n);
    const saySentence = () => say(x.s, x.n);
    say("כְּתֹב אֶת הַמִּלָּה: " + x.n + ".", x.s, x.n);
    on("#hear", "click", sayWord);
    on("#sentence", "click", saySentence);
    on("#home", "click", home);

    $$(".key[data-ch]").forEach((k) =>
      k.addEventListener("click", () => {
        if (over || typed.length >= 10) return;
        A.sfx.tap();
        typed.push(k.dataset.ch);
        draw();
      })
    );
    on("#del", "click", () => {
      if (over) return;
      typed.pop();
      draw();
    });
    on("#ok", "click", async () => {
      if (over || !typed.length) return;
      over = true;
      const attempt = typed.join("");
      const ok = attempt === x.w;
      const mixups = [];
      let explain = "";
      if (!ok) {
        const target = [...x.w];
        if (typed.length === target.length) {
          target.forEach((ch, i) => {
            if (typed[i] !== ch) mixups.push(`${typed[i]}>${ch}`);
          });
          const first = target.findIndex((ch, i) => typed[i] !== ch);
          const got = typed[first];
          const want = target[first];
          if (D.base(got) === D.base(want))
            explain = want === D.base(want) ? `בְּאֶמְצַע מִלָּה כּוֹתְבִים ${letterName(want)}.` : `בְּסוֹף מִלָּה כּוֹתְבִים ${letterName(want)}.`;
          else if (D.soundsAlike(D.base(got), D.base(want)))
            explain = `${letterName(got)} נִשְׁמַעַת כְּמוֹ ${letterName(want)}, אֲבָל בַּמִּלָּה ${x.n} כּוֹתְבִים ${letterName(want)}.`;
        } else mixups.push(typed.length < target.length ? "חסרה אות" : "אות מיותרת");
      }
      S.record("treasure", id, ok, mixups);
      finishWord(id, ok);
      bumpStars();
      $(".keyboard").classList.add("done");
      if (ok) {
        $("#chest").classList.add("open");
        $("#answer").classList.add("right");
        $("#compare").innerHTML = `<span class="pic">${x.e}</span>`;
        A.sfx.sticker();
      } else {
        $("#answer").classList.add("wrong");
        $("#answer").innerHTML = typed.map((ch, i) => `<span class="slot ${ch === [...x.w][i] ? "on" : "bad"}">${ch}</span>`).join("");
        $("#compare").innerHTML = `<div class="label">כך כותבים:</div><div class="slots">${[...x.w].map((ch, i) => `<span class="slot ${typed[i] === ch ? "on" : "fix"}">${ch}</span>`).join("")}</div><span class="pic small">${x.e}</span>`;
        A.sfx.soft();
      }
      $("#after").innerHTML = `${nextBtn()}`;
      on("#next", "click", nextWord);
      await wait(300);
      if (ok) nextAfter(say(pick(PRAISE), x.n + ": " + spellOut(x.w) + "."));
      else nextAfter(say("כִּמְעַט!", explain, "כּוֹתְבִים " + x.n + ": " + spellOut(x.w) + ".", "נְנַסֶּה אֶת הַמִּלָּה הַזֹּאת שׁוּב."));
    });
  }

  // ---------- Game 3: What's missing? ----------
  const VOWEL_RIVALS = { ו: ["י", "ב"], י: ["ו", "א"] };
  function rivalsFor(ch, i, len) {
    if (D.FINALS.includes(ch)) return [D.base(ch), ...(D.SOUND_ALIKE[ch] || [])];
    if (D.SOUND_ALIKE[ch]) return D.SOUND_ALIKE[ch];
    if (VOWEL_RIVALS[ch] && i > 0) return VOWEL_RIVALS[ch];
    return D.LOOK_ALIKE[ch] || [];
  }
  function chooseBlanks(word) {
    const L = [...word];
    // The double yod (עגבנייה) is blanked as a pair.
    const yy = word.indexOf("יי");
    if (yy >= 0) return [yy, yy + 1];
    const scored = L.map((ch, i) => {
      let s = 0;
      if (D.FINALS.includes(ch) || D.SOUND_ALIKE[ch]) s = 3;
      else if (VOWEL_RIVALS[ch] && i > 0) s = 2;
      else if (D.LOOK_ALIKE[ch]) s = 1;
      return { i, s: s + Math.random() };
    }).filter((o) => o.s >= 1);
    scored.sort((a, b) => b.s - a.s);
    const n = L.length >= 5 ? 2 : 1;
    const out = [];
    for (const o of scored) if (out.length < n && !out.some((j) => Math.abs(j - o.i) < 2)) out.push(o.i);
    return (out.length ? out : [0]).sort((a, b) => a - b);
  }

  function missing(id) {
    const x = D.WORDS[id];
    const L = [...x.w];
    const blanks = chooseBlanks(x.w);
    const filled = new Set();
    let cur = 0;
    let anyMistake = false;
    const mixups = [];

    show(
      `${topbar(progressDots())}
       <div class="game missing">
         <button class="clue" id="hear">${ICON.speaker}<span>שמע את המילה</span></button>
         <div class="slots big" id="slots"></div>
         <div class="choices" id="choices"></div>
         <div class="after" id="after"></div>
       </div>`,
      "game-screen"
    );
    on("#home", "click", home);
    on("#hear", "click", () => say(x.n));
    say("אֵיזוֹ אוֹת חֲסֵרָה? " + x.n);

    const draw = () => {
      $("#slots").innerHTML = L.map((ch, i) => {
        if (!blanks.includes(i)) return `<span class="slot on">${ch}</span>`;
        if (filled.has(i)) return `<span class="slot fixed">${ch}</span>`;
        return `<span class="slot blank ${blanks[cur] === i ? "now" : ""}">?</span>`;
      }).join("");
    };
    const ask = () => {
      draw();
      if (cur >= blanks.length) return done();
      const i = blanks[cur];
      const right = L[i];
      let opts = [right, ...rivalsFor(right, i, L.length)].filter((v, k, a) => a.indexOf(v) === k).slice(0, 3);
      while (opts.length < 3) {
        const r = pick(D.ALEPHBET);
        if (!opts.includes(r)) opts.push(r);
      }
      opts = opts.sort(() => Math.random() - 0.5);
      $("#choices").innerHTML = opts.map((ch) => `<button class="choice" data-ch="${ch}">${ch}</button>`).join("");
      $$(".choice").forEach((b) =>
        b.addEventListener("click", () => {
          if (b.disabled) return;
          const ch = b.dataset.ch;
          if (ch === right) {
            A.sfx.correct();
            filled.add(i);
            cur++;
            ask();
            return;
          }
          b.disabled = true;
          b.classList.add("miss");
          A.sfx.soft();
          if (!anyMistake) mixups.push(`${ch}>${right}`);
          anyMistake = true;
          if (D.base(ch) === D.base(right))
            say(right === D.base(right) ? "זֹאת אוֹת סוֹפִית. הִיא בָּאָה רַק בְּסוֹף מִלָּה." : `בְּסוֹף מִלָּה כּוֹתְבִים ${letterName(right)}.`);
          else if (D.soundsAlike(ch, D.base(right)))
            say(`${letterName(ch)} נִשְׁמַעַת כְּמוֹ ${letterName(right)}, אֲבָל בַּמִּלָּה ${x.n} כּוֹתְבִים אוֹת אַחֶרֶת.`);
          else say("נַסֵּה שׁוּב.");
        })
      );
    };
    async function done() {
      const ok = !anyMistake;
      S.record("missing", id, ok, mixups);
      finishWord(id, ok);
      bumpStars();
      $("#choices").innerHTML = `<span class="pic">${x.e}</span>`;
      $("#slots").classList.add(ok ? "right" : "soso");
      $("#after").innerHTML = `${nextBtn()}`;
      on("#next", "click", nextWord);
      if (ok) A.sfx.sticker();
      await wait(250);
      nextAfter(say((ok ? pick(PRAISE) + " " : "") + x.n + ": " + spellOut(x.w) + "."));
    }
    ask();
  }

  // ---------- Parent gate ----------
  function parentGate() {
    const a = 3 + Math.floor(Math.random() * 7);
    const b = 3 + Math.floor(Math.random() * 7);
    let entry = "";
    const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, "⌫", 0, "✓"].map((k) => `<button class="key" data-k="${k}">${k}</button>`).join("");
    show(
      `<div class="topbar"><button class="icon-btn" id="home" aria-label="בית">${ICON.home}</button></div>
       <div class="gate">
         <p>להורים: כמה זה</p>
         <div class="q" dir="ltr">${a} × ${b} = <span id="entry">?</span></div>
         <div class="keypad" dir="ltr">${keys}</div>
       </div>`,
      "parent"
    );
    on("#home", "click", home);
    $$(".keypad .key").forEach((btn) =>
      btn.addEventListener("click", () => {
        const k = btn.dataset.k;
        if (k === "⌫") entry = entry.slice(0, -1);
        else if (k === "✓") {
          if (Number(entry) === a * b) return parentHome();
          entry = "";
          $(".q").classList.add("shake");
          setTimeout(() => $(".q") && $(".q").classList.remove("shake"), 400);
        } else if (entry.length < 3) entry += k;
        $("#entry").textContent = entry || "?";
      })
    );
  }

  // ---------- Parent area ----------
  const STATUS = {
    new: ["חדשה", "s-new"],
    tried: ["ניסה", "s-tried"],
    met: ["פגש במשחק", "s-met"],
    spelled: ["כתב נכון פעם אחת", "s-spelled"],
    learned: ["יודע ✓", "s-learned"],
    hard: ["קשה", "s-hard"],
  };
  function mixText(s) {
    if (!s) return "";
    return Object.entries(s.mix)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, n]) => {
        const [got, want] = k.split(">");
        const t = want ? `${got} במקום ${want}` : k;
        return `<span class="mix">${esc(t)}${n > 1 ? " ×" + n : ""}</span>`;
      })
      .join("");
  }

  function parentHome() {
    const st = S.get();
    const open = S.openLevels();
    const total = D.WORDS.length;
    const met = D.WORDS.filter((x) => (S.peek(x.id) || {}).hs > 0).length;
    const learned = D.WORDS.filter((x) => S.learned(x.id)).length;
    const week = Object.entries(st.days)
      .filter(([d]) => Date.now() - new Date(d).getTime() < 7 * 864e5)
      .reduce((n, [, v]) => n + v, 0);

    const gameRow = (g) => {
      const u = S.unlockInfo(g);
      const mode = st.games[g] || "auto";
      const rule = {
        treasure: `נפתח אוטומטית אחרי ${S.UNLOCK.treasure} מילים שנפתרו בתלוי`,
        missing: `נפתח אוטומטית אחרי ${S.UNLOCK.missing} מילים שנכתבו נכון בתיבת האוצר`,
        mix: "כל המשחקים הפתוחים לסירוגין, 6 מילים בסיבוב. נפתח אוטומטית כשיש לפחות שני משחקים פתוחים",
      }[g];
      return `<div class="row-card">
        <div><b>${GAMES[g].emoji} ${GAMES[g].title}</b> — ${u.open ? "<span class='ok'>פתוח</span>" : "סגור" + (u.left ? ` (עוד ${u.left})` : "")}<br><small>${rule}</small></div>
        <div class="seg" data-game="${g}">
          ${["auto", "open", "closed"].map((m) => `<button class="${mode === m ? "sel" : ""}" data-mode="${m}">${{ auto: "אוטומטי", open: "פתוח", closed: "סגור" }[m]}</button>`).join("")}
        </div>
      </div>`;
    };

    const levels = [1, 2, 3, 4]
      .map((lv) => {
        const rows = D.WORDS.filter((x) => x.lv === lv)
          .map((x) => {
            const [label, cls] = STATUS[S.status(x.id)];
            return `<tr><td><button class="say-btn" data-id="${x.id}" aria-label="השמע">${ICON.speaker}</button></td>
              <td class="w">${x.w}</td><td><span class="chip ${cls}">${label}</span></td><td>${mixText(S.peek(x.id))}</td></tr>`;
          })
          .join("");
        return `<details ${lv === open[open.length - 1] ? "open" : ""}><summary>רמה ${lv}: ${D.LEVEL_NAMES[lv]} ${open.includes(lv) ? "" : "🔒"}</summary>
          <table class="words">${rows}</table></details>`;
      })
      .join("");

    show(
      `<div class="topbar"><button class="icon-btn" id="home" aria-label="בית">${ICON.home}</button><b class="title">אזור הורים</b></div>
       <div class="parent-page">
         <div class="stats">
           <div><b>${met}/${total}</b><small>מילים שנפתרו בתלוי</small></div>
           <div><b>${learned}/${total}</b><small>מילים שהוא יודע לכתוב</small></div>
           <div><b>${week}</b><small>סיבובים השבוע</small></div>
         </div>
         <p class="hint">"יודע" = כתב את המילה בלי טעות בתיבת האוצר בשני ימים שונים. מילה שטעה בה חוזרת בסיבוב הבא.</p>

         <h3>משחקים</h3>
         <div class="row-card"><div><b>🕵️ איש תלוי</b> — <span class="ok">תמיד פתוח</span></div></div>
         ${gameRow("treasure")}
         ${gameRow("missing")}
         ${gameRow("mix")}

         <h3>רמות</h3>
         <label class="row-card switch"><span>לפתוח את כל הרמות עכשיו<br><small>אחרת רמה נפתחת כש־70% מהמילים ברמה הקודמת נפתרו בתלוי. פתוחות עכשיו: ${open.join(", ")}</small></span>
           <input type="checkbox" id="all" ${st.allLevels ? "checked" : ""}></label>

         <h3>קול</h3>
         <div class="row-card"><span>מהירות הדיבור</span><input type="range" id="rate" min="0.6" max="1.1" step="0.05" value="${st.rate}"></div>
         <p class="hint">${A.hasHebrewVoice() ? "קול עברי במכשיר: " + esc(A.voiceName()) : "⚠️ לא נמצא קול עברי במכשיר. באייפון: הגדרות ← נגישות ← תוכן מדובר ← קולות ← עברית."}<br>
         כדאי לעבור פעם אחת על כל המילים עם 🔊 ולוודא שהקול מבטא אותן נכון.</p>

         <h3>המילים</h3>
         ${levels}

         <button class="btn danger" id="reset">איפוס ההתקדמות</button>
       </div>`,
      "parent"
    );
    on("#home", "click", home);
    $$(".seg button").forEach((b) =>
      b.addEventListener("click", () => {
        st.games[b.parentElement.dataset.game] = b.dataset.mode;
        S.save();
        parentHome();
      })
    );
    on("#all", "change", (e) => {
      st.allLevels = e.target.checked;
      S.save();
      parentHome();
    });
    on("#rate", "change", (e) => {
      st.rate = Number(e.target.value);
      A.setRate(st.rate);
      S.save();
      say("תַּפּוּחַ");
    });
    $$(".say-btn").forEach((b) =>
      b.addEventListener("click", () => {
        A.unlock();
        const x = D.WORDS[b.dataset.id];
        say(x.n, x.s);
      })
    );
    on("#reset", "click", () => {
      if (confirm("למחוק את כל ההתקדמות והכוכבים?")) {
        S.reset();
        parentHome();
      }
    });
  }

  // ---------- Start ----------
  A.setRate(S.get().rate);
  home();
})();
