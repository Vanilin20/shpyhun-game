// Налаштування ведучого (кількість рубрик, шпигунів, час на етапи) + бонус «детектив»
const http = require('http');
const BASE = 'http://127.0.0.1:3999'; const V = {}, TOK = {}; let ROOM = '';
const post = b => new Promise(ok => { const d = JSON.stringify({ room: ROOM, ...b }); const r = http.request(BASE + '/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } }, res => { let s = ''; res.on('data', c => s += c); res.on('end', () => ok(JSON.parse(s))); }); r.end(d); });
const as = (id, b) => post({ token: TOK[id], ...b });
const sse = (q, cb) => http.get(BASE + '/events?' + q, res => { let buf = ''; res.on('data', c => { buf += c; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i + 2); const m = ev.match(/^data: (.*)$/m); if (m) { const o = JSON.parse(m[1]); if (o.phase || o.noRoom) cb(o); } } }); });
const wait = ms => new Promise(r => setTimeout(r, ms));
const assert = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const c = await post({ action: 'create', name: 'Іван', used: [] }); ROOM = c.room; TOK[c.id] = c.token; sse(`room=${ROOM}&t=${c.token}`, v => V[c.id] = v);
  const ids = [c.id];
  for (const n of ['Оля', 'Петро', 'Марта', 'Тарас']) { const r = await post({ action: 'join', name: n }); ids.push(r.id); TOK[r.id] = r.token; sse(`room=${ROOM}&t=${r.token}`, v => V[r.id] = v); }
  await wait(300); const host = ids[0], H = () => V[host];

  // час на етап
  await as(host, { action: 'settings', settings: { times: { question: 30, vote: 9999, bogus: 50 } } }); await wait(80);
  assert(H().settings.times.question === 30 && !H().settings.times.bogus, 'час на питання — 30 с, невідомі ключі відкидаються');
  assert(H().times.vote !== 9999, 'час понад 600 с не приймається: ' + H().times.vote);
  await as(host, { action: 'settings', settings: { pace: 1.5 } }); await wait(80);
  assert(!Object.keys(H().settings.times).length, 'темп скидає ручний час');
  // шпигуни: 5 гравців — максимум 2
  await as(host, { action: 'settings', settings: { spies: 3 } }); await wait(80);
  assert(H().spies === 2, 'шпигунів не більше, ніж дозволяє склад: ' + H().spies);
  await as(host, { action: 'settings', settings: { spies: 1 } }); await wait(80);
  assert(H().spies === 1, 'один шпигун за вибором');
  await as(host, { action: 'settings', settings: { pace: 1 } });

  // лише емодзі, одна рубрика — перед голосуванням
  await as(host, { action: 'settings', settings: { drawing: false, items: false, scene: false, emoji: true, press: false, rounds: 1 } });
  await as(host, { action: 'start' }); await wait(80);
  for (const id of ids) await as(id, { action: 'ready' }); await wait(50);
  for (let i = 0; i < 40 && H().phase !== 'emoji'; i++) {
    if (H().phase === 'names') await as(H().order[H().idx], { action: 'name', text: 'N' }); else await as(host, { action: 'next' });
    await wait(30);
  }
  assert(H().phase === 'emoji', 'одна рубрика — після допиту');
  for (const id of ids) await as(id, { action: 'emoji', text: '🏥 💉 🩺' });
  await wait(80);
  await as(host, { action: 'next' }); await wait(60);
  assert(H().phase === 'vote', 'після рубрики — голосування');

  // мирні голосують за шпигуна → «детектив» кожному мирному
  const spy = ids.find(id => V[id].me.isSpy), town = ids.filter(id => id !== spy);
  for (const id of town) await as(id, { action: 'vote', target: spy });
  await as(spy, { action: 'vote', target: town[0] }); await wait(80);
  for (let i = 0; i < 10 && H().phase !== 'end'; i++) {
    if (H().phase === 'guess') await as(spy, { action: 'skip' }); else await as(host, { action: 'next' });
    await wait(60);
  }
  const e = H().end || {}; if (H().phase !== 'end') console.log('phase', H().phase, H().notice);
  assert(H().phase === 'end' && e.winner === 'town', 'мирні перемогли');
  assert(town.every(id => e.gain[id] === 2) && (e.bonus || []).filter(b => b.why === 'sleuth').length === 4, 'мирні: +1 за перемогу і +1 «детектив»');

  // без рубрик і три рубрики
  await as(host, { action: 'lobby' }); await wait(50);
  await as(host, { action: 'settings', settings: { drawing: true, items: true, scene: true, emoji: true, press: true, rounds: 3 } });
  const toQ = async () => { await as(host, { action: 'start' }); await wait(80); for (const id of ids) await as(id, { action: 'ready' }); await wait(50);
    for (let i = 0; i < 20 && H().phase !== 'namesReveal'; i++) { await as(H().order[H().idx], { action: 'name', text: 'N' }); await wait(30); }
    await as(host, { action: 'next' }); await wait(60); };
  await toQ();
  assert((H().slots || []).length === 3 && new Set(H().slots).size === 3, 'три різні рубрики: ' + H().slots);
  await as(host, { action: 'lobby' }); await wait(50);
  await as(host, { action: 'settings', settings: { rounds: 0 } });
  await toQ();
  assert((H().slots || []).length === 0, 'без рубрик');
  process.exit();
})();
