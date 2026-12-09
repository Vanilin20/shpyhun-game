// Рольовий режим на 9 гравців: троє вбивць, як шпигунів у класиці.
// Вбивці знають спільників; перше голосування арештовує двох; кожен вбивця може назвати місце
// (помилився — вибуває); перед другим і третім голосуванням — свої додаткові раунди.
const http = require('http');
const BASE = 'http://127.0.0.1:' + (process.env.PORT || 3999);
const views = {}; const TOK = {}; let hostV = null; let KEY = '', ROOM = '';
const post = b => new Promise((ok, no) => {
  const d = JSON.stringify({ key: KEY, room: ROOM, token: TOK[b.id], ...b });
  const r = http.request(BASE + '/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } }, res => {
    let s = ''; res.on('data', c => s += c); res.on('end', () => ok(JSON.parse(s)));
  }); r.on('error', no); r.end(d);
});
function sse(q, cb) {
  http.get(BASE + '/events?' + q, res => {
    let buf = '';
    res.on('data', c => { buf += c; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i + 2); const m = ev.match(/^data: (.*)$/m); if (m) { const o = JSON.parse(m[1]); if (o.phase || o.noRoom) cb(o); } } });
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const next = async (ph, stg) => { await wait(950); return post({ action: 'next', ph, stg }); };
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok:', m); };

(async () => {
  { const r = await post({ action: 'create', seen: [] }); ROOM = r.room; KEY = r.key; }
  sse('room=' + ROOM + '&key=' + KEY, v => hostV = v);
  const ids = [];
  for (let i = 0; i < 9; i++) { const r = await post({ action: 'join', name: 'Гравець' + i }); ids.push(r.id); TOK[r.id] = r.token; sse('room=' + ROOM + '&t=' + r.token, v => views[r.id] = v); }
  await post({ action: 'settings', settings: { mode: 'roleplay' } });
  await wait(300);
  assert(hostV.spies === 3, 'у лобі: на 9 гравців троє вбивць');
  assert(!(await post({ action: 'start' })).error, 'старт на 9 гравців');
  await wait(300);
  const K = ids.filter(id => views[id].me.isSpy), T = ids.filter(id => !K.includes(id));
  assert(K.length === 3 && hostV.spies === 3, 'троє вбивць');
  assert(K.every(id => views[id].me.location === null) && T.every(id => views[id].me.location), 'вбивці не бачать локацію');
  assert(K.every(id => !views[id].me.rp.text.includes('▓▓▓▓')), 'у легендах нема плям');
  const killerRoles = K.map(id => hostV.rp.roleOf[id]);
  assert(K.every(id => { const p = views[id].me.rp.partners; return p.length === 2 && p.every(x => K.includes(x.id) && x.id !== id && x.role === hostV.rp.roleOf[x.id]); }), 'кожен вбивця знає ролі двох спільників');
  assert(T.every(id => !views[id].me.rp.partners), 'мирні спільників не бачать');

  await next('rpIntro'); await wait(200);
  for (const id of ids) await post({ action: 'ready', id });
  await wait(200);
  for (let i = 0; i < 9; i++) { const cur = hostV.order[hostV.idx]; await post({ action: 'name', id: cur, text: 'Персонаж ' + i }); await wait(60); }
  await wait(150);
  assert(K.every(id => views[id].me.rp.partners.every(x => x.name.startsWith('Персонаж'))), 'після імен вбивці бачать і імена спільників');
  await next('namesReveal'); await wait(200);
  let guard = 0;
  while (hostV.phase === 'rpScene' && guard++ < 40) {
    if (hostV.stage === 'talk') { await post({ action: 'rpDone', id: hostV.order[hostV.idx], idx: hostV.idx }); await wait(100); }
    else { const sc = hostV.rp.scene; await wait(5200); await post({ action: 'rpAsked', id: sc.after.by || ids[0], scene: sc.i }); await wait(150); }
  }
  assert(hostV.phase === 'rpDiscuss', 'сцени пройдено');
  await next('rpDiscuss'); await wait(200);

  // 1-ше голосування: арештовують двох — вбивцю і мирного
  const [K1, K2, K3] = K, [T1, T2, T3] = T;
  assert(hostV.phase === 'vote' && hostV.need === 2, 'перше голосування арештовує двох');
  for (const [i, id] of ids.entries()) await post({ action: 'vote', id, target: id === K1 ? T1 : id === T1 ? K1 : i % 2 ? K1 : T1 });
  await wait(250);
  assert(hostV.phase === 'voteResult' && hostV.res.outs.length === 2 && hostV.res.outs.includes(K1) && hostV.res.outs.includes(T1), 'арештовано вбивцю й мирного');
  await next('voteResult'); await wait(200);
  assert(hostV.phase === 'guess' && views[K1].me.canGuess && views[K2].me.canGuess && views[K3].me.canGuess, 'кожен вбивця, і арештований теж, може назвати місце');
  for (const id of K) await post({ action: 'skip', id });
  await wait(250);
  const extra1 = hostV.rp.extra;
  assert(hostV.phase === 'rpExtra' && extra1 && extra1.host, 'хтось на волі → додатковий раунд 1');
  assert(/— убивця!/.test(hostV.notice) && /не вбивця/.test(hostV.notice) && /на волі ще двоє/.test(hostV.notice), 'повідомлення: хто вбивця, хто ні, скільки на волі: ' + hostV.notice);
  for (let i = 0; i < 7 && hostV.phase === 'rpExtra'; i++) { await post({ action: 'rpDone', id: hostV.order[hostV.idx], idx: hostV.idx }); await wait(100); }
  await next('rpDiscuss'); await wait(200);

  // 2-ге голосування: мимо; один вбивця називає не те місце й вибуває
  assert(hostV.phase === 'vote' && hostV.voteNo === 2 && hostV.need === 1, 'друге голосування — одного');
  for (const id of ids.filter(id => views[id].me.alive)) await post({ action: 'vote', id, target: id === T2 ? T3 : T2 });
  await wait(250);
  await next('voteResult'); await wait(200);
  await post({ action: 'guess', id: K2, text: 'Не те місце' }); await post({ action: 'skip', id: K3 });
  await wait(250);
  assert(hostV.phase === 'verdict' && hostV.guessBy === K2, 'мирні оцінюють здогадку');
  for (const id of T) await post({ action: 'verdict', id, yes: false });
  await wait(300);
  assert(hostV.phase === 'rpExtra' && hostV.voteNo === 3, 'ще один на волі → додатковий раунд 2');
  assert(hostV.rp.extra.title !== extra1.title, 'другий додатковий раунд свій: ' + hostV.rp.extra.title);
  assert(/не згадав місце й вибуває/.test(hostV.notice), 'повідомлення про вбивцю, що помилився: ' + hostV.notice);
  assert(!hostV.players.find(p => p.id === K2).alive, 'хто помилився — вибув');
  for (let i = 0; i < 6 && hostV.phase === 'rpExtra'; i++) { await post({ action: 'rpDone', id: hostV.order[hostV.idx], idx: hostV.idx }); await wait(100); }
  await next('rpDiscuss'); await wait(200);

  // 3-тє голосування: останнього вбивцю арештовано
  assert(hostV.phase === 'vote' && hostV.voteNo === 3, 'третє голосування');
  for (const id of ids.filter(id => views[id].me.alive)) await post({ action: 'vote', id, target: id === K3 ? T3 : K3 });
  await wait(250);
  await next('voteResult'); await wait(200);
  await post({ action: 'skip', id: K3 }); await wait(250);
  assert(hostV.phase === 'end' && hostV.end.winner === 'town', 'усіх убивць викрито — мирні перемогли');
  assert(hostV.rp.killers.length === 3 && killerRoles.every(r => hostV.rp.killers.includes(r)) && hostV.end.spyIds.length === 3, 'у кінці — усі троє вбивць');
  process.exit();
})();
