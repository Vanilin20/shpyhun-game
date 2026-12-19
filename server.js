'use strict';
// ===== Шпигун — сервер гри =====
// Запуск: node server.js   (Node.js 18+, без залежностей)
// Кімнату створює будь-хто з телефона (і стає ведучим) або великий екран (/screen).
// Гравці заходять за посиланням ?r=КОД або вводять код.

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { exec } = require('child_process');
const { THEMES, ITEMS } = require('./data');
const ROLEPLAY = require('./roleplay-data');   // сценарії рольового режиму (docs/roleplay/build.js)
const RP_MIN = Math.min(...ROLEPLAY.map(s => s.players)), RP_MAX = Math.max(...ROLEPLAY.map(s => s.players));

const PORT = Number(process.env.PORT) || 3000;
const PUB = path.join(__dirname, 'public');
const MAX_PLAYERS = 12;
const TWO_SPIES_FROM = 7;   // з такої кількості гравців — 2 шпигуни
const THREE_SPIES_FROM = 9; // з такої — 3 шпигуни (перше голосування вигонить двох)
const autoSpies = n => (n >= THREE_SPIES_FROM ? 3 : n >= TWO_SPIES_FROM ? 2 : 1);
// ведучий може задати кількість шпигунів сам; мирних завжди більше, ніж шпигунів
const spyCount = (n, want) => Math.max(1, Math.min(want || autoSpies(n), Math.floor((n - 1) / 2) || 1));
const MAX_ROOMS = 300;
// реальні межі текстових полів (сервер обрізає саме так); клієнт бере їх зі стану (v.maxLen) для maxlength
const MAX_LEN = { name: 40, chat: 200, ask: 200, answer: 200, explain: 240, review: 140, horoscope: 140, ads: 120, headline: 100, guess: 60, word: 24, rpText: 4000 };
// фази, де потрібні вже здані малюнки й сцени (після перезапуску сервера телефони повертають їх самі)
const IMG_PHASES = ['drawing', 'drawReveal', 'scene', 'sceneReveal'];

// Знімок кімнати (зашифрований) лежить у браузерах гравців. Якщо сервер перезапустився
// (Render засинає або оновлюється), перший телефон, що під'єднався, відновлює кімнату з ним.
const SNAP_KEY = crypto.createHash('sha256').update('shpyhun:' + (process.env.SNAP_KEY || process.env.RENDER_SERVICE_ID || 'local')).digest();
function seal(obj) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', SNAP_KEY, iv);
  const enc = Buffer.concat([c.update(JSON.stringify(obj)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}
function unseal(str) {
  try {
    const b = Buffer.from(String(str), 'base64'), d = crypto.createDecipheriv('aes-256-gcm', SNAP_KEY, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString());
  } catch (e) { return null; }
}

// тривалість етапів, секунди
// дістає з тексту лише емодзі (з урахуванням складених, як 👨‍🍳 чи 🇺🇦)
const seg = new Intl.Segmenter('uk', { granularity: 'grapheme' });
function onlyEmoji(t) {
  return [...seg.segment(String(t || '').slice(0, 200))].map(x => x.segment).filter(g => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g));
}

const SEC = {
  roles: 45, nameTurn: 40,             // nameTurn — на одне ім'я (імена по колу)
  question: 120,                      // одне питання й відповідь (допит іде по колу)
  drawing: 70, itemPick: 25, explain: 120,
  vote: 45, guess: 30, verdict: 45, words: 40, emoji: 120,
  scene: 100, review: 60, horoscope: 60, ads: 60, headline: 60,
  // показ результатів (ведучий може натиснути «Далі» раніше)
  // рольовий режим: зачин, посвідчення й досьє, розповідь одного / учасника групи, уточнення, обговорення, хід у додатковому раунді
  rpIntro: 120, rpRoles: 150, rpTalk: 150, rpGroupTalk: 90, rpAfter: 120, rpDiscuss: 90, rpExtra: 75,
  namesReveal: 25, drawReveal: 45, itemsDone: 15, voteResult: 12, wordsReveal: 25, emojiReveal: 30, sceneReveal: 45, favVote: 45, favWon: 12,
};

// час, який ведучий може змінити в лобі: ключ налаштування → етап; «газета» — спільний час для всіх рубрик
const TIME_KEYS = ['nameTurn', 'question', 'drawing', 'explain', 'scene', 'emoji', 'press', 'vote', 'words', 'guess'];
const TIME_ALIAS = { review: 'press', horoscope: 'press', ads: 'press', headline: 'press' };
const TIME_BASE = { press: 'headline' };

const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const rid = (n = 6) => crypto.randomBytes(n).toString('hex');

const PAIRS = [];
for (const [theme, locs] of Object.entries(THEMES)) for (const loc of locs) PAIRS.push({ theme, loc });
const LOC_THEME = new Map(PAIRS.map(p => [p.loc, p.theme]));
// список локацій, які пристрій уже бачив (від найстаріших до найновіших); старий формат «тема|локація» теж приймаємо
function cleanSeen(a) {
  const out = [];
  for (const x of (Array.isArray(a) ? a : []).slice(-2000)) {
    if (typeof x !== 'string') continue;
    const loc = x.includes('|') ? x.slice(x.indexOf('|') + 1) : x;
    if (LOC_THEME.has(loc)) out.push(loc);
  }
  return [...new Set(out.reverse())].reverse();   // дублікати: лишаємо найсвіжіший
}

// ---------- кімнати ----------
const rooms = new Map();
function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';   // без I та O, щоб не плутати з 1 і 0
  let c;
  do { c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); } while (rooms.has(c));
  return c;
}

