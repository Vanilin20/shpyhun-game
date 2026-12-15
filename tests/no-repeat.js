// одна кімната, 12 партій поспіль: рубрики (усі п'ять, зокрема «Газета») не повторюються з попередньою партією,
// локації не повторюються. Будь-який повтор провалює тест.
const http = require('http'); const B = 'http://127.0.0.1:3999';
const post = b => new Promise(ok => { const d = JSON.stringify(b); const r = http.request(B + '/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } }, res => { let s = ''; res.on('data', c => s += c); res.on('end', () => ok(JSON.parse(s))); }); r.end(d); });
const get = (room, t) => new Promise(ok => http.get(`${B}/state?room=${room}&t=${t}`, r => { let s = ''; r.on('data', x => s += x); r.on('end', () => ok(JSON.parse(s))); }));
let fails = 0; const check = (ok, msg) => { console.log((ok ? 'ok: ' : 'FAIL: ') + msg); if (!ok) fails++; };
// повтори між двома партіями поспіль (з 5 рубрик по 2 на партію завжди є свіжі — повтор означає помилку)
const repeats = (prev, cur) => cur.filter(k => prev.includes(k));
check(repeats(['press', 'items'], ['items', 'emoji']).length === 1 && !repeats(['press', 'items'], ['drawing', 'emoji']).length, 'перевірка повторів помічає штучний повтор');
(async () => {
  const c = await post({ action: 'create', name: 'А', seen: [] }); const room = c.room; const P = [c];
  for (const n of ['Б', 'В']) P.push(await post({ room, action: 'join', name: n }));
  for (const p of P) http.get(`${B}/events?room=${room}&t=${p.token}`, r => r.resume());
  await new Promise(r => setTimeout(r, 100));
  await post({ room, token: c.token, action: 'settings', settings: { drawing: true, items: true, scene: true, emoji: true, press: true, rounds: 2 } });
  let prev = [], badRounds = 0, dupLoc = 0; const locs = new Set();
  for (let g = 0; g < 12; g++) {
    await post({ room, token: c.token, action: 'start' });
    for (const p of P) await post({ room, token: p.token, action: 'ready' });
    let v;
    for (let i = 0; i < 20; i++) {
      v = await get(room, c.token);
      if (v.slots) break;
      if (v.phase === 'names') { const p = P.find(x => x.id === v.order[v.idx]); await post({ room, token: p.token, action: 'name', text: 'X' }); continue; }
      await post({ room, token: c.token, action: 'next' });
    }
    const slots = (v && v.slots) || [];
    // локацію беремо зі стану мирного (у шпигуна її нема)
    let loc = null;
    for (const p of P) { const s = await get(room, p.token); if (s.me && s.me.location) { loc = s.me.location; break; } }
    if (!loc || locs.has(loc)) dupLoc++; else locs.add(loc);
    const rep = repeats(prev, slots);
    if (slots.length !== 2 || rep.length) badRounds++;
    console.log(g + 1, slots.join('+'), rep.length ? 'ПОВТОР ' + rep : '');
    prev = slots;
    await post({ room, token: c.token, action: 'lobby' });
  }
  check(!badRounds, 'рубрики не повторюються з попередньою партією (повторів: ' + badRounds + ')');
  check(!dupLoc, 'локації не повторюються (повторів: ' + dupLoc + ')');
  process.exit(fails ? 1 : 0);
})();
