// пам'ять локацій: 80 тем × 7 унікальних локацій (560); сервер не дає того, що бачив хоч хтось із присутніх;
// коли нового нема — не скидає, а бере найменш баченe; тема не вертається кілька партій поспіль
const http = require('http'); const B = 'http://127.0.0.1:3999';
const { THEMES } = require('../data');
const post = b => new Promise(ok => { const d = JSON.stringify(b); const r = http.request(B + '/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } }, res => { let s = ''; res.on('data', c => s += c); res.on('end', () => ok(JSON.parse(s))); }); r.end(d); });
const get = (room, t) => new Promise(ok => http.get(`${B}/state?room=${room}&t=${t}`, r => { let s = ''; r.on('data', x => s += x); r.on('end', () => ok(JSON.parse(s))); }));
let fails = 0; const check = (ok, msg) => { if (!ok) { fails++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

(async () => {
  // дані
  const all = Object.values(THEMES).flat();
  check(Object.keys(THEMES).length === 80, '80 тем');
  check(Object.values(THEMES).every(l => l.length === 7), 'у кожній темі 7 локацій');
  check(new Set(all).size === 560, '560 унікальних локацій');
  const themeOf = Object.fromEntries(Object.entries(THEMES).flatMap(([t, ls]) => ls.map(l => [l, t])));

  // А бачив усе, крім 12; Б бачив 2 з цих 12 (старим форматом «тема|локація»); В нічого
  const fresh = all.slice(0, 12), bSeen = fresh.slice(0, 2);
  const aSeen = all.filter(l => !fresh.includes(l));
  const c = await post({ action: 'create', name: 'А', seen: aSeen }); const room = c.room; const P = [c];
  P.push(await post({ room, action: 'join', name: 'Б', seen: bSeen.map(l => themeOf[l] + '|' + l) }));
  P.push(await post({ room, action: 'join', name: 'В', seen: [] }));
  for (const p of P) http.get(`${B}/events?room=${room}&t=${p.token}`, r => r.resume());
  await new Promise(r => setTimeout(r, 100));

  const got = [];
  for (let g = 0; g < 14; g++) {
    const s = await post({ room, token: c.token, action: 'start' });
    if (s.error) { check(false, 'старт: ' + s.error); break; }
    let loc = null;
    for (const p of P) { const v = await get(room, p.token); if (v.me && v.me.location) { loc = v.me.location; break; } }
    got.push(loc);
    await post({ room, token: c.token, action: 'lobby' });
  }
  const allowed = fresh.slice(2);
  check(got.slice(0, 10).every(l => allowed.includes(l)), 'перші 10 партій — лише нове для всіх: ' + got.slice(0, 10).join(', '));
  check(new Set(got).size === got.length, 'жодного повтору за 14 партій');
  check(got.slice(10).every(l => l && !allowed.includes(l)), 'коли нового нема — гра не зупиняється і не скидає пам\'ять: ' + got.slice(10).join(', '));
  check(got.slice(10).every(l => aSeen.slice(0, 30).includes(l)), 'далі йдуть найдавніше бачені');

  // тема не повторюється 5 партій поспіль (кімната з чистою пам'яттю)
  const c2 = await post({ action: 'create', name: 'Г', seen: [] }); const P2 = [c2];
  for (const n of ['Ґ', 'Д']) P2.push(await post({ room: c2.room, action: 'join', name: n }));
  for (const p of P2) http.get(`${B}/events?room=${c2.room}&t=${p.token}`, r => r.resume());
  await new Promise(r => setTimeout(r, 100));
  const themes = [];
  for (let g = 0; g < 20; g++) {
    await post({ room: c2.room, token: c2.token, action: 'start' });
    const v = await get(c2.room, c2.token); themes.push(v.theme || (v.me && v.me.theme));
    await post({ room: c2.room, token: c2.token, action: 'lobby' });
  }
  const close = themes.some((t, i) => t && themes.slice(Math.max(0, i - 5), i).includes(t));
  check(themes.every(Boolean), 'тема видна у стані гри');
  check(!close, 'тема не вертається раніше ніж через 5 партій');

  console.log(fails ? `Провалено: ${fails}` : 'Усе гаразд'); process.exit(fails ? 1 : 0);
})();
