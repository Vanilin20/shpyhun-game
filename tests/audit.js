// Регресії аудиту AUD-20261213 (сервер). Працює в пам'яті з server.js: без портів, файлів і даних сценаріїв.
// Запуск: node tests/audit.js   (SERVER_FILE=<шлях> — перевірити інший server.js, напр. попередню версію)
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const { createRequire } = require('module');
const root = path.join(__dirname, '..');
const file = process.env.SERVER_FILE ? path.resolve(process.env.SERVER_FILE) : path.join(root, 'server.js');
const local = createRequire(path.join(root, 'server.js'));
const source = fs.readFileSync(file, 'utf8');
const split = source.indexOf('const server = http.createServer');
if (split < 0) throw Error('Змінилась структура server.js');
let now = 1800000000000;
let timers = [];   // відкладені виклики сервера; fire() запускає найсвіжіший (таймер етапу)
class Clock extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
const ctx = vm.createContext({
  __dirname: root, Buffer, Date: Clock, process: { env: {} }, console: { log() {}, error() {} },
  require: n => (n === 'os' ? { networkInterfaces: () => ({}) } : local(n)),
  setInterval() {}, setTimeout: fn => { timers.push(fn); return timers.length; }, clearTimeout() {},
});
vm.runInContext(source.slice(0, split), ctx);
const fire = () => { const fn = timers.pop(); timers = []; if (fn) fn(); };

let fails = 0;
function check(name, test) {
  let ok = false, err = '';
  try { ok = !!test(); } catch (e) { err = ' (' + e.message + ')'; }
  console.log((ok ? 'ok: ' : 'FAIL: ') + name + err);
  if (!ok) fails++;
}

function game(n, settings = {}, { start = true, mode } = {}) {
  const r = ctx.createRoom();
  const ids = [], tokens = new Map();
  const host = (action, data = {}) => r.handle({ action, key: r.hostKey, ...data });
  const act = (id, action, data = {}) => r.handle({ action, token: tokens.get(id), ...data });
  for (let i = 0; i < n; i++) {
    const p = r.handle({ action: 'join', name: 'Тест ' + i, asHost: i === 0 });
    ids.push(p.id); tokens.set(p.id, p.token); r.online.set(p.id, 1);
  }
  host('settings', { settings: { rounds: 0, ...settings, ...(mode ? { mode } : {}) } });
  const state = id => JSON.parse(JSON.stringify(r.view(tokens.get(id), false)));
  const g = { r, host, act, ids, tokens, state };
  g.cur = () => { const s = state(); return s.order[s.idx]; };
  g.seek = (phase, f = () => {}) => {
    for (let i = 0; i < 150 && state().phase !== phase; i++) { now += 6000; f(state()); if (state().phase !== phase) host('next'); }
    if (state().phase !== phase) throw Error('не дійшли до ' + phase + ', а ' + state().phase);
  };
  g.voteOut = target => {
    g.seek('vote');
    for (const id of ids) if (state(id).me.alive) act(id, 'vote', { target: id === target ? ids.find(x => x !== id && state(x).me.alive) : target });
    g.seek('guess');
  };
  if (start) {
    if (host('start').error) throw Error('start');
    g.spies = ids.filter(id => state(id).me.isSpy);
    g.town = ids.filter(id => !state(id).me.isSpy);
  }
  return g;
}