function createRoom(code) {
  const room = {
    code: code || newCode(), hostKey: rid(16), hostId: null,
    conns: new Set(), online: new Map(), polled: new Map(), lastActive: Date.now(), hostOffSince: 0,
    // налаштування ведучого в лобі: раунди, темп, режим, час на етапи, кількість раундів і шпигунів (0 — авто)
    settings: { drawing: true, items: true, scene: true, emoji: true, press: true, pace: 1, remote: false, times: {}, rounds: 2, spies: 0, mode: 'classic' },
    chat: [], chatSeq: 0, chatAt: new Map(), lastRounds: [],   // чат кімнати (останні 80 повідомлень)
    history: [],                                                 // архів партій кімнати (останні 30)
    rpPlayed: [],                                                // які рольові сценарії вже грали в цій кімнаті
  };
  // темп впливає на ігрові етапи, а не на показ результатів і не на 30 с шпигуна
  const PACED = ['rpTalk', 'rpGroupTalk', 'rpExtra', 'rpDiscuss', 'nameTurn', 'question', 'drawing', 'itemPick', 'explain', 'emoji', 'words', 'vote', 'scene', 'review', 'horoscope', 'ads', 'headline'];
  // час, який ведучий задав вручну, важить більше за темп; рубрики газети мають один спільний час
  const T = k => { const own = (room.settings.times || {})[TIME_ALIAS[k] || k]; return own ? own : Math.round(SEC[k] * (PACED.includes(k) ? room.settings.pace : 1)); };

  let players = [];            // { id, token, name, alive, char }
  let S = { phase: 'lobby' };  // стан поточної партії
  let timer = null;
  const { online, polled } = room;
  // явний вихід важливіший за обидва способи визначити присутність (SSE та опитування)
  const isOnline = id => { const x = byId(id); return !!x && !x.left && ((online.get(id) || 0) > 0 || Date.now() - (polled.get(id) || 0) < 8000); };

  // пам'ять локацій: кожен телефон і екран приносять свій список побаченого, сервер не дає того,
  // що бачив хоч хтось із присутніх; коли нового нема — бере те, що бачили найменше і найдавніше
  const seen = new Map();        // id гравця або 'screen' → [локації]
  let played = [];               // що вже було в цій кімнаті
  let recentThemes = [];         // теми кількох останніх партій
  function nextPair() {
    const lists = [...players.map(p => seen.get(p.id)), seen.get('screen')].filter(Boolean);
    const score = new Map();
    for (const l of lists) l.forEach((loc, i) => score.set(loc, (score.get(loc) || 0) + 1 + (i + 1) / l.length));
    played.forEach(loc => score.set(loc, (score.get(loc) || 0) + 100));
    const sc = p => score.get(p.loc) || 0;
    let cand = PAIRS.filter(p => !sc(p));
    if (!cand.length) cand = shuffle(PAIRS).sort((a, b) => sc(a) - sc(b)).slice(0, 24);
    const pool = [recentThemes, recentThemes.slice(-1)].map(r => cand.filter(p => !r.includes(p.theme))).find(x => x.length) || cand;
    const pair = pickOne(pool);
    played = played.filter(l => l !== pair.loc).concat(pair.loc).slice(-PAIRS.length);
    recentThemes = recentThemes.concat(pair.theme).slice(-5);   // тема не вертається 5 партій
    return pair;
  }
  const setSeen = (key, list) => { if (Array.isArray(list)) seen.set(key, cleanSeen(list)); };

  const byId = id => players.find(p => p.id === id);
  const byToken = t => (t ? players.find(p => p.token === t && !p.left) : null);
  const alive = () => players.filter(p => p.alive);
  const nm = id => { const x = byId(id); return x ? (x.char || x.name) : '?'; };   // ім'я персонажа, коли воно вже є

  function setTimer(sec, fn) {
    clearTimeout(timer);
    S.endsAt = Date.now() + sec * 1000; S.paused = false;
    // виняток у таймері не має зупиняти процес (і всі кімнати разом із ним)
    timer = setTimeout(() => { timer = null; try { fn(); } catch (e) { console.error(e); } broadcast(); }, sec * 1000 + 400);
  }
  // ідентифікатор ходу: кожен хід усередині етапу (ім'я, питання, предмет, здогадка, розповідь) має свій
  const newTurn = () => { S.turnId = rid(); };
  const TURN_PHASES = ['names', 'questions', 'items', 'verdict'];
  const turnPhase = () => TURN_PHASES.includes(S.phase) || rpSpeaking();
  // Старі клієнти не передають turnId — для них поведінка як раніше.
  const matchesTurn = id => id == null || (turnPhase() && id === S.turnId);
  function clearTimer() { clearTimeout(timer); timer = null; S.endsAt = 0; S.paused = false; }

  // ---------- хід гри ----------
  function startGame() {
    // старт — лише з лобі чи фіналу; повтор команди не перероздає ролі
    if (S.phase !== 'lobby' && S.phase !== 'end') return null;
    // спершу перевіряємо майбутній склад, і лише потім змінюємо кімнату
    const next = players.filter(p => isOnline(p.id));
    if (room.settings.mode === 'roleplay') {
      if (!ROLEPLAY.some(s => s.players === next.length)) return `Рольовий режим — для ${RP_MIN}–${RP_MAX} гравців, а зараз ${next.length}`;
    } else if (next.length < 3) return 'Потрібно щонайменше 3 гравці';
    players = next;
    if (room.hostId && !byId(room.hostId)) room.hostId = players[0] ? players[0].id : null;
    if (room.settings.mode === 'roleplay') return startRp();
    const pair = nextPair();
    players.forEach(p => { p.alive = true; p.char = ''; });
    clearTimer();
    const spyIds = shuffle(players).slice(0, spyCount(players.length, room.settings.spies)).map(p => p.id);
    S = { tally: null, phase: 'roles', theme: pair.theme, location: pair.loc, spyIds, sub: {}, voteNo: 1, notice: '', endsAt: 0, game: rid(3), bonus: [], guessLog: [] };
    setTimer(T('roles'), toNames);
    return null;
  }

  // ---------- рольовий режим ----------
  // Сценарій під точну кількість гравців; шпигуни завжди отримують ролі вбивць (їх стільки ж, скільки
  // шпигунів у класиці: 1, з 7 гравців 2, з 9 гравців 3). Партія: зачин → посвідчення й досьє → імена →
  // сцени сценарію → обговорення → голосування → шанс убивць → (хтось на волі) додатковий раунд →
  // обговорення → наступне голосування → як було задумано. Голосування й вгадування — як у класиці.
  const rpSc = () => (S.rp ? ROLEPLAY.find(s => s.id === S.rp.id) : null);
  const pidOf = role => Object.keys(S.rp.roleOf).find(id => S.rp.roleOf[id] === role && byId(id) && !byId(id).left) || null;
  function startRp() {
    const n = players.length;
    const pool = ROLEPLAY.filter(s => s.players === n);
    if (!pool.length) return `Рольовий режим — для ${RP_MIN}–${RP_MAX} гравців, а зараз ${n}`;
    // Головне — не повторити локацію. Спершу сценарії з локацією, якої ще не було в цій кімнаті
    // (ні в класиці, ні в рольовому), далі — яку найменше бачили присутні (пам'ять пристроїв).
    // Якщо нових не лишилось — та, що була найдавніше.
    const lists = [...players.map(p => seen.get(p.id)), seen.get('screen')].filter(Boolean);
    const score = sc => {
      const k = played.indexOf(sc.location), r = room.rpPlayed.indexOf(sc.id);
      return (k >= 0 ? 1000 + k : 0) + (r >= 0 ? 100 + r : 0) + lists.filter(l => l.includes(sc.location)).length;
    };
    const best = Math.min(...pool.map(score));
    const sc = pickOne(pool.filter(x => score(x) === best));
    room.rpPlayed = room.rpPlayed.filter(x => x !== sc.id).concat(sc.id).slice(-60);
    // локацію рольової партії пам'ятає й класика: наступна класична її не дасть
    played = played.filter(l => l !== sc.location).concat(sc.location).slice(-PAIRS.length);
    recentThemes = recentThemes.concat(sc.theme).slice(-5);
    const spies = shuffle(players).slice(0, sc.killers.length), roleOf = {};
    const others = shuffle(sc.roles.filter(r => !sc.killers.includes(r)));
    // ключі розподілу — у публічному порядку гравців, щоб порядок не залежав від таємної команди
    const kill = shuffle(sc.killers);
    let k = 0, o = 0;
    players.forEach(p => { roleOf[p.id] = spies.includes(p) ? kill[k++] : others[o++]; });
    players.forEach(p => { p.alive = true; p.char = ''; });
    clearTimer();
    S = { tally: null, phase: 'rpIntro', theme: sc.theme, location: sc.location, spyIds: spies.map(p => p.id), sub: {}, voteNo: 1, notice: '', endsAt: 0, game: rid(3), bonus: [], guessLog: [], rp: { id: sc.id, roleOf } };
    setTimer(T('rpIntro'), toRoles);
    return null;
  }
  function toRoles() { S.phase = 'roles'; S.sub = {}; setTimer(T('rpRoles'), toNames); }
  // сцена: мовці по черзі; після останнього — уточнення, якщо воно є в сценарії
  function rpScene(i) {
    const sc = rpSc();
    if (i >= sc.scenes.length) return rpDiscuss();
    const order = sc.scenes[i].speakers.map(pidOf).filter(Boolean);
    if (!order.length) return rpScene(i + 1);
    S.phase = 'rpScene'; S.scene = i; S.order = order; S.idx = 0; S.stage = 'talk'; S.asker = null; S.afterAt = 0;
    startRpTurn();
  }
  const rpTalkT = () => T(S.order.length > 1 ? 'rpGroupTalk' : 'rpTalk');
  const rpSpeaking = () => S.phase === 'rpExtra' || (S.phase === 'rpScene' && S.stage === 'talk');
  // Старі клієнти завершують хід за idx. «Назад» завжди вимагає turnId.
  const matchesRpTurn = id => id == null || (rpSpeaking() && id === S.turnId);
  function startRpTurn() {
    S.turnId = rid(); S.rpText = null;   // гра на відстані: розповідь поточного мовця текстом
    setTimer(S.phase === 'rpExtra' ? T('rpExtra') : rpTalkT(), rpAdvance);
  }
  // довжину розповіді не обмежуємо; стеля лише технічна, щоб запит не був завеликим
  const RP_TEXT_MAX = 4000;
  // час прочитати розповідь: як у Класиці (8 с), довший текст — довше, до хвилини
  const rpReadT = t => Math.min(60, Math.max(8, Math.ceil(t.length / 15)));
  const RP_AFTER_LOCK = 5000;   // уточнення не можна проскочити випадково: кнопка оживає за 5 с
  function rpAdvance() {
    if (S.phase === 'rpExtra') { S.idx++; return S.idx >= S.order.length ? rpDiscuss() : startRpTurn(); }
    if (S.stage === 'talk') {
      S.idx++;
      if (S.idx < S.order.length) return startRpTurn();
      const a = rpSc().scenes[S.scene].after;
      if (a) { S.stage = 'after'; S.asker = a.by ? pidOf(a.by) : null; S.afterAt = Date.now(); return setTimer(T('rpAfter'), rpAdvance); }
    }
    rpScene(S.scene + 1);
  }
  function rpDiscuss() { S.phase = 'rpDiscuss'; S.stage = ''; S.order = null; setTimer(T('rpDiscuss'), () => toVote()); }
  // додатковий раунд перед кожним повторним голосуванням (свій у кожного): кожен живий по черзі, у порядку ролей
  const rpExtraOf = sc => sc.extras[Math.min(sc.extras.length, Math.max(1, S.voteNo - 1)) - 1];
  function rpExtra() {
    S.phase = 'rpExtra'; S.stage = '';
    S.order = rpSc().roles.map(pidOf).filter(id => id && byId(id).alive); S.idx = 0;
    startRpTurn();
  }

  // імена по колу: кожен бачить імена тих, хто вже назвався
  function toNames() {
    S.phase = 'names'; S.sub = {};
    S.order = shuffle(players.filter(p => !p.left).map(p => p.id)); S.idx = 0;
    newTurn(); setTimer(T('nameTurn'), nextName);
  }
  function nextName() {
    const cur = S.order[S.idx];
    if (cur && !S.sub[cur]) S.sub[cur] = '(без імені)';
    S.idx++;
    if (S.idx >= S.order.length) return revealNames();
    newTurn(); setTimer(T('nameTurn'), nextName);
  }
  function revealNames() {
    players.forEach(p => { p.char = S.sub[p.id] || '(без імені)'; });
    S.sub = {}; S.phase = 'namesReveal';
    setTimer(T('namesReveal'), afterNames);
  }

  // допит по колу: кожен питає наступного, останній — першого
  function toQuestions() { S.phase = 'questions'; S.order = shuffle(alive().map(p => p.id)); S.idx = 0; startAsk(); }
  function startAsk() { S.qa = { q: '', a: '' }; S.stage = 'ask'; S.target = S.order[(S.idx + 1) % S.order.length]; newTurn(); setTimer(T('question'), nextAsk); }
  function questionsTimeout() { nextAsk(); }
  function nextAsk() { S.idx++; if (S.idx >= S.order.length) afterQuestions(); else startAsk(); }

  // Додаткові раунди: щогри випадково кілька різних з увімкнених (скільки — задає ведучий, типово 2).
  // Перший іде після імен, решта — перед голосуванням. Раунди минулої партії по змозі не повторюються.
  const ROUNDS = ['drawing', 'items', 'scene', 'emoji', 'press'];
  const roundsOn = () => ROUNDS.filter(k => room.settings[k] !== false);
  function pickRounds(n) {
    const on = roundsOn();
    // спершу свіжі, потім (якщо не вистачило) — з минулої партії
    const pick = shuffle(on.filter(k => !room.lastRounds.includes(k))).slice(0, n);
    if (pick.length < n) pick.push(...shuffle(on.filter(k => room.lastRounds.includes(k))).slice(0, n - pick.length));
    room.lastRounds = pick;
    return pick;
  }
  // S.slots — раунди партії; S.pre — скільки з них іде до допиту (0 або 1)
  const preCount = () => (S.pre == null ? 1 : S.pre);
  function afterNames() {
    if (S.rp) return rpScene(0);
    const n = Math.max(0, Math.min(3, room.settings.rounds == null ? 2 : room.settings.rounds));
    S.roundsWanted = n; S.slots = pickRounds(n); S.pre = S.slots.length >= 2 ? 1 : 0;
    if (S.pre) startSlot(0); else toQuestions();
  }
  function afterQuestions() { if (S.slots && S.slots.length > preCount()) startSlot(preCount()); else toVote(); }
  function startSlot(i) {
    S.slot = i;
    const k = (S.slots || [])[i];
    if (!k) return roundDone();
    S.extra = k;
    if (k === 'emoji') toEmoji(); else if (k === 'press') toPress();
    else if (k === 'review') toReview(); else if (TEXT_KINDS.includes(k)) toText(k);   // знімки кімнат зі старих версій
    else if (['drawing', 'items', 'scene'].includes(k)) startExtra(); else roundDone();
  }
  function roundDone() {
    S.stage = '';
    if (S.late) { S.late = false; return toVote(); }        // раунд перед третім голосуванням
    if (S.slot < preCount()) return toQuestions();          // раунд після імен → допит
    if (S.slot + 1 < (S.slots || []).length) return startSlot(S.slot + 1);
    toVote();
  }

  // газета: одна з рубрик (відгук, гороскоп, оголошення, заголовок), щоразу інша
  const RUBRICS = ['review', 'horoscope', 'ads', 'headline'];
  function toPress() {
    const k = pickOne(RUBRICS.filter(r => r !== room.lastRubric));
    room.lastRubric = k;
    if (k === 'review') toReview(); else toText(k);
  }

  // так чи ні: 5 нейтральних питань про місце, кожен таємно відповідає
  // шкали: 3 шкали від 1 до 5 (тихо — гучно, дешево — дорого…)

  // сцена: 20 нейтральних наліпок-емодзі, ставиш 1–5, крутиш, збільшуєш, домальовуєш
  function toScene() {
    const seenE = new Set();
    S.stickers = shuffle(ITEMS.map(x => x[0])).filter(e => !seenE.has(e) && seenE.add(e)).slice(0, 20);
    S.phase = 'scene'; S.sub = {}; setTimer(T('scene'), revealScene);
  }
  function revealScene() { S.scenes = { ...S.sub }; S.sub = {}; S.phase = 'sceneReveal'; setTimer(T('sceneReveal'), roundDone); }


  // емодзі: кожен за 2 хвилини вводить 3 емодзі про локацію, потім показуємо всім
  function toEmoji() { S.phase = 'emoji'; S.sub = {}; setTimer(T('emoji'), revealEmoji); }
  function revealEmoji() { S.emojis = { ...S.sub }; S.sub = {}; S.phase = 'emojiReveal'; setTimer(T('emojiReveal'), roundDone); }
  // відгук: кожен пише короткий відгук на локацію (не називаючи її) і ставить зірки
  const TEXT_KINDS = ['horoscope', 'ads', 'headline'];
  const TEXT_MAX = { horoscope: MAX_LEN.horoscope, ads: MAX_LEN.ads, headline: MAX_LEN.headline };
  const FAV_PHASES = ['reviewReveal', ...TEXT_KINDS.map(k => k + 'Reveal')];
  function toReview() { S.phase = 'review'; S.sub = {}; setTimer(T('review'), revealReview); }
  function revealReview() { S.reviews = { ...S.sub }; S.sub = {}; toFav('reviewReveal'); }
  // текстові раунди (гороскоп, оголошення, заголовок): пишуть, показ, потім усі обирають найкращий запис
  function toText(k) { S.phase = k; S.sub = {}; setTimer(T(k), () => revealText(k)); }
  function revealText(k) { S.texts = { ...S.sub }; S.sub = {}; toFav(k + 'Reveal'); }
  function toFav(phase) {
    S.phase = phase; S.stage = 'vote'; S.fav = {}; S.favWin = []; S.favGone = [];
    // голосувати немає за кого (нуль записів чи лише свій) — вибору не вимагаємо
    if (!favVoters().length) return finishFav();
    setTimer(T('favVote'), finishFav);
  }
  const favEntries = () => (S.phase === 'reviewReveal' ? S.reviews : S.texts) || {};
  // голосують ті, кому є за кого: живі, у кого є хоч один чужий запис
  const favVoters = () => { const ids = Object.keys(favEntries()); return alive().filter(p => ids.some(t => t !== p.id)); };
  const favDone = () => favVoters().every(x => S.fav[x.id]);
  function finishFav() {
    const cnt = {}, ent = favEntries();
    for (const t of Object.values(S.fav)) if (ent[t] && byId(t) && !byId(t).left) cnt[t] = (cnt[t] || 0) + 1;
    const max = Math.max(0, ...Object.values(cnt));
    const top = max ? Object.keys(cnt).filter(k => cnt[k] === max) : [];
    // голоси розійшлися (нічия більш ніж на двох) — шпальта лишається порожньою, інакше штамп отримали б усі
    S.favWin = top.length <= 2 ? top : [];
    for (const id of S.favWin) S.bonus.push({ id, why: 'front' });   // +1 до рахунку в кінці партії
    S.favCount = cnt; S.stage = 'won'; setTimer(T('favWon'), roundDone);
  }
  const favTimeout = () => (S.stage === 'vote' ? finishFav() : roundDone());
  // 8 с, щоб усі прочитали відповідь; на паузі відлік чекає на «Продовжити» ведучого
  // зашифрована копія зданої роботи для телефона автора (повертає її після перезапуску сервера)
  const keepImg = (kind, id, img) => seal({ code: room.code, game: S.game, kind, id, img });
  const readThen = fn => { if (S.paused) S.pausedLeft = 8; else setTimer(8, fn); };
  // підетап, який бачить клієнт; «Далі» звіряє саме його, щоб сервер і клієнт не розходились
  const pubStage = () => (FAV_PHASES.includes(S.phase) || ['questions', 'items', 'rpScene'].includes(S.phase) ? S.stage || '' : '');
  function startExtra() {
    if (S.extra === 'drawing') { S.phase = 'drawing'; S.sub = {}; setTimer(T('drawing'), revealDrawings); }
    else if (S.extra === 'scene') toScene();
    else {
      S.phase = 'items';
      // 12 нейтральних предметів, не привʼязаних до локацій: зв'язок треба вигадати, а не «він там часто трапляється»
      const seenE = new Set();
      S.items = shuffle(ITEMS).filter(x => !seenE.has(x[0]) && seenE.add(x[0])).slice(0, 12).map(([e, n]) => ({ e, n, by: null }));
      S.order = shuffle(alive().map(p => p.id)); S.idx = 0;
      startPick();
    }
  }
  function revealDrawings() { S.drawings = { ...S.sub }; S.sub = {}; S.phase = 'drawReveal'; setTimer(T('drawReveal'), roundDone); }
  function startPick() { S.stage = 'pick'; newTurn(); setTimer(T('itemPick'), itemsTimeout); }
  function startExplain() { S.stage = 'explain'; setTimer(T('explain'), itemsTimeout); }
  function itemsTimeout() {
    if (S.stage === 'pick') {
      const cur = S.order[S.idx], free = S.items.filter(i => !i.by);
      // предметів не лишилось або гравець уже має свій — не падаємо, а йдемо далі
      if (!cur || !free.length || S.items.some(i => i.by === cur)) return nextItem();
      pickOne(free).by = cur; startExplain();
    } else nextItem();
  }
  function nextItem() { S.idx++; if (S.idx >= S.order.length) { S.phase = 'itemsDone'; setTimer(T('itemsDone'), roundDone); } else startPick(); }

  // need — скільки людей вигонить це голосування: з трьома шпигунами перше голосування вигонить двох, далі по одному
  // голосує той, кому є за кого: живий, і серед кандидатів є хтось, крім нього самого
  const voters = () => { const c = S.cands || alive().map(p => p.id); return alive().filter(p => c.some(t => t !== p.id && byId(t) && byId(t).alive)); };
  const voteDone = () => voters().every(x => S.votes[x.id]);
  const revoteNotice = () => {
    const c = S.cands || [], carry = S.carry || [];
    const head = c.length > 1 ? 'Нічия! Переголосування між: ' + c.map(nm).join(', ')
      : c.length ? `Переголосування: лишився один кандидат — ${nm(c[0])}` : 'Переголосування: кандидатів не лишилось';
    return head + (carry.length ? `. Вже вигнали: ${carry.map(nm).join(', ')}` : '');
  };
  function toVote(cands, need, carry) {
    if (!cands) { S.revote = false; S.notice = ''; S.carry = []; }
    S.need = need || ((S.voteNo === 1 && S.spyIds.length >= 3) ? 2 : 1);
    if (carry) S.carry = carry;
    S.phase = 'vote'; S.votes = {}; S.cands = cands || null;
    setTimer(T('vote'), tally);
  }
  function tally() {
    clearTimer();
    const counts = {};
    for (const t of Object.values(S.votes)) counts[t] = (counts[t] || 0) + 1;
    const groups = {};
    for (const [id, c] of Object.entries(counts)) (groups[c] = groups[c] || []).push(id);
    const outs = []; let tied = null;
    for (const c of Object.keys(groups).map(Number).sort((x, y) => y - x)) {
      if (outs.length >= S.need) break;
      const g = groups[c];
      if (outs.length + g.length <= S.need) outs.push(...g); else { tied = g; break; }
    }
    (S.voteLog = S.voteLog || []).push({ no: S.voteNo, revote: !!S.revote, votes: { ...S.votes }, outs: [...outs] });
    if (tied && !S.revote) {
      S.revote = true;
      outs.forEach(id => { byId(id).alive = false; });
      S.firstRes = { counts, outs: [...outs] };
      toVote(tied, S.need - outs.length, (S.carry || []).concat(outs));
      S.notice = revoteNotice();
      return;
    }
    finishVote(counts, outs);
  }
  // підсумок голосування; auto — на переголосуванні лишився один кандидат (інший вийшов), його вигнано без голосування
  function finishVote(counts, outs, auto) {
    const all = (S.carry || []).concat(outs);
    S.revote = false; S.notice = ''; S.carry = [];
    outs.forEach(id => { byId(id).alive = false; });
    // після переголосування: голоси за вже вигнаних у першому турі лишаються в підсумку, а перший тур — окремо
    const first = S.firstRes; S.firstRes = null;
    const merged = { ...counts };
    if (first) for (const id of first.outs) merged[id] = first.counts[id] || 0;
    S.res = { counts: merged, outs: all, out: all[0] || null, ...(first ? { first, revote: { counts, outs: [...outs] } } : {}), ...(auto ? { auto: [...outs] } : {}) };
    S.phase = 'voteResult';
    setTimer(T('voteResult'), toGuess);
  }

  const isSpy = id => !!S.spyIds && S.spyIds.includes(id);
  // хто зі шпигунів може зараз назвати локацію: живі + щойно вигнаний
  const guessers = () => S.spyIds.filter(id => { const x = byId(id); return x && (x.alive || (S.res && (S.res.outs || []).includes(id))); });
  // Кожен шпигун може окремо назвати локацію. Здогадки мирні оцінюють по черзі:
  // вгадав — шпигуни перемогли; помилився — вибуває лише той, хто помилився.
  function toGuess() { S.phase = 'guess'; S.guess = ''; S.guessBy = null; S.skips = {}; S.pending = {}; S.wrong = []; setTimer(T('guess'), afterGuess); }
  const guessDone = () => guessers().every(g => S.skips[g] || S.pending[g]);
  function afterGuess() { S.queue = Object.entries(S.pending).map(([by, text]) => ({ by, text })); S.pending = {}; nextVerdict(); }
  function nextVerdict() {
    const g = S.queue.shift();
    if (!g) return resolveNoGuess();
    S.guess = g.text; S.guessBy = g.by; S.phase = 'verdict'; S.verdict = {};
    newTurn(); setTimer(T('verdict'), finishVerdict);
  }
  // оцінюють мирні, які не вийшли з гри (втрата зв'язку голосу не скасовує)
  const judges = () => players.filter(p => !isSpy(p.id) && !p.left);
  const verdictDone = () => judges().filter(x => isOnline(x.id)).every(x => x.id in S.verdict);
  function finishVerdict() {
    const v = Object.values(S.verdict);
    const yes = v.filter(Boolean).length, no = v.length - yes;
    S.tally = { yes, no };
    // більшість тих, хто проголосував; при нічиї — на користь шпигуна
    const ok = yes > 0 && yes >= no;
    // усі здогадки партії — для фіналу (пропущений пізніше шанс їх не стирає)
    (S.guessLog = S.guessLog || []).push({ by: S.guessBy, text: S.guess, yes, no, ok, voteNo: S.voteNo });
    if (ok) return endGame('spy', 'guessed');
    const p = byId(S.guessBy); if (p) p.alive = false;
    S.wrong.push({ by: S.guessBy, guess: S.guess, tally: S.tally });
    nextVerdict();
  }
  function resolveNoGuess() {
    const outs = (S.res && S.res.outs) || [];
    const spiesLeft = S.spyIds.filter(id => byId(id) && byId(id).alive).length;
    const last = S.wrong && S.wrong[S.wrong.length - 1];
    if (last) { S.guess = last.guess; S.guessBy = last.by; S.tally = last.tally; }
    if (!spiesLeft) return endGame('town', last ? 'wrong' : 'caught');
    if (alive().length - spiesLeft <= spiesLeft) return endGame('spy', 'fewLeft');
    const maxVotes = S.spyIds.length > 1 ? 3 : 2;   // з двома шпигунами — до 3 голосувань
    if (S.voteNo >= maxVotes) return endGame('spy', 'survived');
    S.voteNo++;
    if (S.rp) {   // хтось із вбивць на волі: додатковий раунд і наступне голосування
      // кожна частина — окреме речення: «Х — убивця! Y — не вбивця. Але на волі ще двоє.»
      const parts = outs.length ? outs.map(o => (isSpy(o) ? `${nm(o)} — убивця!` : `${nm(o)} — не вбивця.`)) : ['Нікого не арештували.'];
      for (const w of S.wrong || []) if (!outs.includes(w.by)) parts.push(`${nm(w.by)} — убивця, не згадав місце й вибуває.`);
      if (outs.some(isSpy) || (S.wrong || []).length) parts.push(spiesLeft > 1 ? `Але на волі ще ${spiesLeft === 2 ? 'двоє' : 'троє'}.` : 'Але на волі ще один.');
      S.guess = ''; S.guessBy = null; S.tally = null;
      S.notice = parts.join(' ');
      return rpExtra();
    }
    const parts = outs.length ? outs.map(o => (isSpy(o) ? `${nm(o)} — шпигун!` : `${nm(o)} — не шпигун`)) : ['Нікого не вигнали'];
    if (spiesLeft && outs.some(isSpy)) { const i = parts.map((t, k) => (isSpy(outs[k]) ? k : -1)).filter(k => k >= 0).pop(); parts[i] += spiesLeft > 1 ? ` Але серед вас ще ${spiesLeft} шпигуни` : ' Але серед вас є ще один'; }
    for (const w of S.wrong || []) if (!outs.includes(w.by)) parts.push(`${nm(w.by)} — шпигун, помилився з локацією й вибуває`);
    S.guess = ''; S.guessBy = null; S.tally = null;
    if (S.voteNo === 3) {
      // «Жодної» рубрики: ні додаткової рубрики, ні повторного «Одного слова» — одразу голосування
      if (S.roundsWanted === 0) { toVote(); S.notice = parts.join('. '); return; }
      // перед третім голосуванням — ще один випадковий раунд, якого не було в цій партії
      const left = shuffle(roundsOn().filter(k => !(S.slots || []).includes(k)));
      if (left.length) {
        S.slots = (S.slots || []).concat(left[0]); S.late = true; S.lateIdx = S.slots.length - 1;
        // зіграна пізня рубрика теж іде в історію: наступна партія по змозі її не повторить
        room.lastRounds = room.lastRounds.filter(k => k !== left[0]).concat(left[0]);
        startSlot(S.slots.length - 1); S.notice = parts.join('. '); return;
      }
    }
    toWords();
    S.notice = parts.join('. ');
  }

  function toWords() { S.phase = 'words'; S.sub = {}; setTimer(T('words'), revealWords); }
  function revealWords() { S.words = { ...S.sub }; S.sub = {}; S.phase = 'wordsReveal'; setTimer(T('wordsReveal'), () => toVote()); }

  // рахунок між партіями: перемога шпигуна — +2 кожному шпигуну, перемога мирних — +1 кожному мирному.
  // Бонуси: +1 мирному, який хоч раз голосував за шпигуна («детектив»), +1 за «першу шпальту» в газеті.
  function endGame(winner, reason) {
    clearTimer(); S.phase = 'end';
    const gain = {}, bonus = (S.bonus || []).slice();
    const add = (id, n) => { gain[id] = (gain[id] || 0) + n; };
    for (const p of players) if (!p.left && isSpy(p.id) === (winner === 'spy')) add(p.id, winner === 'spy' ? 2 : 1);
    const sleuths = new Set();
    for (const r of S.voteLog || []) for (const [v, t] of Object.entries(r.votes || {})) if (!isSpy(v) && isSpy(t)) sleuths.add(v);
    for (const id of sleuths) bonus.push({ id, why: 'sleuth' });
    for (const b of bonus) if (byId(b.id) && !byId(b.id).left) add(b.id, 1);
    for (const [id, n] of Object.entries(gain)) { const p = byId(id); p.score = (p.score || 0) + n; }
    // бонуси тих, хто вийшов, не нараховуються — і в підсумку їх не показуємо
    S.win = { winner, reason, gain, bonus: bonus.filter(b => byId(b.id) && !byId(b.id).left) };
    // архів номерів: що це була за партія
    const nm = id => { const p = byId(id); return p ? p.name : '?'; };
    const lastGuess = (S.guessLog || []).slice(-1)[0] || {};
    room.history.unshift({ n: (room.history[0] ? room.history[0].n : 0) + 1, theme: S.theme, loc: S.location, spies: S.spyIds.map(nm), winner, reason,
      guess: S.guess || lastGuess.text || '', guessBy: (S.guess ? S.guessBy : lastGuess.by) ? nm(S.guess ? S.guessBy : lastGuess.by) : '',
      guesses: (S.guessLog || []).map(g => ({ by: nm(g.by), text: g.text, ok: !!g.ok })), out: (S.voteLog || []).flatMap(r => (r.outs || []).map(nm)), rounds: (S.slots || []).filter(Boolean), rp: S.rp ? rpSc().title : '', players: players.filter(p => !p.left).length, at: Date.now() });
    room.history = room.history.slice(0, 30);
  }
  function toLobby() { clearTimer(); S = { phase: 'lobby' }; players = players.filter(p => !p.left); players.forEach(p => { p.alive = true; p.char = ''; }); }

  // гравець вийшов посеред партії: вибуває; якщо пішов шпигун або лишилось менше 3 — партію зупиняємо
  function leaveMidGame(p) {
    const id = p.id, who = p.char || p.name;
    p.left = true; p.alive = false;
    if (room.hostId === id) {
      const next = players.find(x => !x.left && isOnline(x.id)) || players.find(x => !x.left);
      room.hostId = next ? next.id : null; room.hostOffSince = 0;
    }
    const here = players.filter(x => !x.left);
    if (S.phase === 'end') return;
    if (isSpy(id) || here.length < 3) {
      toLobby();
      S.notice = `${who} вийшов із гри — партію зупинено.` + (here.length < 3 ? ' Замало гравців.' : '');
      return;
    }
    // прибрати з черги ходів. Хто ходить зараз, запам'ятовуємо ДО зміни черги:
    // вихід попереднього чи наступного не змінює ні хід, ні предмет, ні питання, ні час.
    if (S.order && ['questions', 'items'].includes(S.phase)) {
      const i = S.order.indexOf(id);
      if (i >= 0) {
        const wasCur = i === S.idx, wasTarget = S.target === id;
        S.order.splice(i, 1);
        if (i < S.idx) S.idx--;
        if (S.phase === 'questions') {
          if (wasCur) { if (S.idx >= S.order.length) afterQuestions(); else startAsk(); }
          else if (wasTarget) startAsk();   // адресата питання вже нема — хід питаючого спочатку з новим адресатом
          else S.target = S.order[(S.idx + 1) % S.order.length];
        } else if (wasCur) { S.idx--; nextItem(); }
      }
    }
    if (S.order && ['rpScene', 'rpExtra'].includes(S.phase)) {
      const i = S.order.indexOf(id);
      if (i >= 0) {
        S.order.splice(i, 1);
        if (i === S.idx && rpSpeaking()) { S.idx--; rpAdvance(); }
        else {
          if (i < S.idx) S.idx--;
          // мовець той самий, але черга змінилась: новий turnId, щоб запізніле «Назад» не діяло на нову чергу.
          // Чернетку клієнт прив'язує до партії, сцени й мовця, а не до turnId чи номера в черзі.
          if (rpSpeaking()) S.turnId = rid();
        }
      }
    }
    if (S.phase === 'rpScene' && S.asker === id) S.asker = null;
    if (S.votes) for (const [k, t] of Object.entries(S.votes)) if (k === id || t === id) delete S.votes[k];
    if (S.cands) S.cands = S.cands.filter(x => x !== id);
    // явний вихід скасовує його рішення щодо здогадки (обрив зв'язку — ні)
    if (S.verdict) delete S.verdict[id];
    // «Газета»: його голос і голоси за його запис скасовуються, запис зникає з голосування
    if (FAV_PHASES.includes(S.phase)) {
      if (S.stage === 'vote') {
        for (const [k, t] of Object.entries(S.fav || {})) if (k === id || t === id) delete S.fav[k];
        const ent = S.phase === 'reviewReveal' ? S.reviews : S.texts;
        if (ent) delete ent[id];
      } else if ((S.favWin || []).includes(id)) {
        S.favWin = S.favWin.filter(x => x !== id);
        (S.favGone = S.favGone || []).push(id);   // A21: клієнт пише «переможець вийшов», а не «голоси розійшлися»
        S.bonus = (S.bonus || []).filter(b => !(b.id === id && b.why === 'front'));
      }
    }
    S.notice = (S.notice ? S.notice + " " : "") + `${who} вийшов із гри.`;
    switch (S.phase) {
      case 'roles': if (here.every(x => S.sub[x.id])) toNames(); break;
      case 'names': {
        const i = S.order.indexOf(id);
        if (i >= 0) { S.order.splice(i, 1); if (i < S.idx) S.idx--; else if (i === S.idx) { S.idx--; nextName(); } }
        break;
      }
      case 'drawing': if (alive().every(x => S.sub[x.id])) revealDrawings(); break;
      case 'words': if (alive().every(x => S.sub[x.id])) revealWords(); break;
      case 'emoji': if (alive().every(x => S.sub[x.id])) revealEmoji(); break;
      case 'review': if (alive().every(x => S.sub[x.id])) revealReview(); break;
      case 'horoscope': case 'ads': case 'headline': if (alive().every(x => S.sub[x.id])) revealText(S.phase); break;
      case 'reviewReveal': case 'horoscopeReveal': case 'adsReveal': case 'headlineReveal': if (S.stage === 'vote' && favDone()) finishFav(); break;
      case 'scene': if (alive().every(x => S.sub[x.id])) revealScene(); break;
      case 'vote': {
        const rest = S.revote && S.cands ? S.cands.filter(x => byId(x) && byId(x).alive) : null;
        // A19: на переголосуванні лишився один кандидат — виганяємо його без голосування (обидва режими)
        if (rest && rest.length === 1) {
          clearTimer();
          const counts = {};
          for (const t of Object.values(S.votes)) counts[t] = (counts[t] || 0) + 1;
          (S.voteLog = S.voteLog || []).push({ no: S.voteNo, revote: true, votes: { ...S.votes }, outs: [...rest], auto: true });
          finishVote(counts, rest, true);
          S.notice = `${who} вийшов із гри.`;
          break;
        }
        if (S.revote && S.cands) S.notice = `${revoteNotice()}. ${who} вийшов із гри.`;
        if (voteDone()) tally();
        break;
      }
      case 'verdict': if (verdictDone()) finishVerdict(); break;
    }
  }

  // «Далі» / «Не чекати» від ведучого
  function hostNext() {
    switch (S.phase) {
      case 'rpIntro': return toRoles();
      case 'rpScene': if (S.stage === 'after' && Date.now() - S.afterAt < RP_AFTER_LOCK) return; return rpAdvance();
      case 'rpExtra': return rpAdvance();
      case 'rpDiscuss': return toVote();
      case 'roles': return toNames();
      case 'names': return nextName();
      case 'namesReveal': return afterNames();
      case 'questions': return questionsTimeout();
      case 'drawing': return revealDrawings();
      case 'drawReveal': return roundDone();
      case 'items': return itemsTimeout();
      case 'itemsDone': return roundDone();
      case 'emoji': return revealEmoji();
      case 'emojiReveal': return roundDone();
      case 'review': return revealReview();
      case 'horoscope': case 'ads': case 'headline': return revealText(S.phase);
      case 'reviewReveal': case 'horoscopeReveal': case 'adsReveal': case 'headlineReveal': return favTimeout();
      case 'scene': return revealScene();
      case 'sceneReveal': return roundDone();
      case 'vote': return tally();
      case 'voteResult': return toGuess();
      case 'guess': return afterGuess();
      case 'verdict': return;   // рішення мирних не можна пропустити
      case 'words': return revealWords();
      case 'wordsReveal': return toVote();
    }
  }

  // ---------- дії ----------
  function addPlayer(name) {
    let n = name, k = 2;
    while (players.some(x => x.name.toLowerCase() === n.toLowerCase())) n = `${name} ${k++}`;
    const np = { id: rid(), token: rid(12), name: n, alive: true, char: '' };
    players.push(np);
    return np;
  }

  function handle(b) {
    const p = byToken(b.token), id = p ? p.id : null;
    const isHost = b.key === room.hostKey || (id && id === room.hostId);
    switch (b.action) {
      case 'join': {
        const name = String(b.name || '').trim().slice(0, 16);
        if (p) { if (name && S.phase === 'lobby') p.name = name; setSeen(p.id, b.seen); return { id: p.id, token: p.token }; }
        if (S.phase !== 'lobby') return { error: 'Гра вже йде. Дочекайтеся наступної партії.' };
        if (!name) return { error: "Введіть ім'я" };
        if (players.length >= MAX_PLAYERS) return { error: `У кімнаті вже ${MAX_PLAYERS} гравців` };
        const np = addPlayer(name);
        setSeen(np.id, b.seen);
        // кімнату веде телефон, а ведучого нема (усі вийшли й зібрались знову) — ведучим стає перший, хто зайшов;
        // кімнату, яку веде екран, вхід за кодом керування не дає
        if (!room.hostId && (b.asHost || !room.screenHost)) room.hostId = np.id;
        return { id: np.id, token: np.token };
      }
      case 'leave':
        if (!p) return {};
        if (S.phase === 'lobby') {
          players = players.filter(x => x.id !== id);
          online.delete(id); polled.delete(id);
          if (room.hostId === id) room.hostId = players[0] ? players[0].id : null;
        } else leaveMidGame(p);
        return {};
      // ведучий-гравець переходить на великий екран того ж пристрою: виходить зі списку,
      // ведучим лишається лише екран з ключем (hostId не передається іншому гравцю)
      case 'toScreen':
        if (!p || id !== room.hostId) return { error: 'Це може лише ведучий' };
        if (S.phase !== 'lobby') return { error: 'Перейти на великий екран можна лише в лобі' };
        players = players.filter(x => x.id !== id);
        room.hostId = null; room.hostOffSince = 0; room.screenHost = true;
        if (seen.has(id)) { setSeen('screen', [...seen.get(id)]); seen.delete(id); }
        return { key: room.hostKey };
      case 'ready':
        if (S.phase === 'roles' && p) { S.sub[id] = true; if (players.every(x => x.left || S.sub[x.id])) toNames(); }
        return {};
      // рольовий: гравець сам обирає силует на своєму фото (0 — за замовчуванням)
      case 'sil':
        if (p) { const v = Math.floor(+b.sil); p.sil = v >= 1 && v <= 6 ? v : 0; }
        return {};
      // рольовий: мовець закінчив розповідь; той, хто ставив уточнення, поставив питання
      case 'rpDone':
        if (rpSpeaking() && S.order[S.idx] === id && (b.idx == null || b.idx === S.idx) && matchesRpTurn(b.turnId)) rpAdvance();
        return {};
      // рольовий на відстані: мовець пише розповідь сцени; потім пауза, щоб усі прочитали, і хід переходить далі
      case 'rpText': {
        const t = String(b.text || '').trim().slice(0, RP_TEXT_MAX);
        if (!room.settings.remote || S.phase !== 'rpScene' || S.stage !== 'talk' || S.order[S.idx] !== id || !matchesRpTurn(b.turnId) || !t || S.rpText) return {};
        S.rpText = { by: id, text: t };
        const read = rpReadT(t);
        if (S.paused) S.pausedLeft = read; else setTimer(read, rpAdvance);
        return {};
      }
      case 'rpAsked':
        if (S.phase === 'rpScene' && S.stage === 'after' && p && (S.asker ? S.asker === id : p.alive) && Date.now() - S.afterAt >= RP_AFTER_LOCK && (b.scene == null || b.scene === S.scene)) rpAdvance();
        return {};
      case 'name': {
        if (!matchesTurn(b.turnId)) return {};
        const t = String(b.text || '').trim().slice(0, 40);
        if (S.phase === 'names' && t && S.order[S.idx] === id && !S.sub[id]) { S.sub[id] = t; nextName(); }
        return {};
      }
      // ---- чат і текстові відповіді (гра на відстані) ----
      case 'chat': {
        const t = String(b.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
        if (!p || !t) return {};
        if (Date.now() - (room.chatAt.get(id) || 0) < 700) return { error: 'Не так швидко 🙂' };
        room.chatAt.set(id, Date.now());
        const showChar = !['lobby', 'roles', 'names'].includes(S.phase) && p.char;
        room.chat.push({ i: ++room.chatSeq, from: id, who: showChar ? p.char : p.name, text: t, t: Date.now() });
        if (room.chat.length > 80) room.chat.splice(0, room.chat.length - 80);
        return {};
      }
      case 'askText': {   // той, хто питає, пише питання
        const t = String(b.text || '').trim().slice(0, 200);
        if (S.phase === 'questions' && S.order[S.idx] === id && t && !S.qa.q) S.qa.q = t;
        return {};
      }
      case 'answerText': {   // той, кого питають, пише відповідь — потім 8 с, щоб усі прочитали
        const t = String(b.text || '').trim().slice(0, 200);
        if (S.phase === 'questions' && S.target === id && S.qa.q && t && !S.qa.a) { S.qa.a = t; readThen(nextAsk); }
        return {};
      }
      case 'explainText': {   // пояснення до предмета текстом
        const t = String(b.text || '').trim().slice(0, 240);
        const it = S.phase === 'items' && S.stage === 'explain' && S.order[S.idx] === id && S.items.find(x => x.by === id);
        if (it && t && !it.txt) { it.txt = t; readThen(nextItem); }
        return {};
      }
      case 'asked':
        if (S.phase === 'questions' && S.stage === 'ask' && S.order[S.idx] === id) nextAsk();
        return {};
      case 'scene':
        if (S.phase === 'scene' && p && p.alive && typeof b.img === 'string' && b.img.startsWith('data:image/') && b.img.length < 6e5) {
          S.sub[id] = b.img;
          const keep = keepImg('scene', id, b.img);
          if (alive().every(x => S.sub[x.id])) revealScene();
          return { keep };
        }
        return {};
      case 'draw':
        if (S.phase === 'drawing' && p && p.alive && typeof b.img === 'string' && b.img.startsWith('data:image/') && b.img.length < 6e5) {
          S.sub[id] = b.img;
          const keep = keepImg('draw', id, b.img);
          if (alive().every(x => S.sub[x.id])) revealDrawings();
          return { keep };
        }
        return {};
      // після перезапуску сервера телефон сам повертає свою вже здану роботу (зашифровану сервером копію)
      case 'restoreImg': {
        const d = p && unseal(b.keep);
        if (!d || d.code !== room.code || d.game !== S.game || d.id !== id || typeof d.img !== 'string') return {};
        if (d.kind === 'draw' && S.phase === 'drawing' && p.alive) { S.sub[id] = d.img; if (alive().every(x => S.sub[x.id])) revealDrawings(); }
        else if (d.kind === 'draw' && S.phase === 'drawReveal') (S.drawings = S.drawings || {})[id] = d.img;
        else if (d.kind === 'scene' && S.phase === 'scene' && p.alive) { S.sub[id] = d.img; if (alive().every(x => S.sub[x.id])) revealScene(); }
        else if (d.kind === 'scene' && S.phase === 'sceneReveal') (S.scenes = S.scenes || {})[id] = d.img;
        return {};
      }
      case 'pick':
        if (S.phase === 'items' && S.stage === 'pick' && S.order[S.idx] === id) {
          const it = S.items[b.index];
          if (it && !it.by && !S.items.some(x => x.by === id)) { it.by = id; startExplain(); }
        }
        return {};
      case 'emoji': {
        const e = onlyEmoji(b.text).slice(0, 3);
        if (S.phase === 'emoji' && p && p.alive && e.length === 3) { S.sub[id] = e.join(' '); if (alive().every(x => S.sub[x.id])) revealEmoji(); }
        return e.length === 3 ? {} : { error: 'Потрібно рівно 3 емодзі' };
      }
      case 'review': {
        const t = String(b.text || '').trim().slice(0, 140), st = Math.round(+b.stars);
        if (S.phase !== 'review' || !p || !p.alive) return {};
        if (!t || !(st >= 1 && st <= 5)) return { error: 'Напиши відгук і постав зірки' };
        S.sub[id] = { t, s: st };
        if (alive().every(x => S.sub[x.id])) revealReview();
        return {};
      }
      case 'text': {
        if (!TEXT_KINDS.includes(S.phase) || !p || !p.alive) return {};
        const t = String(b.text || '').trim().slice(0, TEXT_MAX[S.phase]);
        if (!t) return { error: 'Напиши текст' };
        S.sub[id] = t;
        if (alive().every(x => S.sub[x.id])) revealText(S.phase);
        return {};
      }
      case 'fav': {
        if (!FAV_PHASES.includes(S.phase) || S.stage !== 'vote' || !p || !p.alive) return {};
        const t = String(b.target || ''), ent = (S.phase === 'reviewReveal' ? S.reviews : S.texts) || {};
        if (t === id || !ent[t]) return { error: 'Обери чужий запис' };
        S.fav[id] = t;
        if (favDone()) finishFav();
        return {};
      }
      case 'explained':
        if (S.phase === 'items' && S.stage === 'explain' && S.order[S.idx] === id) nextItem();
        return {};
      case 'vote': {
        const t = byId(b.target);
        if (S.phase === 'vote' && p && p.alive && t && t.alive && t.id !== id && (!S.cands || S.cands.includes(t.id))) {
          S.votes[id] = t.id;
          if (voteDone()) tally();
        }
        return {};
      }
      case 'guess': {
        const t = String(b.text || '').trim().slice(0, 60);
        if (S.phase === 'guess' && guessers().includes(id) && !S.skips[id] && !S.pending[id] && t) { S.pending[id] = t; if (guessDone()) afterGuess(); }
        return {};
      }
      case 'skip':
        if (S.phase === 'guess' && guessers().includes(id)) {
          S.skips[id] = true;
          if (guessDone()) afterGuess();
        }
        return {};
      case 'verdict':
        // рішення прив'язане до конкретної здогадки: запізнілий повтор не голосує за наступну
        if (b.turnId != null && b.turnId !== S.turnId) return {};
        if (b.guessBy != null && b.guessBy !== S.guessBy) return {};
        if (b.game != null && b.game !== S.game) return {};
        if (S.phase === 'verdict' && p && !isSpy(id)) {
          S.verdict[id] = !!b.yes;
          if (verdictDone()) finishVerdict();
        }
        return {};
      case 'word': {
        const w = String(b.text || '').trim().split(/\s+/)[0].slice(0, 24);
        if (S.phase === 'words' && p && p.alive && w) { S.sub[id] = w; if (alive().every(x => S.sub[x.id])) revealWords(); }
        return {};
      }
      // ведучий
      case 'pause': case 'resume': case 'plus': case 'qback': case 'qrepeat': {
        if (!isHost) return { error: 'Це може лише ведучий' };
        const ph = S.phase, a = b.action;
        if (a === 'qback' && ph !== 'questions') {
          if (!rpSpeaking() || S.idx <= 0 || !b.turnId || b.turnId !== S.turnId) return {};
          S.idx--;
          startRpTurn();
          return {};
        }
        if (ph !== 'questions' && (a === 'qrepeat' || !['items', 'rpScene', 'rpExtra', 'rpDiscuss'].includes(ph))) return {};
        if (!matchesTurn(b.turnId)) return {};
        if (a === 'pause') {
          if (S.paused || !S.endsAt) return {};
          S.pausedLeft = Math.max(1, Math.ceil((S.endsAt - Date.now()) / 1000));
          clearTimeout(timer); timer = null; S.endsAt = 0; S.paused = true;
        } else if (a === 'resume') {
          if (!S.paused) return {};
          setTimer(S.pausedLeft || 30, TIMEOUT[ph]);
        } else if (a === 'plus') {
          if (S.paused) S.pausedLeft = Math.min(600, (S.pausedLeft || 0) + 60);
          else if (S.endsAt) setTimer(Math.min(600, (S.endsAt - Date.now()) / 1000 + 60), TIMEOUT[ph]);
        } else if (a === 'qback') { S.idx = Math.max(0, S.idx - 1); startAsk(); }
        else startAsk();   // qrepeat: той самий хід спочатку
        return {};
      }
      case 'start': case 'next': case 'lobby': case 'kick': case 'settings': case 'resetScore': {
        if (!isHost) return { error: 'Це може лише ведучий' };
        if (b.action === 'settings') {
          if (S.phase !== 'lobby' && S.phase !== 'end') return { error: 'Налаштування — лише між партіями' };
          const n = b.settings || {}, st = room.settings;
          if ([0, 1, 2, 3].includes(n.rounds)) st.rounds = n.rounds;
          // «Жодної» рубрики: перемикачі рубрик заблоковані, їхній стан зберігається до вибору іншої кількості
          const roundsLocked = st.rounds === 0;
          for (const k of [...ROUNDS, 'remote']) if (typeof n[k] === 'boolean' && !(roundsLocked && ROUNDS.includes(k))) st[k] = n[k];
          if ([0.67, 1, 1.5].includes(n.pace)) { st.pace = n.pace; st.times = {}; }   // темп скидає ручний час
          if (n.times && typeof n.times === 'object') {
            st.times = { ...(st.times || {}) };
            for (const [k, v] of Object.entries(n.times)) if (TIME_KEYS.includes(k)) { const sec = Math.round(+v); if (v === null) delete st.times[k]; else if (sec >= 10 && sec <= 600) st.times[k] = sec; }
          }
          if ([0, 1, 2, 3].includes(n.spies)) st.spies = n.spies;
          if (['classic', 'roleplay'].includes(n.mode)) st.mode = n.mode;
          return {};
        }
        if (b.action === 'resetScore') { players.forEach(x => { x.score = 0; }); return {}; }
        if (b.action === 'start') { const e = startGame(); return e ? { error: e } : {}; }
        if (b.action === 'next') {
          // хід усередині етапу: «Далі» для вже завершеного ходу не завершує наступний
          if (!matchesTurn(b.turnId)) return {};
          if (b.idx != null && turnPhase() && b.idx !== S.idx) return {};
          // захист від подвійного тапу: кнопка «Далі» стоїть на тому самому місці в кожній фазі,
          // тож другий тап міг пропустити наступний раунд
          if (b.ph) {   // запити з кнопок клієнта несуть фазу, яку бачив ведучий
            if (b.ph !== S.phase || (b.stg || '') !== pubStage()) return {};
            // кажемо клієнту, скільки чекати: на повільному зв'язку він повторить саме цей хід, а не загубить дотик
            const left = 900 - (Date.now() - (room.lastNextAt || 0));
            if (left > 0) return { wait: left };
          }
          room.lastNextAt = Date.now();
          hostNext(); return {};
        }
        if (b.action === 'lobby') { toLobby(); return {}; }
        if (S.phase === 'lobby' && b.target !== room.hostId) players = players.filter(x => x.id !== b.target);
        return {};
      }
    }
    return { error: 'Невідома дія' };
  }

  // ---------- що бачить кожен ----------
  function view(token, isScreenHost) {
    const ph = S.phase;
    const showChars = !['lobby', 'roles', 'names'].includes(ph);
    const p = byToken(token);
    const v = {
      code: room.code, phase: ph, stage: pubStage(), now: Date.now(), endsAt: S.endsAt || 0, paused: !!S.paused, pausedLeft: S.pausedLeft || 0, game: S.game || '',
      theme: ph === 'lobby' ? null : S.theme, hostId: room.hostId, screenHost: !!room.screenHost,
      // прогноз — для тих, хто ввійде в гру на старті (онлайн)
      spies: ph === 'lobby' ? spyCount(players.filter(x => isOnline(x.id)).length, room.settings.mode === 'roleplay' ? 0 : room.settings.spies) : S.spyIds.length, rpRange: [RP_MIN, RP_MAX], maxPlayers: MAX_PLAYERS,
      maxLen: MAX_LEN,
      notice: S.notice || '', voteNo: S.voteNo || 1, need: ph === 'vote' ? S.need || 1 : 1, extra: S.extra || null, slots: S.slots || null, pre: S.pre == null ? 1 : S.pre, slot: S.slot == null ? null : S.slot, lateIdx: S.lateIdx == null ? null : S.lateIdx,
      players: players.map(x => ({ id: x.id, name: x.name, alive: x.alive !== false, left: !!x.left, online: isOnline(x.id), char: showChars ? x.char : '', score: x.score || 0, sil: x.sil || 0 })),
      settings: room.settings,
      done: [],
    };
    if (['roles', 'names', 'drawing', 'words', 'emoji', 'scene', 'review', ...TEXT_KINDS].includes(ph)) v.done = Object.keys(S.sub || {});
    if (ph === 'lobby' || ph === 'end') {
      v.times = Object.fromEntries(TIME_KEYS.map(k => [k, T(TIME_BASE[k] || k)]));
      // фактичний час етапів рольового режиму (імена, голосування й шанс — спільні з Класикою ключі)
      v.rpTimes = Object.fromEntries(['rpIntro', 'rpRoles', 'nameTurn', 'rpTalk', 'rpGroupTalk', 'rpAfter', 'rpDiscuss', 'vote', 'guess', 'verdict', 'rpExtra'].map(k => [k, T(k)]));
    }
    if (ph === 'scene') v.stickers = S.stickers;
    if (ph === 'sceneReveal') v.scenes = S.scenes;
    if (ph === 'vote') { v.done = Object.keys(S.votes); v.cands = S.cands; v.revote = !!S.revote; }
    // шанс шпигуна й оцінка здогадки: у спільному стані немає персональних відміток (видали б команду)
    if (ph === 'guess') v.done = [];
    if (ph === 'verdict') { v.done = []; v.guess = S.guess; v.guessBy = S.guessBy; }
    if (ph === 'emojiReveal') v.emojis = S.emojis;
    if (ph === 'reviewReveal') v.reviews = S.reviews;
    if (TEXT_KINDS.some(k => ph === k + 'Reveal')) v.texts = S.texts;
    if (FAV_PHASES.includes(ph)) { v.stage = S.stage; v.done = Object.keys(S.fav || {}); v.favNeed = favVoters().length; if (S.stage === 'won') { v.favWin = S.favWin; v.favCount = S.favCount; v.favGone = S.favGone || []; } }
    if (ph === 'names') { v.order = S.order; v.idx = S.idx; v.named = S.sub; }
    if (ph === 'questions') v.qa = S.qa || { q: '', a: '' };
    v.chat = room.chat;
    const sc = ph !== 'lobby' && rpSc();
    if (sc) {
      // розподіл ролей — у публічному порядку гравців (і для старих знімків)
      const roleOf = Object.fromEntries(players.filter(x => S.rp.roleOf[x.id]).map(x => [x.id, S.rp.roleOf[x.id]]));
      v.rp = { id: sc.id, title: sc.title, intro: sc.intro, nScenes: sc.scenes.length, roleOf };
      if (ph === 'rpScene') {
        const c = sc.scenes[S.scene];
        v.rp.scene = { i: S.scene, title: c.title, host: c.host, group: c.speakers.length > 1,
          text: S.stage === 'talk' && S.rpText ? S.rpText.text : '',
          after: S.stage === 'after' ? { text: c.after.text, by: S.asker || null, wait: Math.max(0, RP_AFTER_LOCK - (Date.now() - S.afterAt)) } : null };
        v.order = S.order; v.idx = S.idx; v.stage = S.stage;
      }
      if (ph === 'rpExtra') { v.rp.extra = rpExtraOf(sc); v.order = S.order; v.idx = S.idx; }
      if (ph === 'guess') v.rp.arrested = S.res?.outs || [];
      if (ph === 'end') { v.rp.plan = sc.plan; v.rp.killers = sc.killers; }
    }
    if (turnPhase()) v.turnId = S.turnId;
    if (S.needImg && IMG_PHASES.includes(ph)) v.needImg = true;
    if (ph === 'questions' || ph === 'items') { v.order = S.order; v.idx = S.idx; v.stage = S.stage; v.target = S.target || null; }
    if (ph === 'items' || ph === 'itemsDone') v.items = S.items;
    if (ph === 'drawReveal') v.drawings = S.drawings;
    if (ph === 'voteResult') v.res = S.res;
    if (ph === 'wordsReveal') v.words = S.words;
    if (ph === 'lobby' || ph === 'end') v.history = room.history;
    if (ph === 'end') v.end = { ...S.win, votes: S.voteLog || [], location: S.location, spyIds: S.spyIds, guess: S.guess || '', guessBy: S.guessBy || null, tally: S.win.reason === 'guessed' || S.win.reason === 'wrong' ? S.tally : null,
      guesses: (S.guessLog || []).map(g => ({ by: g.by, text: g.text, yes: g.yes, no: g.no, ok: !!g.ok, voteNo: g.voteNo })) };

    const amHost = isScreenHost || (p && p.id === room.hostId);
    v.amHost = !!amHost;
    if (amHost) {
      v.lanUrls = lanUrls();
    }
    if (p) {
      const inGame = ph !== 'lobby';
      const amSpy = inGame && isSpy(p.id);
      v.me = {
        id: p.id, name: p.name, alive: p.alive !== false, isSpy: amSpy,
        partners: amSpy ? S.spyIds.filter(x => x !== p.id).map(nm) : [],
        canGuess: ph === 'guess' && amSpy && guessers().includes(p.id) && !S.skips[p.id] && !(S.pending || {})[p.id],
        skipped: ph === 'guess' && amSpy && !!(S.skips || {})[p.id],
        guessed: ph === 'guess' && amSpy ? (S.pending || {})[p.id] || null : null,
        partnerIn: amSpy && S.spyIds.some(x => x !== p.id && byId(x) && byId(x).alive),
        location: inGame && !amSpy ? S.location : null,
        mine: S.sub ? S.sub[p.id] || null : null,
        favPick: FAV_PHASES.includes(ph) && S.fav ? S.fav[p.id] || null : null,
        vote: S.votes ? S.votes[p.id] || null : null,
        verdict: S.verdict && p.id in S.verdict ? S.verdict[p.id] : null,
      };
      if (sc && S.rp.roleOf[p.id]) {
        const role = S.rp.roleOf[p.id];
        v.me.rp = { role, text: sc.dossier[role] || '' };
        // вбивці знають одне одного, як шпигуни в класиці: ролі спільників (ім'я — коли вже назвались)
        if (inGame && isSpy(p.id)) v.me.rp.partners = S.spyIds.filter(x => x !== p.id).map(x => ({ id: x, role: S.rp.roleOf[x], name: showChars ? nm(x) : '' }));
      }
      if ((ph === 'drawing' || ph === 'scene') && v.me.mine) v.me.mine = true;   // картинку назад не шлемо
    } else v.me = null;
    return v;
  }
  // ---------- знімок для відновлення після перезапуску сервера ----------
  function snapshot() {
    const s = { ...S };
    if (s.phase === 'drawing' || s.phase === 'scene') s.sub = {};
    // малюнки важкі — у знімок не йдуть; після відновлення телефони самі повертають свої (restoreImg)
    delete s.drawings; delete s.scenes;
    return { code: room.code, hostKey: room.hostKey, hostId: room.hostId, screenHost: !!room.screenHost, settings: room.settings, chat: room.chat, chatSeq: room.chatSeq, lastRounds: room.lastRounds, history: room.history, rpPlayed: room.rpPlayed, players, S: s, seen: Object.fromEntries(seen), played, recentThemes, t: Date.now() };
  }
  const TIMEOUT = {
    roles: toNames, names: nextName, namesReveal: afterNames, questions: nextAsk,
    drawing: revealDrawings, drawReveal: roundDone, items: itemsTimeout, itemsDone: roundDone,
    emoji: revealEmoji, emojiReveal: roundDone,
    review: revealReview, reviewReveal: favTimeout, horoscope: () => revealText('horoscope'), horoscopeReveal: favTimeout, ads: () => revealText('ads'), adsReveal: favTimeout, headline: () => revealText('headline'), headlineReveal: favTimeout,
    scene: revealScene, sceneReveal: roundDone,
    vote: tally, voteResult: toGuess,
    guess: afterGuess, verdict: finishVerdict, words: revealWords, wordsReveal: () => toVote(),
    rpIntro: toRoles, rpScene: rpAdvance, rpExtra: rpAdvance, rpDiscuss: () => toVote(),
  };
  function restore(d) {
    room.hostKey = d.hostKey; room.hostId = d.hostId;
    // старі знімки без ознаки: кімнату без ведучого-гравця вважаємо кімнатою екрана
    room.screenHost = d.screenHost == null ? !d.hostId : !!d.screenHost;
    for (const [k, l] of Object.entries(d.seen || {})) setSeen(k, l);
    played = cleanSeen(d.played || d.used); recentThemes = (d.recentThemes || [d.lastTheme]).filter(t => THEMES[t]);
if (d.settings) room.settings = { ...room.settings, ...d.settings, times: { ...((d.settings || {}).times || {}) } }; if (d.chat) { room.chat = d.chat; room.chatSeq = d.chatSeq || 0; } room.lastRounds = d.lastRounds || []; room.history = d.history || []; room.rpPlayed = d.rpPlayed || [];
    players = d.players; S = d.S;
    if (turnPhase() && !S.turnId) S.turnId = rid();
    if (S.phase === 'drawReveal') S.drawings = {};
    if (S.phase === 'sceneReveal') S.scenes = {};
    if (IMG_PHASES.includes(S.phase)) S.needImg = true;   // телефони повернуть уже здані роботи
    const fn = TIMEOUT[S.phase];
    if (fn && S.endsAt) setTimer(Math.max(15, (S.endsAt - d.t) / 1000 + 10), fn);   // +10 с на перепідключення
    else S.endsAt = 0;
  }
  let snapCache = '', snapAt = 0;
  const snap = () => { if (Date.now() - snapAt > 300) { snapCache = seal(snapshot()); snapAt = Date.now(); } return snapCache; };
  const send = c => { const v = view(c.token, c.host); v.snap = snap(); c.res.write('data: ' + JSON.stringify(v) + '\n\n'); };
  const broadcast = () => { snapAt = 0; for (const c of room.conns) { try { send(c); } catch (e) {} } };

  // якщо ведучий-гравець зник більш ніж на 20 с — ведучим стає наступний гравець онлайн
  function checkHost() {
    // кімнату вів телефон, а ведучого не лишилось — ним стає перший гравець онлайн
    if (!room.hostId && !room.screenHost) {
      const first = players.find(x => isOnline(x.id));
      if (first) { room.hostId = first.id; room.hostOffSince = 0; broadcast(); }
      return;
    }
    if (!room.hostId) return;
    if (isOnline(room.hostId)) { room.hostOffSince = 0; return; }
    if (!room.hostOffSince) { room.hostOffSince = Date.now(); return; }
    if (Date.now() - room.hostOffSince > 20000) {
      const next = players.find(x => x.id !== room.hostId && isOnline(x.id));
      if (next) { room.hostId = next.id; room.hostOffSince = 0; broadcast(); }
    }
  }

  Object.assign(room, {
    handle, view, send, broadcast, isOnline, byToken, restore, snap,
    tokenId: t => { const p = byToken(t); return p ? p.id : ''; },
    setSeen,
    brief: pid => ({ phase: S.phase || 'lobby', n: players.filter(p => !p.left).length, isHost: !!pid && pid === room.hostId }),
    checkHost, stop: () => clearTimeout(timer),
  });
  rooms.set(room.code, room);
  return room;
}

setInterval(() => {
  for (const [code, r] of rooms) {
    r.checkHost();
    if (!r.conns.size && Date.now() - r.lastActive > 3 * 3600e3) { r.stop(); rooms.delete(code); }
  }
}, 5000);

// ---------- мережа ----------
function lanUrls() {
  const list = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if ((a.family === 'IPv4' || a.family === 4) && !a.internal) {
        let score = 0;
        if (/^192\.168\./.test(a.address)) score += 3;
        else if (/^10\./.test(a.address)) score += 2;
        else if (/^172\.(1[6-9]|2\d|3[01])\./.test(a.address)) score += 1;
        if (/vEthernet|VirtualBox|VMware|WSL|Docker|Hyper-V|vmnet|Loopback|Bluetooth/i.test(name)) score -= 10;
        list.push({ score, url: `http://${a.address}:${PORT}/` });
      }
    }
  }
  list.sort((a, b) => b.score - a.score);
  return list.map(x => x.url);
}

