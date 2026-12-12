// ведучий-гравець переходить на великий екран того ж пристрою (дія toScreen)
const http = require('http');
const BASE = 'http://127.0.0.1:3999'; const V = {}, TOK = {}; let ROOM = '', SV = null;
const post = b => new Promise(ok => { const d = JSON.stringify({ room: ROOM, ...b }); const r = http.request(BASE + '/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } }, res => { let s = ''; res.on('data', c => s += c); res.on('end', () => ok(JSON.parse(s))); }); r.end(d); });
const as = (id, b) => post({ token: TOK[id], ...b });
const sse = (q, cb) => http.get(BASE + '/events?' + q, res => { let buf = ''; res.on('data', c => { buf += c; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i + 2); const m = ev.match(/^data: (.*)$/m); if (m) { const o = JSON.parse(m[1]); if (o.phase || o.noRoom) cb(o); } } }); });
const wait = ms => new Promise(r => setTimeout(r, ms));
const assert = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const c = await post({ action: 'create', name: 'Нео', seen: [] }); ROOM = c.room; TOK[c.id] = c.token; sse(`room=${ROOM}&t=${c.token}`, v => V[c.id] = v);
  const ids = [c.id];
  for (const n of ['Оля', 'Петро', 'Марта']) { const r = await post({ action: 'join', name: n }); ids.push(r.id); TOK[r.id] = r.token; sse(`room=${ROOM}&t=${r.token}`, v => V[r.id] = v); }
  await wait(300);
  assert((await as(ids[1], { action: 'toScreen' })).error, 'звичайний гравець не може перейти на екран ведучим');
  assert(!(await as(ids[1], { action: 'toScreen' })).key, 'звичайний гравець не отримує ключа');
  const r = await as(ids[0], { action: 'toScreen' });
  assert(r.key && !r.error, 'ведучий отримує ключ екрана');
  await wait(200);
  const v = V[ids[1]];
  assert(v.players.length === 3 && !v.players.some(p => p.id === ids[0]), 'ведучого-гравця прибрано зі списку');
  assert(!v.hostId && !v.amHost && !V[ids[2]].amHost, 'ведучим не став ніхто з гравців');
  sse(`room=${ROOM}&key=${r.key}`, x => SV = x); await wait(300);
  assert(SV && SV.amHost, 'екран з ключем — ведучий');
  assert(!(await post({ key: r.key, action: 'settings', settings: { mode: 'roleplay' } })).error, 'екран перемикає режим на рольовий');
  await wait(200);
  assert(SV.settings.mode === 'roleplay', 'режим змінився');
  assert(!(await post({ key: r.key, action: 'settings', settings: { mode: 'classic' } })).error, 'і назад на класику');
  assert((await as(ids[1], { action: 'settings', settings: { mode: 'roleplay' } })).error, 'гравець режим не змінює');
  assert((await as(ids[0], { action: 'toScreen' })).error, 'старий токен ведучого більше не діє');
  // посеред партії переходу немає
  const c2 = await post({ action: 'create', name: 'Іван', seen: [] }); ROOM = c2.room; TOK[c2.id] = c2.token;
  for (const n of ['А', 'Б']) { const j = await post({ action: 'join', name: n }); TOK[j.id] = j.token; sse(`room=${ROOM}&t=${j.token}`, () => {}); }
  sse(`room=${ROOM}&t=${c2.token}`, () => {}); await wait(200);
  await as(c2.id, { action: 'start' }); await wait(100);
  assert((await as(c2.id, { action: 'toScreen' })).error, 'посеред партії перейти на екран не можна');
  process.exit();
})();