// ---------- A01 / A17: черга при виході ----------
check('A01: вихід попереднього не змінює хід і предмет поточного; таймер не падає з порожнім списком', () => {
  const g = game(12, { rounds: 1, drawing: false, scene: false, emoji: false, press: false });
  g.seek('items');
  const prev = g.state().order.find(id => g.town.includes(id));
  for (let k = 0; k < 12; k++) { const p = g.cur(); g.act(p, 'pick', { index: k }); g.act(p, 'explained'); if (p === prev) break; }
  const speaker = g.cur();
  g.act(speaker, 'pick', { index: g.state().items.findIndex(x => !x.by) });
  g.act(prev, 'leave');
  if (g.cur() !== speaker || g.state().stage !== 'explain') return false;
  for (let i = 0; i < 40 && g.state().phase === 'items'; i++) fire();   // решту ходів добігає таймер
  const per = {}; for (const it of g.state().items || []) if (it.by) per[it.by] = (per[it.by] || 0) + 1;
  return g.state().phase !== 'items' && Object.values(per).every(c => c <= 1);
});
check('A01: вихід поточного й наступного в «Предметах» — по одному предмету, гра йде', () => {
  const g = game(6, { rounds: 1, drawing: false, scene: false, emoji: false, press: false });
  g.seek('items');
  const s = g.state(), cur = s.order[s.idx], nxt = s.order[s.idx + 1];
  g.act(cur, 'pick', { index: 0 });
  const leaving = [cur, nxt].filter(id => g.town.includes(id));
  for (const id of leaving) g.act(id, 'leave');
  const after = g.state();
  const per = {}; for (const it of after.items) if (it.by) per[it.by] = (per[it.by] || 0) + 1;
  // поточний вийшов — хід переходить до наступного (вибір); лишився — продовжує пояснення
  const stage = leaving.includes(cur) ? 'pick' : 'explain';
  return after.phase === 'items' && after.stage === stage && !leaving.includes(after.order[after.idx]) && Object.values(per).every(c => c <= 1);
});
check('A17: вихід попереднього зберігає питання й час чинної пари', () => {
  const g = game(6, { remote: true });
  g.seek('questions');
  const prev = g.state().order.find(id => g.town.includes(id));
  for (let i = 0; i < 6 && g.cur() !== prev; i++) g.act(g.cur(), 'asked');
  g.act(prev, 'asked');
  const asker = g.cur();
  g.act(asker, 'askText', { text: 'Питання' });
  const before = g.state();
  now += 5000;
  g.act(prev, 'leave');
  const s = g.state();
  return s.qa.q === 'Питання' && s.order[s.idx] === asker && s.target === before.target && s.endsAt === before.endsAt;
});
check('A17: вихід адресата перезапускає хід питаючого з новим адресатом', () => {
  const g = game(6, { remote: true });
  g.seek('questions');
  for (let i = 0; i < 6 && !g.town.includes(g.state().target); i++) g.act(g.cur(), 'asked');
  const s0 = g.state(), asker = s0.order[s0.idx];
  g.act(s0.target, 'leave');
  const s = g.state();
  return s.order[s.idx] === asker && s.target && s.target !== s0.target && s.order.length === 5;
});

// ---------- A02 / A03: таємниця команди ----------
check('A02: на шансі шпигуна й оцінці здогадки спільний стан без персональних відміток', () => {
  const g = game(7);
  g.voteOut(g.town[0]);
  g.act(g.spies[0], 'skip');
  const guessOk = g.state().phase === 'guess' && !g.state().done.length && g.state(g.spies[0]).me.skipped === true && !g.state(g.spies[1]).me.skipped;
  g.act(g.spies[1], 'guess', { text: 'Тест' });
  if (g.state().phase !== 'verdict') return false;
  g.act(g.town[1], 'verdict', { yes: false });
  return guessOk && !g.state().done.length && g.state(g.town[1]).me.verdict === false && g.state(g.town[2]).me.verdict === null;
});
check('A03: порядок загального розподілу ролей — публічний, не залежить від команди', () => {
  for (let t = 0; t < 30; t++) {
    const g = game(5, {}, { mode: 'roleplay' });
    const s = g.state();
    if (!s.rp) return false;
    if (Object.keys(s.rp.roleOf).join() !== s.players.map(p => p.id).join()) return false;
  }
  return true;
});

