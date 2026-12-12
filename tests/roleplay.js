// Рольовий режим: повна партія ботами на 6 гравців.
// зачин → посвідчення → імена → сцени (з уточненням) → обговорення → голосування (мимо) → шанс убивці →
// додатковий раунд → обговорення → голосування (вбивця) → здогадка мимо → як було задумано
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
const next = async (ph, stg) => { await wait(950); return post({ action: 'next', ph, stg }); };   // ведучий: захист від подвійного тапу — 0,9 с
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok:', m); };

(async () => {
  { const r = await post({ action: 'create', seen: [] }); ROOM = r.room; KEY = r.key; }
  sse('room=' + ROOM + '&key=' + KEY, v => hostV = v);
  const ids = [];
  for (const n of ['Іван', 'Оля', 'Петро']) { const r = await post({ action: 'join', name: n }); ids.push(r.id); TOK[r.id] = r.token; sse('room=' + ROOM + '&t=' + r.token, v => views[r.id] = v); }
  assert((await fetch(`${BASE}/exists?room=${ROOM}`).then(r => r.json())).mode === 'classic', '/exists: нова кімната — класика');
  await post({ action: 'settings', settings: { mode: 'roleplay' } });
  await wait(200);
  assert(hostV.settings.mode === 'roleplay', 'режим перемкнувся на рольовий');
  { const ex = await fetch(`${BASE}/exists?room=${ROOM}`).then(r => r.json());
    assert(ex.mode === 'roleplay' && JSON.stringify(Object.keys(ex).sort()) === JSON.stringify(['host', 'mode', 'ok', 'player']) && !ex.host && !ex.player,
      '/exists без токена віддає лише режим кімнати'); }
  assert(/для 4–12 гравців/.test((await post({ action: 'start' })).error || ''), 'на 3 гравців рольовий не стартує');
  for (const n of ['Марта', 'Богдан', 'Ліна']) { const r = await post({ action: 'join', name: n }); ids.push(r.id); TOK[r.id] = r.token; sse('room=' + ROOM + '&t=' + r.token, v => views[r.id] = v); }
  await wait(300);
  assert(!(await post({ action: 'start' })).error, 'старт на 6 гравців');
  await wait(200);
  const spy = ids.find(id => views[id].me.isSpy), town = ids.filter(id => id !== spy);
  assert(hostV.phase === 'rpIntro' && hostV.rp && hostV.rp.intro, 'зачин бачать усі');
  assert(hostV.spies === 1, 'у рольовому один убивця');
  assert(views[spy].me.location === null && town.every(id => views[id].me.location), 'вбивця не бачить локацію, мирні бачать');
  const rpLocs = [views[town[0]].me.location];
  const roles = Object.values(hostV.rp.roleOf);
  assert(new Set(roles).size === 6 && ids.every(id => hostV.rp.roleOf[id]), 'у кожного своя роль');
  assert(ids.every(id => views[id].me.rp && views[id].me.rp.text && views[id].me.rp.role === hostV.rp.roleOf[id]), 'кожен бачить своє досьє');
  assert(!views[spy].me.rp.text.includes('▓▓▓▓') && town.every(id => views[id].me.rp.text.includes('▓▓▓▓')), 'плями лише в досьє мирних, у легенді вбивці їх нема');
  assert(!JSON.stringify(views[town[0]]).includes(views[town[1]].me.rp.text), 'чужого досьє не видно');
  assert(!hostV.rp.plan && !hostV.rp.killers, '«як було задумано» й роль убивці до кінця приховані');

  await next('rpIntro'); await wait(200);
  assert(hostV.phase === 'roles', 'після зачину — посвідчення');
  for (const id of ids) await post({ action: 'ready', id });
  await wait(200);
  assert(hostV.phase === 'names', 'усі прочитали досьє → імена');
  for (let i = 0; i < 6; i++) { const cur = hostV.order[hostV.idx]; await post({ action: 'name', id: cur, text: 'Персонаж ' + i }); await wait(60); }
  await wait(150);
  assert(hostV.phase === 'namesReveal', 'імена розкрито');
  await next('namesReveal'); await wait(200);

  // сцени
  let scenes = 0, afters = 0, guard = 0;
  while (hostV.phase === 'rpScene' && guard++ < 40) {
    const sc = hostV.rp.scene;
    if (hostV.stage === 'talk') {
      const cur = hostV.order[hostV.idx];
      if (hostV.idx === 0) { scenes++; assert(sc.host && sc.title, `сцена ${sc.i + 1}: ${hostV.order.length} мовц.`); }
      const wrong = ids.find(id => id !== cur);
      await post({ action: 'rpDone', id: wrong, idx: hostV.idx }); await wait(80);
      assert(hostV.order[hostV.idx] === cur && hostV.stage === 'talk', 'чужий «Я закінчив» не рахується');
      await post({ action: 'rpDone', id: cur, idx: hostV.idx }); await wait(120);
    } else {
      afters++;
      const by = sc.after.by;
      assert(sc.after.text && sc.after.wait > 0, 'уточнення з’явилось після розповіді');
      await post({ action: 'rpAsked', id: by || ids[0], scene: sc.i }); await wait(100);
      assert(hostV.stage === 'after', 'уточнення не можна проскочити одразу');
      await next('rpScene', 'after'); await wait(100);
      assert(hostV.stage === 'after', 'ведучий теж не проскакує його одразу');
      await wait(5200);
      await post({ action: 'rpAsked', id: by || ids[0], scene: sc.i }); await wait(150);
    }
  }
  assert(scenes === hostV.rp.nScenes && afters >= 1, `пройдено сцен: ${scenes}, уточнень: ${afters}`);
  assert(hostV.phase === 'rpDiscuss', 'після сцен — обговорення');
  await next('rpDiscuss'); await wait(200);
  assert(hostV.phase === 'vote', 'голосування');

  // перше голосування — мимо
  const victim = town[0];
  for (const id of ids) await post({ action: 'vote', id, target: id === victim ? town[1] : victim });
  await wait(200);
  assert(hostV.phase === 'voteResult' && hostV.res.outs.includes(victim), 'арештували мирного');
  const announcedArrests = hostV.res.outs;
  await next('voteResult'); await wait(200);
  assert(hostV.phase === 'guess' && views[spy].me.canGuess, 'шанс убивці назвати місце');
  const refreshed = await fetch(`${BASE}/state?room=${ROOM}`).then(r => r.json());
  const sameArrests = v => JSON.stringify(v.rp?.arrested) === JSON.stringify(announcedArrests);
  assert(sameArrests(hostV) && sameArrests(views[victim]), 'ведучий і гравець бачать лише оголошені ID арешту');
  assert(refreshed.phase === 'guess' && sameArrests(refreshed) && !refreshed.me && !refreshed.res &&
    !refreshed.rp?.killers && !refreshed.rp?.plan, 'анонімний стан після оновлення показує оголошені ID без прихованих даних');
  await post({ action: 'skip', id: spy }); await wait(200);
  assert(hostV.phase === 'rpExtra' && hostV.rp.extra && hostV.rp.extra.host, 'не вдалося → додатковий раунд');
  assert(hostV.order.length === 5 && !hostV.order.includes(victim), 'у додатковому раунді говорять лише ті, хто в грі');
  assert(/не вбивця/.test(hostV.notice), 'повідомлення: арештований — не вбивця');
  for (let i = 0; i < 5; i++) { await post({ action: 'rpDone', id: hostV.order[hostV.idx], idx: hostV.idx }); await wait(100); }
  assert(hostV.phase === 'rpDiscuss', 'після додаткового раунду — обговорення');
  await next('rpDiscuss'); await wait(200);
  assert(hostV.phase === 'vote' && hostV.voteNo === 2, 'друге голосування');
  for (const id of ids.filter(id => id !== victim)) await post({ action: 'vote', id, target: id === spy ? town[1] : spy });
  await wait(200);
  assert(hostV.res.outs.includes(spy), 'арештували вбивцю');
  await next('voteResult'); await wait(200);
  await post({ action: 'guess', id: spy, text: 'Десь не там' }); await wait(200);
  assert(hostV.phase === 'verdict', 'мирні оцінюють здогадку');
  for (const id of town) await post({ action: 'verdict', id, yes: false });
  await wait(250);
  assert(hostV.phase === 'end' && hostV.end.winner === 'town', 'вбивцю викрито — мирні перемогли');
  assert(hostV.rp.plan && hostV.rp.killers.join() === views[spy].me.rp.role, 'у кінці — як було задумано і роль убивці');
  assert(hostV.end.guess === 'Десь не там', 'здогадка вбивці в підсумку');
  assert(hostV.history[0].rp === hostV.rp.title, 'партія в архіві з назвою справи');

  const locOf = () => (ids.map(id => views[id].me.location).find(Boolean));
  await post({ action: 'start' }); await wait(200);
  assert(hostV.phase === 'rpIntro', 'нова справа');
  const second = hostV.rp.id; rpLocs.push(locOf());
  await post({ action: 'lobby' }); await post({ action: 'start' }); await wait(200);
  assert(hostV.rp.id !== second, 'сценарії не повторюються поспіль');
  rpLocs.push(locOf());
  assert(new Set(rpLocs).size === 3, 'три справи — три різні локації');
  await post({ action: 'lobby' });
  await post({ action: 'settings', settings: { mode: 'classic' } }); await wait(100);
  assert(!(await post({ action: 'start' })).error && hostV && (await wait(200), hostV.phase === 'roles' && !hostV.rp), 'класика стартує як раніше');
  assert(!rpLocs.includes(locOf()), 'класика не дає локацію, яку щойно грали в рольовому');
  process.exit();
})();