setInterval(() => {
  for (const r of rooms.values()) for (const c of r.conns) { try { c.res.write('event: ping\ndata: 1\n\n'); } catch (e) {} }
}, 15000);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
const ROUTES = { '/': 'index.html', '/play': 'index.html', '/play/': 'index.html', '/screen': 'screen.html', '/screen/': 'screen.html' };
const getRoom = code => rooms.get(String(code || '').trim().toUpperCase());
const json = (res, obj) => { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };

const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || '';
const CORS_PATHS = new Set(['/api', '/events', '/state', '/exists']);
// Старий домен на Render: сторінки переводимо на новий фронтенд, API лишаємо як є
const SITE_URL = (process.env.SITE_URL || 'https://shpyhun.vechirniy.workers.dev').replace(/\/+$/, '');
const isOldHost = host => /\.onrender\.com$/i.test(String(host || '').split(':')[0]);

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://local');
  const q = k => u.searchParams.get(k) || '';

  if ((req.method === 'GET' || req.method === 'HEAD') && !CORS_PATHS.has(u.pathname) && isOldHost(req.headers.host)) {
    res.writeHead(301, { Location: SITE_URL + u.pathname + u.search, 'Cache-Control': 'no-cache' });
    return res.end();
  }

  if (FRONTEND_ORIGIN && CORS_PATHS.has(u.pathname)) {
    res.setHeader('Access-Control-Allow-Origin', FRONTEND_ORIGIN);
    res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      });
      return res.end();
    }
  }

  if (req.method === 'GET' && u.pathname === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 1500\n\n');
    const room = getRoom(q('room'));
    if (!room) { res.write('data: {"noRoom":true}\n\n'); return res.end(); }
    const c = { res, token: q('t'), host: q('key') === room.hostKey };
    const pid = room.tokenId(c.token);
    room.conns.add(c); room.lastActive = Date.now();
    if (pid) room.online.set(pid, (room.online.get(pid) || 0) + 1);
    room.broadcast();
    req.on('close', () => {
      room.conns.delete(c);
      if (pid) room.online.set(pid, Math.max(0, (room.online.get(pid) || 1) - 1));
      room.broadcast();
    });
    return;
  }

  if (req.method === 'GET' && u.pathname === '/state') {   // запасний режим: опитування замість SSE
    const room = getRoom(q('room'));
    if (!room) return json(res, { noRoom: true });
    room.lastActive = Date.now();
    const pid = room.tokenId(q('t'));
    if (pid) { const was = room.isOnline(pid); room.polled.set(pid, Date.now()); if (!was) setTimeout(room.broadcast, 0); }
    return json(res, { ...room.view(q('t'), q('key') === room.hostKey), snap: room.snap() });
  }

  if (req.method === 'GET' && u.pathname === '/exists') {
    const room = getRoom(q('room'));
    const player = !!room && !!room.tokenId(q('t'));
    // mode — лише режим кімнати, щоб вхід за посиланням мав правильний вигляд; більше нічого без токена
    return json(res, { ok: !!room, host: !!room && room.hostKey === q('key'), player, ...(room ? { mode: room.settings.mode === 'roleplay' ? 'roleplay' : 'classic' } : {}), ...(player ? room.brief(room.tokenId(q('t'))) : {}) });
  }

  if (req.method === 'POST' && u.pathname === '/api') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => {
      let b; try { b = JSON.parse(body || '{}'); } catch (e) { return json(res, { error: 'Помилка запиту' }); }
      if (b.action === 'restore') {
        if (getRoom(b.room)) return json(res, { ok: true });
        const d = unseal(b.snap);
        if (!d || d.code !== String(b.room || '').toUpperCase() || Date.now() - d.t > 3 * 3600e3) return json(res, { error: 'Не вдалося відновити кімнату', noRoom: true });
        const r = createRoom(d.code);
        try { r.restore(d); } catch (e) { console.error(e); rooms.delete(d.code); return json(res, { error: 'Не вдалося відновити кімнату', noRoom: true }); }
        console.log('Кімнату відновлено:', d.code);
        return json(res, { ok: true });
      }
      if (b.action === 'create') {
        if (rooms.size >= MAX_ROOMS) return json(res, { error: 'Сервер переповнений, спробуйте пізніше' });
        const r = createRoom();
        const out = { room: r.code, key: r.hostKey };
        const name = String(b.name || '').trim();
        const mem = b.seen || b.used;   // used — старий клієнт
        if (name) Object.assign(out, r.handle({ action: 'join', name, asHost: true, seen: mem }));   // ведучий-гравець
        else { r.screenHost = true; r.setSeen('screen', mem); }                                    // ведучий-екран
        return json(res, out);
      }
      const room = getRoom(b.room);
      if (!room) return json(res, { error: 'Кімнату не знайдено. Перевір код.', noRoom: true });
      room.lastActive = Date.now();
      let out;
      try { out = room.handle(b); } catch (e) { console.error(e); out = { error: 'Помилка гри' }; }
      json(res, out || {});
      room.broadcast();
    });
    return;
  }

  const file = ROUTES[u.pathname] || u.pathname.replace(/^\/+/, '');
  const full = path.join(PUB, path.normalize(file));
  if (!full.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Не знайдено'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  ШПИГУН запущено!\n');
  console.log(`  Відкрий: http://localhost:${PORT}`);
  console.log('  Щоб зупинити — Ctrl+C\n');
  if (!process.env.NO_OPEN && !process.env.RENDER && !process.env.PORT) {
    const url = `http://localhost:${PORT}`;
    const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
    exec(cmd, () => {});
  }
});
server.on('error', e => {
  if (e.code === 'EADDRINUSE') console.log(`\n  Порт ${PORT} зайнятий. Можливо, гра вже запущена в іншому вікні.\n`);
  else console.log(e);
  process.exit(1);
});