// ---------- A04 / A06 / A07 / A11: межа ходів ----------
check('A04: «Далі» з підетапом клієнта працює на голосуванні після допиту', () => {
  const g = game(4);
  g.seek('questions');
  for (let i = 0; i < 4; i++) g.act(g.cur(), 'asked');
  const s = g.state();
  if (s.phase !== 'vote' || (s.stage || '') !== '') return false;
  now += 1500;
  g.host('next', { ph: s.phase, stg: s.stage || '' });
  const r = g.state();
  now += 1500;
  g.host('next', { ph: r.phase, stg: r.stage || '' });
  return r.phase === 'voteResult' && g.state().phase === 'guess';
});
check('A06: повтор рішення не переноситься на наступну здогадку', () => {
  const g = game(7);
  g.voteOut(g.spies[0]);
  g.spies.forEach((id, i) => g.act(id, 'guess', { text: 'Тест ' + i }));
  const s = g.state();
  const answer = { yes: false, turnId: s.turnId, guessBy: s.guessBy };
  for (const id of g.town) g.act(id, 'verdict', answer);
  const next = g.state();
  if (next.phase !== 'verdict' || next.guessBy === s.guessBy) return false;
  g.act(g.town.at(-1), 'verdict', answer);
  return g.state(g.town.at(-1)).me.verdict === null;
});
check('A07: «Далі» для вже завершеного ходу не пропускає наступне ім\'я', () => {
  const g = game(4);
  g.seek('names');
  const s = g.state();
  now += 1600;
  g.act(g.cur(), 'name', { text: 'Тест', turnId: s.turnId });
  g.host('next', { ph: s.phase, stg: s.stage || '', idx: s.idx, turnId: s.turnId });
  const v = g.state();
  return v.idx === 1 && !(v.named || {})[v.order[1]];
});
check('A07: «Далі» для завершеного питання не перескакує пару', () => {
  const g = game(5);
  g.seek('questions');
  const s = g.state();
  now += 1600;
  g.act(g.cur(), 'asked');
  g.host('next', { ph: s.phase, stg: s.stage, idx: s.idx, turnId: s.turnId });
  return g.state().idx === 1;
});
check('A11: повтор старту не перероздає ролі', () => {
  const g = game(4);
  const s = g.state(g.ids[0]);
  g.host('start');
  const v = g.state(g.ids[0]);
  return v.game === s.game && v.phase === s.phase && v.me.isSpy === s.me.isSpy && v.endsAt === s.endsAt;
});

// ---------- A08 / A09 / A10 / A24 / A26 / A30: склад кімнати ----------
check('A08: порожня кімната телефона знову отримує ведучого; кімната екрана — ні', () => {
  const g = game(3, {}, { start: false });
  for (const id of g.ids) g.act(id, 'leave');
  const p = g.r.handle({ action: 'join', name: 'Новий' });
  const phoneOk = g.r.view(p.token).hostId === p.id;
  const s = game(3, {}, { start: false });
  s.act(s.ids[0], 'toScreen');
  const q = s.r.handle({ action: 'join', name: 'Гість' });
  const v = s.r.view(q.token);
  return phoneOk && v.hostId === null && v.screenHost === true && !v.amHost;
});
check('A09: невдалий старт зберігає склад, очки й фінал', () => {
  const g = game(4);
  g.voteOut(g.spies[0]);
  g.act(g.spies[0], 'skip');
  if (g.state().phase !== 'end') throw Error('не фінал');
  const before = g.state();
  for (const id of g.ids.slice(2)) g.r.online.set(id, 0);
  const res = g.host('start');
  const after = g.state();
  return !!res.error && after.phase === 'end' && after.players.length === 4 && JSON.stringify(after.players.map(p => p.score)) === JSON.stringify(before.players.map(p => p.score));
});
check('A10: явний вихід важливіший за недавнє опитування; рішення вийшлого не очікується', () => {
  const g = game(5);
  const id = g.town[1];
  g.r.polled.set(id, now);
  g.act(id, 'leave');
  return !g.r.isOnline(id) && !g.state().players.find(p => p.id === id).online;
});
check('A24: прогноз шпигунів у лобі — для тих, хто ввійде в гру', () => {
  const g = game(7, {}, { start: false });
  g.r.online.set(g.ids.at(-1), 0);
  const expected = g.state().spies;
  g.host('start');
  return expected === 1 && g.state().spies === 1;
});
check('A26: клієнт отримує ознаку виходу', () => {
  const g = game(5);
  g.act(g.town[0], 'leave');
  const p = g.state().players.find(x => x.id === g.town[0]);
  return p.left === true && g.state().players.filter(x => !x.left).length === 4;
});
check('A30: /exists знає, чи гравець зараз ведучий', () => {
  const g = game(3, {}, { start: false });
  const t0 = g.tokens.get(g.ids[0]), t1 = g.tokens.get(g.ids[1]);
  return g.r.brief(g.r.tokenId(t0)).isHost === true && g.r.brief(g.r.tokenId(t1)).isHost === false;
});

// ---------- A16, A18, A19, A20, A21 ----------
check('A16: відповідь на паузі лишає паузу з 8 с до продовження', () => {
  const g = game(4, { remote: true });
  g.seek('questions');
  g.act(g.cur(), 'askText', { text: 'Питання' });
  g.host('pause');
  g.act(g.state().target, 'answerText', { text: 'Відповідь' });
  const s = g.state();
  return s.paused && s.pausedLeft === 8 && s.qa.a === 'Відповідь';
});
check('A16: текстове пояснення предмета на паузі не знімає паузи', () => {
  const g = game(4, { remote: true, rounds: 1, drawing: false, scene: false, emoji: false, press: false });
  g.seek('items');
  const p = g.cur();
  g.act(p, 'pick', { index: 0 });
  g.host('pause');
  g.act(p, 'explainText', { text: 'Пояснення' });
  return g.state().paused && g.state().pausedLeft === 8;
});
check('A18: після переголосування збережено голоси першого туру', () => {
  const g = game(9);
  g.seek('vote');
  const [a, b, c] = g.ids;
  const plan = [b, c, b, a, a, a, a, a, c];
  g.ids.forEach((id, i) => g.act(id, 'vote', { target: plan[i] }));
  if (!g.state().revote) throw Error('нема переголосування');
  for (const id of g.ids.slice(1)) g.act(id, 'vote', { target: id === b ? c : b });
  const res = g.state().res;
  return res.counts[a] === 5 && res.first && res.first.counts[a] === 5 && res.revote && res.revote.counts[b] === 7;
});
const revoteLeave = mode => {
  const g = game(5, {}, mode ? { mode } : {});
  g.seek('vote');
  const [x, y, z, w] = g.town, spy = g.spies[0];
  const plan = { [x]: y, [y]: x, [z]: x, [w]: y, [spy]: z };
  for (const [id, t] of Object.entries(plan)) g.act(id, 'vote', { target: t });
  if (!g.state().revote) throw Error('нема переголосування');
  g.act(z, 'vote', { target: x });
  g.act(y, 'leave');
  const s = g.state();
  return s.phase === 'voteResult' && s.res.outs.length === 1 && s.res.outs[0] === x && (s.res.auto || []).join() === x
    && !s.notice.includes('між') && !g.state(x).me.alive && g.state(z).me.alive;
};
check('A19: кандидат переголосування між двома вийшов — другого вигнано без голосування (класика)', () => revoteLeave());
check('A19: те саме в рольовому режимі', () => revoteLeave('roleplay'));
check('A19: переголосування між трьома — один вийшов, голосування триває', () => {
  const g = game(7);
  g.seek('vote');
  const t = g.town, sp = g.spies;
  // 2:2:2 між t0, t1, t2 (сьомий голос — за t3)
  const plan = { [t[0]]: t[1], [t[1]]: t[2], [t[2]]: t[0], [t[3]]: t[0], [t[4]]: t[1], [sp[0]]: t[2], [sp[1]]: t[3] };
  for (const [id, v] of Object.entries(plan)) g.act(id, 'vote', { target: v });
  if (!g.state().revote || g.state().cands.length !== 3) throw Error('нема переголосування між трьома');
  g.act(t[2], 'leave');
  const s = g.state();
  return s.phase === 'vote' && s.revote && s.cands.length === 2 && !s.res;
});
const pressGame = n => {
  const g = game(n, { rounds: 1, drawing: false, items: false, scene: false, emoji: false, press: true });
  g.seek('vote', () => {});   // спершу просто доходимо до рубрики
  return g;
};
const toPress = g => {
  const KINDS = ['review', 'horoscope', 'ads', 'headline'];
  for (let i = 0; i < 100 && !KINDS.includes(g.state().phase); i++) { now += 6000; g.host('next'); }
  if (!KINDS.includes(g.state().phase)) throw Error('нема газети');
};
const write = (g, id) => (g.state().phase === 'review' ? g.act(id, 'review', { text: 'Текст', stars: 4 }) : g.act(id, 'text', { text: 'Текст' }));
check('A20: один запис — автора на голосуванні не чекаємо', () => {
  const g = game(4, { rounds: 1, drawing: false, items: false, scene: false, emoji: false, press: true });
  toPress(g);
  const author = g.town[0];
  write(g, author);
  now += 6000; g.host('next');
  if (g.state().stage !== 'vote' || g.state().favNeed !== 3) return false;
  for (const id of g.ids) if (id !== author) g.act(id, 'fav', { target: author });
  return g.state().stage === 'won';
});
check('A20: нуль записів — вибору не вимагаємо', () => {
  const g = game(4, { rounds: 1, drawing: false, items: false, scene: false, emoji: false, press: true });
  toPress(g);
  now += 6000; g.host('next');
  return g.state().stage === 'won' && !(g.state().favWin || []).length;
});
check('A21: автор вийшов на голосуванні — його запис і голоси за нього не рахуються', () => {
  const g = game(6, { rounds: 1, drawing: false, items: false, scene: false, emoji: false, press: true });
  toPress(g);
  const [a, b, c, d, e] = g.town, spy = g.spies[0];
  for (const id of [a, b, c]) write(g, id);
  now += 6000; g.host('next');
  const plan = { [b]: a, [c]: a, [d]: b, [e]: c, [spy]: b };
  for (const [id, t] of Object.entries(plan)) g.act(id, 'fav', { target: t });
  g.act(a, 'leave');
  const s = g.state();
  const ent = s.reviews || s.texts || {};
  if (ent[a] || s.done.includes(b) || s.done.includes(c)) return false;
  now += 6000; g.host('next');
  const w = g.state();
  return w.stage === 'won' && !w.favWin.includes(a) && w.favWin.includes(b);
});

check('A21: переможець «Газети» вийшов після підсумку — favGone, а не порожня шпальта', () => {
  const g = game(6, { rounds: 1, drawing: false, items: false, scene: false, emoji: false, press: true });
  toPress(g);
  const [a, b, c, d, e] = g.town, spy = g.spies[0];
  for (const id of [a, b]) write(g, id);
  now += 6000; g.host('next');
  for (const id of [b, c, d, e, spy]) g.act(id, 'fav', { target: a });
  g.act(a, 'fav', { target: b });
  if (g.state().stage !== 'won' || g.state().favWin.join() !== a) throw Error('нема переможця');
  g.act(a, 'leave');
  const w = g.state();
  return w.stage === 'won' && !w.favWin.length && w.favGone.join() === a;
});
check('A21: голоси розійшлися — favGone порожній', () => {
  const g = game(4, { rounds: 1, drawing: false, items: false, scene: false, emoji: false, press: true });
  toPress(g);
  now += 6000; g.host('next');
  const w = g.state();
  return w.stage === 'won' && !w.favWin.length && Array.isArray(w.favGone) && !w.favGone.length;
});
check('«Жодної» рубрики: увімкнення рубрик ігнорується, стан зберігається', () => {
  const g = game(4, { rounds: 2, drawing: false }, { start: false });
  g.host('settings', { settings: { rounds: 0 } });
  g.host('settings', { settings: { drawing: true, items: false } });
  const st = g.r.settings;
  if (st.drawing !== false || st.items !== true) return false;
  g.host('settings', { settings: { rounds: 1, drawing: true } });   // інша кількість і рубрика в одному запиті
  return g.r.settings.rounds === 1 && g.r.settings.drawing === true;
});

// ---------- Рішення автора ----------
check('Рішення 2: «Жодної» — перед третім голосуванням ні рубрики, ні другого «Одного слова»', () => {
  const g = game(7, { rounds: 0 });
  g.voteOut(g.town[0]); g.act(g.spies[0], 'skip'); g.act(g.spies[1], 'skip');
  g.voteOut(g.town[1]); g.act(g.spies[0], 'skip'); g.act(g.spies[1], 'skip');
  const s = g.state();
  return s.phase === 'vote' && s.voteNo === 3;
});
check('Рішення 3: пізня рубрика перед третім голосуванням іде в історію', () => {
  const g = game(7, { rounds: 1 });
  g.voteOut(g.town[0]); g.act(g.spies[0], 'skip'); g.act(g.spies[1], 'skip');
  g.voteOut(g.town[1]); g.act(g.spies[0], 'skip'); g.act(g.spies[1], 'skip');
  const s = g.state();
  const late = s.slots && s.lateIdx != null ? s.slots[s.lateIdx] : null;
  return !!late && g.r.lastRounds.includes(late) && g.r.lastRounds.includes(s.slots[0]);
});
check('Рішення 4: вийшов мирний — його голос за здогадку скасовано; обрив зв\'язку — лишається', () => {
  const run = leave => {
    const g = game(7);
    g.voteOut(g.spies[0]);
    g.act(g.spies[0], 'guess', { text: 'Тест' }); g.act(g.spies[1], 'skip');
    if (g.state().phase !== 'verdict') throw Error('нема оцінки');
    const [a, b, ...rest] = g.town;
    for (const id of rest) g.r.online.set(id, 0);   // решта поза мережею — їх не чекаємо
    g.act(a, 'verdict', { yes: true });
    if (leave) g.act(a, 'leave'); else g.r.online.set(a, 0);
    g.act(b, 'verdict', { yes: false });
    return g.state();
  };
  const left = run(true), lost = run(false);
  return !(left.phase === 'end' && left.end.winner === 'spy') && lost.phase === 'end' && lost.end.winner === 'spy';
});
check('Рішення 5: здані малюнки повертаються після перезапуску сервера без дій гравця', () => {
  const g = game(4, { rounds: 1, drawing: true, items: false, scene: false, emoji: false, press: false });
  g.seek('drawing');
  const img = 'data:image/jpeg;base64,AAAA';
  const keeps = g.ids.slice(0, 2).map(id => g.act(id, 'draw', { img }).keep);
  if (!keeps.every(Boolean)) return false;
  const d = ctx.unseal(g.r.snap());
  const r2 = ctx.createRoom(d.code); r2.restore(d);
  const v0 = r2.view(g.tokens.get(g.ids[0]));
  if (!v0.needImg || v0.done.length) return false;
  g.ids.slice(0, 2).forEach((id, i) => r2.handle({ action: 'restoreImg', token: g.tokens.get(id), keep: keeps[i] }));
  r2.handle({ action: 'restoreImg', token: g.tokens.get(g.ids[2]), keep: keeps[0] });   // чужа копія не приймається
  const v = r2.view(g.tokens.get(g.ids[0]));
  return v.done.length === 2 && !v.done.includes(g.ids[2]);
});
check('Рішення 5: у галереї після перезапуску малюнки теж повертаються', () => {
  const g = game(3, { rounds: 1, drawing: true, items: false, scene: false, emoji: false, press: false });
  g.seek('drawing');
  const keeps = g.ids.map(id => g.act(id, 'draw', { img: 'data:image/jpeg;base64,AAAA' }).keep);
  if (g.state().phase !== 'drawReveal') return false;
  const d = ctx.unseal(g.r.snap());
  const r2 = ctx.createRoom(d.code); r2.restore(d);
  g.ids.forEach((id, i) => r2.handle({ action: 'restoreImg', token: g.tokens.get(id), keep: keeps[i] }));
  return Object.keys(r2.view(g.tokens.get(g.ids[0])).drawings || {}).length === 3;
});
check('Рішення 6: фінал і архів містять усі здогадки, пропущений шанс їх не стирає', () => {
  const g = game(7);
  g.voteOut(g.spies[0]);
  g.act(g.spies[0], 'guess', { text: 'Перша' }); g.act(g.spies[1], 'skip');
  for (const id of g.town) g.act(id, 'verdict', { yes: false });
  g.seek('vote', s => { if (s.phase === 'words') for (const id of g.ids) g.act(id, 'word', { text: 'с' }); });
  for (const id of g.ids) if (g.state(id).me.alive) g.act(id, 'vote', { target: id === g.spies[1] ? g.town[0] : g.spies[1] });
  g.seek('guess');
  g.act(g.spies[1], 'skip');
  const s = g.state();
  return s.phase === 'end' && s.end.guesses.length === 1 && s.end.guesses[0].text === 'Перша' && s.end.guesses[0].by === g.spies[0] && s.history[0].guess === 'Перша';
});

// ---------- A23, A25 ----------
check('A23: клієнт отримує реальні межі полів', () => {
  const m = game(3, {}, { start: false }).state().maxLen || {};
  return m.headline === 100 && m.ads === 120 && m.rpText === 4000;
});
check('A25: фактичний час етапів рольового режиму видно в лобі', () => {
  const g = game(4, {}, { start: false });
  g.host('settings', { settings: { times: { nameTurn: 15, vote: 20, guess: 10 } } });
  const t = g.state().rpTimes || {};
  return t.nameTurn === 15 && t.vote === 20 && t.guess === 10 && t.rpTalk > 0;
});

console.log(fails ? `Провалено: ${fails}` : 'Усе гаразд');
process.exit(fails ? 1 : 0);
